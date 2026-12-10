"""가짜 배달앱 분야로 사람 쪽 흐름, AI 이유 판정 흐름, 판정 계산기를 처음부터 끝까지 돌린다.

공고 서비스가 아닌 분야의 입력을 스크립트가 받는지 보려는 예시다. 전부 가짜다.
실제 응답, 실제 AI 답, 외부 API를 쓰지 않는다. 표준 라이브러리와 scripts/ 안의 스크립트만 쓴다.
흐름은 experiments/demo_sample/make_demo_sample.py를 따랐고, 다른 점은 아래와 같다.
- 기능 2개, 가짜 서비스 2개(배달앱A=deliverya, 배달앱B=deliveryb), 코드북도 이 분야용으로 따로 만든다
- 써본 적 문항 제목이 공고 서비스와 다르다. form_to_sheet.py count·make·params에 --q-used로 넣는다
- 대체 수단(alt_means)에 이 분야 값(다른 배달앱, 전화 주문)을 적는다. 그래서 두 import에 --free-extras를 붙인다
- AI 쪽은 코드를 바로 만들지 않고 가짜 원시 응답(run_simulation.py가 남기는 모양)에서 시작해
  extract_reasons.py, reason_sheet.py make, 가짜 판정, reason_sheet.py import를 거친다
- 조건 0(페르소나 없음)과 조건 2(페르소나 10명)를 한 AI 코드 파일에 넣고 계산기를 한 번 돌린다

흐름
1. 가짜 폼 응답 CSV (동의 안 함 2명, 최근 6개월 써본 적 없음 4명, 응답자 34명)
2. form_to_sheet.py count, make (--q-used)
3. 가짜 정리 -> form_to_sheet.py import (--free-extras) -> params
4. 가짜 AI 원시 응답 -> extract_reasons.py -> reason_sheet.py make
5. 가짜 판정 -> reason_sheet.py import (--free-extras)
6. score_reasons.py (서비스를 합친 칸, 규칙은 rules.draft.json에서 cell_keys만 바꾼 것)
7. 일부러 막히는 경우 셋과 AI 실행기 입력 검사(run_simulation.load_protocol 등)를 summary.json에 남긴다

    python -X utf8 domains/_example_delivery/make_example.py

임시 폴더에서 돌리고 이 폴더에는 입력 세 파일(features.txt, options_4-6.txt, codebook.csv)과
cells.csv, reasons.csv, summary.json, manifest.json만 남긴다. 시드가 고정이라 다시 돌려도 같은 파일이 나온다.
"""

import contextlib
import csv
import io
import json
import random
import shutil
import sys
import tempfile
import time
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode = True  # scripts/ 아래에 __pycache__를 남기지 않는다
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import extract_reasons as er  # noqa: E402
import form_to_sheet as fts  # noqa: E402
import reason_sheet as rsh  # noqa: E402
import run_simulation as rs  # noqa: E402
import score_reasons as sr  # noqa: E402

SEED = "delivery-example-20261208"
DOMAIN_ID = "example_delivery"
# 기능 번호는 F로 시작한다. AI 실행기(run_simulation.load_protocol)가 'F숫자'만 받아서다 (summary.json checks 참고)
FEATURES = [("F1", "가게 검색·필터"), ("F2", "리뷰 보기")]
SERVICES = {"배달앱A": "deliverya", "배달앱B": "deliveryb"}  # 폼 보기 -> 스냅샷 service. 실제 서비스가 아니다
RESPONDENTS = {"배달앱A": 18, "배달앱B": 16}
NOT_USED, NO_CONSENT = 4, 2  # 폼 운영 규칙으로 빠지는 가짜 응답
Q_USED = "최근 6개월 안에 배달앱을 써보신 적이 있나요?"  # 공고 서비스 폼과 다른 유일한 문항 제목
# 4-6 보기. docs/ai-protocol/options_4-6.txt와 같은 글자다 (원래 분야 말이 안 들어 있어서 그대로 쓴다)
OPTIONS_46 = ["쓰기 번거로워 보여서", "나한테 필요 없을 것 같아서", "다른 앱이나 방법으로 해결해서",
              "딱히 써볼 생각을 안 해봐서", "기타"]
ALT_HUMAN, ALT_AI = "다른 배달앱", "전화 주문"  # reason_sheet.ALT_MEANS에 없는 값. --free-extras가 있어야 들어간다
P_APP, P_TWO, COMMON_SHARE = 0.7, 0.4, 0.6  # 데모와 같은 가정
P_AI_USE = 0.55  # 가짜 AI가 기능마다 "쓸 것 같다"고 할 확률
REPEATS, SLOTS = 3, 10
STATE_P = [("자주 쓴다", 0.2), ("가끔 쓴다", 0.2), ("써봤는데 지금은 안 쓴다", 0.15), ("안 써봤다", 1 / 3),
           ("이 서비스에 있는지 모르겠다", 1 - 0.2 - 0.2 - 0.15 - 1 / 3)]
NEVER_OPTION = {"C03": OPTIONS_46[0], "C01": OPTIONS_46[1], "C02": OPTIONS_46[2], "C04": OPTIONS_46[3]}
QUIT_OPTION = {"C01": "나한테 필요 없어서", "C02": "다른 앱이나 방법으로 해결해서", "C03": "써보니 불편해서"}
OPTION_CODE = {v: k for k, v in NEVER_OPTION.items()}
AI_ONLY_COMMON = {"nouse": ["C06"], "use": ["U04"]}  # 가짜 사람은 안 말하는 공통 코드
# 조건 -> (가짜 AI 종류, 화면 이름). half는 데모 model_b(절반은 사람이 안 말하는 이유), persona는 데모 persona
CONDITIONS = {0: ("half", "그냥 AI (가짜)", "가짜 모델, 페르소나 없음"),
              2: ("persona", "가상 배달앱 사용자 AI (가짜)", f"가짜 모델이 배달앱 사용자 {SLOTS}명을 연기")}
SUFFIX = "에 해당하는 가짜 답입니다"
CODEBOOK_FIELDS = ["code", "scope", "kind", "name", "정의", "넣는 경우", "빼는 경우", "예시", "헷갈리는 예시", "출처", "상태"]
NOUSE, USE = "안 쓰는 이유", "쓰는 이유"
# (code, scope, kind, name, 정의, 출처). 코드 체계와 칸은 docs/codebook/코드북.csv와 같다
CODEBOOK = [
    ("C01", "공통", NOUSE, "필요 없음", "그 기능 없이도 충분하다고 말함", "4-5 나한테 필요 없어서 / 4-6 나한테 필요 없을 것 같아서"),
    ("C02", "공통", NOUSE, "다른 방법으로 해결", "다른 앱이나 전화 주문처럼 다른 수단으로 같은 일을 한다고 말함",
     "4-5·4-6 다른 앱이나 방법으로 해결해서. 대체 수단은 alt_means 칸"),
    ("C03", "공통", NOUSE, "번거롭거나 어려움", "쓰는 과정이 귀찮거나 어렵다고 말함", "4-5 써보니 불편해서 / 4-6 쓰기 번거로워 보여서"),
    ("C04", "공통", NOUSE, "써볼 계기가 없었음", "있는 건 알지만 써볼 생각이 없었다고 말함", "4-6 딱히 써볼 생각을 안 해봐서"),
    ("C05", "공통", NOUSE, "있는 줄 몰랐거나 못 찾음", "그 기능이 있는 줄 몰랐거나 어디 있는지 못 찾았다고 말함", ""),
    ("C06", "공통", NOUSE, "가입·로그인 부담", "로그인이나 정보 입력이 걸려서 안 쓴다고 말함", ""),
    ("C07", "제외", NOUSE, "요즘 주문할 일이 없음", "기능 문제가 아니라 요즘 배달을 시킬 일이 없다고 말함", "판정에서 빼고 따로 셈"),
    ("C98", "기타", NOUSE, "기타", "이유는 있지만 어느 코드에도 맞지 않음", ""),
    ("U01", "공통", USE, "시간과 수고가 줄어듦", "그 기능 덕분에 고르는 시간이 줄었다고 말함", ""),
    ("U02", "공통", USE, "실패할 걱정이 줄어듦", "주문했다가 후회할 일이 줄었다고 말함", ""),
    ("U03", "공통", USE, "한곳에서 비교해 봄", "여러 가게를 한 화면에서 비교한다고 말함", ""),
    ("U04", "공통", USE, "습관처럼 씀", "익숙해서 습관처럼 쓴다고 말함", ""),
    ("U05", "제외", USE, "가게가 많아서", "기능이 아니라 서비스 전체의 장점을 말함", "판정에서 빼고 따로 셈"),
    ("U98", "기타", USE, "기타", "이유는 있지만 어느 코드에도 맞지 않음", ""),
    ("F1-01", "기능", NOUSE, "원하는 조건 항목이 없음", "최소주문금액이나 배달팁 같은 조건으로 거를 수 없다고 말함", ""),
    ("F1-02", "기능", NOUSE, "검색 결과가 안 맞음", "광고 가게나 상관없는 메뉴가 섞여 나온다고 말함", ""),
    ("F1-03", "기능", NOUSE, "가까운 가게만 뜸", "검색 범위가 좁아서 볼 가게가 적다고 말함", ""),
    ("F1-U01", "기능", USE, "원하는 조건만 골라 봄", "조건을 걸어 필요한 가게만 본다고 말함", ""),
    ("F1-U02", "기능", USE, "정렬로 고르기 쉬움", "별점순이나 배달 빠른 순으로 놓고 고른다고 말함", ""),
    ("F2-01", "기능", NOUSE, "후기를 못 믿음", "이벤트로 쓴 후기 같아서 믿지 않는다고 말함", ""),
    ("F2-02", "기능", NOUSE, "후기가 너무 많아 읽기 힘듦", "후기가 많아서 다 읽기 힘들다고 말함", ""),
    ("F2-03", "기능", NOUSE, "사진 후기가 적음", "글만 있고 사진이 적어서 도움이 안 된다고 말함", ""),
    ("F2-U01", "기능", USE, "맛과 양을 미리 확인", "후기로 맛과 양을 미리 본다고 말함", ""),
    ("F2-U02", "기능", USE, "사장님 답글로 가게를 판단", "답글을 보고 가게가 믿을 만한지 본다고 말함", ""),
    ("F2-U03", "기능", USE, "메뉴 고르는 데 참고", "어떤 메뉴를 시킬지 후기를 보고 정한다고 말함", ""),
]


# ---------------------------------------------------------------- 가짜 분포 (데모와 같은 방식)

def weights(codes: list, base=(0.35, 0.25, 0.2, 0.12, 0.08), shift: int = 0) -> dict:
    """앞쪽 코드일수록 많이 나오게. shift만큼 돌려서 기능마다 1등이 다르게 한다."""
    w = [base[i % len(base)] for i in range(len(codes))]
    w = w[shift % len(w):] + w[:shift % len(w)] if w else w
    total = sum(w)
    return {c: x / total for c, x in zip(codes, w)}


def mix(parts: list) -> dict:
    out = {}
    for share, dist in parts:
        for c, v in dist.items():
            out[c] = out.get(c, 0) + share * v
    return out


class Book:
    """코드북에서 기능·방향마다 사람과 가짜 AI가 대는 이유 분포를 만든다."""

    def __init__(self):
        self.rows = [{"code": c, "scope": sr.SCOPE_WORDS[s], "kind": "nouse" if k == NOUSE else "use", "name": n}
                     for c, s, k, n, _, _ in CODEBOOK]
        self.names = {r["code"]: r["name"] for r in self.rows}

    def codes(self, kind: str, scope: str, fid: str = None) -> list:
        return [r["code"] for r in self.rows if r["kind"] == kind and r["scope"] == scope
                and (fid is None or r["code"].startswith(fid + "-"))]

    def feature_split(self, kind: str, fid: str) -> tuple:
        """기능 코드 3개 이상이면 마지막 하나는 AI만 댄다."""
        f = self.codes(kind, "feature", fid)
        return (f[:-1], f[-1:]) if len(f) >= 3 else (f, [])

    def human(self, kind: str, j: int, fid: str) -> dict:
        common = [c for c in self.codes(kind, "common") if c not in AI_ONLY_COMMON[kind]]
        feat, _ = self.feature_split(kind, fid)
        share = COMMON_SHARE if kind == "nouse" else 0.5
        parts = [(share, weights(common, shift=j)), (0.95 - share, weights(feat)),
                 (0.03, weights(self.codes(kind, "other"))), (0.02, weights(self.codes(kind, "exclude")))]
        return mix([(s, d) for s, d in parts if d])

    def ai_half(self, kind: str, j: int, fid: str) -> dict:
        _, ai_feat = self.feature_split(kind, fid)
        ai_only = AI_ONLY_COMMON[kind] + ai_feat + self.codes(kind, "other")
        return mix([(0.5, self.human(kind, j, fid)), (0.5, weights(ai_only))])

    def persona(self, kind: str, j: int, fid: str, rng: random.Random) -> dict:
        h = dict(self.human(kind, j, fid))
        for c in rng.sample(sorted(h), min(2, len(h))):
            h[c] *= 3
        return h


def draw(dist: dict, rng: random.Random) -> list:
    k = 2 if rng.random() < P_TWO else 1
    codes, w = list(dist), list(dist.values())
    out = []
    while len(out) < min(k, len(codes)):
        c = rng.choices(codes, w)[0]
        if c not in out:
            out.append(c)
    return out


# ---------------------------------------------------------------- 가짜 사람

def response_fields() -> list:
    grid = [fts.grid_col(q, name) for _, name in FEATURES for q in (fts.Q_STATE, fts.Q_QUIT, fts.Q_NEVER)]
    return ["타임스탬프", fts.Q_CONSENT, Q_USED, fts.Q_SERVICE, fts.Q_PLATFORM, *grid, fts.Q_WHY_USE, fts.Q_WHY_NOT]


def fake_responses(book: Book, rng: random.Random) -> tuple:
    rows, truth = [], {}
    for i in range(NO_CONSENT):
        rows.append({"타임스탬프": f"가짜 동의 안 함 {i + 1}", fts.Q_CONSENT: "동의하지 않습니다"})
    for i in range(NOT_USED):
        rows.append({"타임스탬프": f"가짜 써본 적 없음 {i + 1}", fts.Q_CONSENT: fts.CONSENT_YES, Q_USED: fts.USED_NO})
    order = 0
    for shown in SERVICES:
        for _ in range(RESPONDENTS[shown]):
            order += 1
            r = {"타임스탬프": f"가짜 {order}", fts.Q_CONSENT: fts.CONSENT_YES, Q_USED: "있다",
                 fts.Q_SERVICE: shown, fts.Q_PLATFORM: "앱" if rng.random() < P_APP else "웹사이트"}
            why_use, why_not = [], []
            for j, (fid, name) in enumerate(FEATURES):
                state = rng.choices([s for s, _ in STATE_P], [p for _, p in STATE_P])[0]
                r[fts.grid_col(fts.Q_STATE, name)] = state
                kind = fts.STATE_KIND[state]
                if kind is None:
                    continue
                codes = draw(book.human("use" if kind == "use" else "nouse", j, fid), rng)
                if kind == "use":
                    lines = codes
                else:
                    if kind == "nouse_quit":  # 그만둔 사람에게는 "써볼 생각 안 함" 보기가 없다
                        codes = [c for c in codes if c != "C04"] or ["C01"]
                    option = NEVER_OPTION if kind == "nouse" else QUIT_OPTION
                    col = fts.Q_NEVER if kind == "nouse" else fts.Q_QUIT
                    r[fts.grid_col(col, name)] = ", ".join(option[c] for c in codes if c in option)
                    lines = [c for c in codes if c not in option]  # 보기에 없는 이유는 4-7 서술로 적었다고 친다
                truth[(order, fid)] = codes
                for c in lines:
                    (why_use if kind == "use" else why_not).append(f"{name}: {book.names[c]}{SUFFIX}.")
            r[fts.Q_WHY_USE] = "\n".join(why_use) or "없음"
            r[fts.Q_WHY_NOT] = "\n".join(why_not) or "없음"
            rows.append(r)
    return rows, truth


# ---------------------------------------------------------------- 가짜 AI (run_simulation.py 원시 응답 모양)

def answer(qid: str, talk: str = None, skipped: str = None) -> dict:
    return {"question_id": qid, "feature_id": "", "asked": skipped is None, "skipped": skipped,
            "captures": [], "images_in_request": 0, "actions": [], "think": "", "talk": talk or ""}


def fake_raw(book: Book, rng: random.Random) -> list:
    lines = []
    for condition, (kind_model, _, _) in CONDITIONS.items():
        for service in SERVICES.values():
            for plat in ("app", "web"):
                for slot in range(1, SLOTS + 1):
                    pid = f"P{slot:02d}" if condition == 2 else f"C0-{slot:02d}"
                    tilt = {(j, k): book.persona(k, j, fid, rng) for j, (fid, _) in enumerate(FEATURES)
                            for k in ("nouse", "use")} if kind_model == "persona" else None
                    for rep in range(1, REPEATS + 1):
                        choice = {fid: "use" if rng.random() < P_AI_USE else "nouse" for fid, _ in FEATURES}
                        why, nouse, q47 = [], [], []
                        for j, (fid, name) in enumerate(FEATURES):
                            k = choice[fid]
                            codes = draw(tilt[(j, k)] if tilt else book.ai_half(k, j, fid), rng)
                            if k == "use":
                                why += [f"{name}: {book.names[c]}{SUFFIX}" for c in codes]
                                continue
                            opts = [NEVER_OPTION[c] for c in codes if c in NEVER_OPTION]
                            nouse.append(f"{name}: {', '.join(opts) or '기타'}")  # 보기에 없는 이유뿐이면 기타
                            q47 += [f"{name}: {book.names[c]}{SUFFIX}" for c in codes if c not in NEVER_OPTION]
                        use_text = "\n".join(f"{name}: {'쓸 것 같다' if choice[fid] == 'use' else '안 쓸 것 같다'}"
                                             for fid, name in FEATURES)
                        lines.append({
                            "run_id": f"c{condition}-{service}-{plat}-{pid}-r{rep}", "batch_id": f"fake-c{condition}",
                            "service": service, "platform": plat, "condition": condition, "persona_id": pid,
                            "repeat": rep, "protocol_version": "example", "snapshot_version": "example",
                            "input_mode": "text", "model": "fake-model",
                            "features": [{"feature_id": fid, "name": name} for fid, name in FEATURES],
                            "answers": [answer("Q-AI-USE", use_text),
                                        answer("Q-AI-WHY-USE", "\n".join(why)) if why
                                        else answer("Q-AI-WHY-USE", skipped="쓸 것 같은 기능 없음"),
                                        answer("Q-AI-NOUSE", "\n".join(nouse)) if nouse
                                        else answer("Q-AI-NOUSE", skipped="안 쓸 것 같은 기능 없음"),
                                        answer("Q-4-7", "\n".join(q47) or "없음")]})
    return lines


# ---------------------------------------------------------------- 파일과 실행 도우미

def write_text(path: Path, text: str) -> None:
    path.write_bytes(text.encode("utf-8"))  # 윈도에서도 LF로 쓴다


def write_csv(path: Path, fields: list, rows: list) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def read_csv(path: Path) -> list:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def call(fn, argv: list, root: Path, expect: int = 0) -> tuple:
    """스크립트 main을 조용히 부른다. 종료 코드가 expect가 아니면 찍힌 글을 보여 주고 멈춘다."""
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = fn(argv, root=root)
    if code != expect:
        print(out.getvalue(), err.getvalue(), sep="\n", file=sys.stderr)
        raise SystemExit(f"[멈춤] {argv[0]}: 종료 코드 {code} (기대 {expect})")
    return code, out.getvalue(), err.getvalue().strip()


def newest(folder: Path, pattern: str) -> Path:
    found = sorted(folder.glob(pattern))
    if len(found) != 1:
        raise SystemExit(f"[멈춤] {folder.name}/{pattern} 가 {len(found)}개")
    return found[0]


def fill_ai_sheet(sheet: list, rng: random.Random, book: Book) -> None:
    """가짜 판정. 줄 글자로 코드를 되찾는다. 두 번째 판정자는 5% 줄에서 코드 하나를 빠뜨린다."""
    by_text = {(r["kind"], f"{r['name']}{SUFFIX}"): r["code"] for r in book.rows}
    for r in sheet:
        if r["source"] == "nouse":
            codes = sorted({OPTION_CODE[o] for o in er.options_in(r["text"], OPTIONS_46) if o in OPTION_CODE}) or ["-"]
        else:
            codes = [by_text[(r["kind"], r["text"])]]  # 못 찾으면 KeyError: 추출이 글을 바꾼 것이다
        final = ";".join(codes)
        second = ";".join(codes[:-1]) if len(codes) > 1 and rng.random() < 0.05 else final
        r.update({"code_1": final, "code_2": second, "code_final": final,
                  "alt_means": ALT_AI if "C02" in codes else ""})


def protocol_problems(work: Path, name: str, features: list) -> dict:
    """AI 실행기의 입력 검사만 부른다. API 키, 네트워크, 모델 호출이 없는 함수다."""
    d = work / name
    shutil.copytree(ROOT / "docs/ai-protocol/questions", d / "questions")
    write_text(d / "features.txt", "".join(f"{fid}|{n}\n" for fid, n in features))
    write_text(d / "options_4-6.txt", "".join(o + "\n" for o in OPTIONS_46))
    _, problems = rs.load_protocol(d)
    _, _, _, problems46 = rs.load_nouse46_question(d)
    return {"load_protocol": problems, "load_nouse46_question": problems46}


# ---------------------------------------------------------------- 본 흐름

def main() -> int:
    started = time.perf_counter()
    rng = random.Random(SEED)
    book = Book()
    service_map = ",".join(f"{k}={v}" for k, v in SERVICES.items())
    inputs = {"features.txt": "".join(f"{fid}|{n}\n" for fid, n in FEATURES),
              "options_4-6.txt": "".join(o + "\n" for o in OPTIONS_46)}
    codebook_rows = [dict(zip(CODEBOOK_FIELDS, (c, s, k, n, d, "", "", "", "", src, "가짜")))
                     for c, s, k, n, d, src in CODEBOOK]
    work = Path(tempfile.mkdtemp(prefix="simtrust_delivery_"))
    try:
        for name, text in inputs.items():
            write_text(HERE / name, text)
            write_text(work / name, text)
        write_csv(HERE / "codebook.csv", CODEBOOK_FIELDS, codebook_rows)
        shutil.copyfile(HERE / "codebook.csv", work / "codebook.csv")
        rules = json.loads((ROOT / "configs/rules.draft.json").read_text(encoding="utf-8"))
        rules["cell_keys"] = ["feature_id", "kind"]  # 서비스를 합친 판정 칸 (데모와 같다)
        write_text(work / "rules.pooled.json", json.dumps(rules, ensure_ascii=False, indent=1))
        steps, checks = {}, {}
        common = ["--features", "features.txt", "--options", "options_4-6.txt"]

        # 1~2. 가짜 폼 응답 -> count -> 정리 시트
        responses, truth = fake_responses(book, rng)
        write_csv(work / "responses.csv", response_fields(), responses)
        resp = ["--responses", "responses.csv", "--service-map", service_map, *common]
        steps["form_to_sheet count"] = call(fts.main, ["count", *resp, "--q-used", Q_USED], work)[0]
        code, _, err = call(fts.main, ["make", *resp, "--out", "nouse_q"], work, expect=fts.EXIT_INPUT)
        checks["form_to_sheet make 기본 --q-used(공고 문구)"] = {"exit": code, "message": err}
        steps["form_to_sheet make"] = call(fts.main, ["make", *resp, "--q-used", Q_USED, "--out", "coding"], work)[0]
        made = json.loads(newest(work / "coding", "sheet_*.summary.json").read_text(encoding="utf-8"))
        sheet = read_csv(newest(work / "coding", "sheet_*.csv"))

        # 3. 가짜 정리 -> 사람 코드 CSV
        for r in sheet:
            codes = truth[(int(r["order"]), r["feature_id"])]
            final = ";".join(codes)
            second = ";".join(codes[:-1]) if len(codes) > 1 and rng.random() < 0.05 else final
            r.update({"code_1": final, "code_2": second, "code_final": final,
                      "alt_means": ALT_HUMAN if "C02" in codes else ""})
        assert any(r["alt_means"] for r in sheet), "alt_means를 채운 줄이 없어서 --free-extras 확인이 안 된다"
        write_csv(work / "filled.csv", fts.SHEET_FIELDS, sheet)
        imp = ["import", "--sheet", "filled.csv", "--codebook", "codebook.csv"]
        code, _, err = call(fts.main, [*imp, "--out", "human_strict"], work, expect=fts.EXIT_INPUT)
        checks["form_to_sheet import --free-extras 없이"] = {"exit": code, "message": err}
        steps["form_to_sheet import --free-extras"] = call(fts.main, [*imp, "--free-extras", "--out", "human"],
                                                           work)[0]
        human_path = newest(work / "human", "human_codes_*.csv")
        humans = len({(r["service"], r["respondent_id"]) for r in read_csv(human_path)})  # 정리 시트에 든 사람
        human_report = json.loads(newest(work / "human", "human_agreement_*.json").read_text(encoding="utf-8"))
        human_rel = human_path.relative_to(work).as_posix()
        code, out, _ = call(fts.main, ["params", "--responses", "responses.csv", "--human", human_rel,
                                       "--codebook", "codebook.csv", "--service-map", service_map, *common,
                                       "--q-used", Q_USED], work)
        steps["form_to_sheet params"] = code
        pilot = next((x.split("--pilot", 1)[1].split()[0].strip('"') for x in out.splitlines() if "--pilot" in x), None)

        # 4. 가짜 AI 원시 응답 -> 추출 -> 판정 시트
        raw = fake_raw(book, rng)
        write_text(work / "raw.jsonl", "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in raw))
        steps["extract_reasons"] = call(er.main, ["--raw", "raw.jsonl", "--options", "options_4-6.txt",
                                                  "--out", "extracted"], work)[0]
        extracted = newest(work / "extracted", "extracted_*.jsonl").relative_to(work).as_posix()
        extract_summary = json.loads(newest(work / "extracted", "summary_*.json").read_text(encoding="utf-8"))
        steps["reason_sheet make"] = call(rsh.main, ["make", "--extracted", extracted, "--out", "ai_sheet"], work)[0]

        # 5. 가짜 판정 -> AI 코드 CSV
        ai_sheet = read_csv(newest(work / "ai_sheet", "sheet_*.csv"))
        fill_ai_sheet(ai_sheet, rng, book)
        write_csv(work / "ai_filled.csv", rsh.SHEET_FIELDS, ai_sheet)
        key = newest(work / "ai_sheet", "key_*.csv").relative_to(work).as_posix()
        aimp = ["import", "--sheet", "ai_filled.csv", "--key", key, "--codebook", "codebook.csv"]
        code, _, err = call(rsh.main, [*aimp, "--out", "ai_strict"], work, expect=rsh.EXIT_INPUT)
        checks["reason_sheet import --free-extras 없이"] = {"exit": code, "message": err}
        steps["reason_sheet import --free-extras"] = call(rsh.main, [*aimp, "--free-extras", "--out", "ai"], work)[0]
        ai_path = newest(work / "ai", "ai_codes_*.csv")
        ai_report = json.loads(newest(work / "ai", "agreement_*.json").read_text(encoding="utf-8"))

        # 6. 계산기
        steps["score_reasons"] = call(sr.main, ["--human", human_rel, "--ai", ai_path.relative_to(work).as_posix(),
                                                "--rules", "rules.pooled.json", "--codebook", "codebook.csv",
                                                "--out", "scoring", "--allow-draft"], work)[0]
        for prefix in ("cells", "reasons"):  # 계산기는 CRLF로 쓴다. 저장소 다른 CSV처럼 LF로 바꿔 둔다
            src = newest(work / "scoring", f"{prefix}_all_*.csv")
            (HERE / f"{prefix}.csv").write_bytes(src.read_bytes().replace(b"\r\n", b"\n"))

        # 7. AI 실행기 입력 검사 (API를 부르기 전 단계만)
        checks["run_simulation 입력 검사 (F1, F2)"] = protocol_problems(work, "protocol_f", FEATURES)
        checks["run_simulation 입력 검사 (D1, D2)"] = protocol_problems(
            work, "protocol_d", [(f"D{i}", n) for i, (_, n) in enumerate(FEATURES, 1)])
    finally:
        shutil.rmtree(work, ignore_errors=True)

    # 요약과 매니페스트
    cells = read_csv(HERE / "cells.csv")
    main_cells = [c for c in cells if c["scope"] == "main"]
    verdicts = {}
    for c in main_cells:
        verdicts.setdefault(c["condition"], {}).setdefault(c["kind"], Counter())[c["verdict"]] += 1
    verdicts = {k: {kind: dict(sorted(v.items())) for kind, v in sorted(d.items())} for k, d in sorted(verdicts.items())}
    episodes_per_condition = len(SERVICES) * 2 * SLOTS * REPEATS
    for cond in CONDITIONS:  # 에피소드마다 기능 하나에 쓸/안 쓸 답이 하나씩 있어야 한다
        for fid, _ in FEATURES:
            got = sum(int(c["ai_episodes"]) for c in main_cells
                      if c["condition"] == str(cond) and c["feature_id"] == fid and c["kind"] in ("use", "nouse"))
            assert got == episodes_per_condition, (cond, fid, got)
    surveyed = len(responses) - NO_CONSENT
    summary = {
        "seed": SEED, "fake": True, "domain": DOMAIN_ID,
        "features": [{"id": fid, "name": n} for fid, n in FEATURES], "services": SERVICES, "q_used": Q_USED,
        "cell_keys": rules["cell_keys"], "rules": "configs/rules.draft.json (cell_keys만 바꿈, 동결 전)",
        "steps": steps,
        "human": {"form_rows": len(responses), "surveyed": surveyed, "excluded": made["excluded"],
                  "respondents": humans, "sheet_rows": made["sheet_rows"], "rows_by_kind": made["rows_by_kind"],
                  "code_rows": human_report["code_rows"], "kappa": human_report["kappa"], "params_pilot": pilot},
        "ai": {"episodes": len(raw), "episodes_per_condition": episodes_per_condition, "personas": SLOTS,
               "repeats": REPEATS, "use_choice": extract_summary["use_choice"],
               "needs_review": extract_summary["needs_review"], "sheet_items": ai_report["items"],
               "code_rows": ai_report["code_rows"], "kappa": ai_report["kappa"]},
        "verdicts": verdicts,
        "main_cells": [{k: c[k] for k in ("condition", "feature_id", "kind", "n_humans", "ai_episodes", "precision",
                                          "recall", "verdict")} for c in main_cells],
        "checks": checks,
    }
    write_text(HERE / "summary.json", json.dumps(summary, ensure_ascii=False, indent=1) + "\n")
    manifest = {
        "id": DOMAIN_ID, "name": "배달앱 (가짜 예시)", "servicesLabel": "·".join(SERVICES),
        "screenLabel": f"{next(iter(SERVICES))} 앱", "subjectLabel": "배달앱 사용자",
        "aiLabel": "가상 배달앱 사용자 AI", "dataDir": f"data/domains/{DOMAIN_ID}/",
        "scale": {"surveyed": surveyed, "humans": humans, "personas": SLOTS,
                  "episodes": episodes_per_condition * len(CONDITIONS), "perFeature": episodes_per_condition,
                  "allFeatures": episodes_per_condition * len(FEATURES), "minHumans": rules["min_humans"]},
        "conditions": [{"id": f"c{c}", "condition": str(c), "name": name, "sub": sub, **({"persona": True} if c else {})}
                       for c, (_, name, sub) in CONDITIONS.items()],
        "features": [{"id": fid, "name": n, "service": next(iter(SERVICES.values())), "platform": "app", "cues": cues}
                     for (fid, n), cues in zip(FEATURES, (["검색창", "최소주문금액·배달팁 필터"],
                                                          ["별점과 후기 목록", "사진 후기 모아 보기"]))],
    }
    write_text(HERE / "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")

    print(f"[배달앱 가짜 예시] 사람 {humans}명 x 기능 {len(FEATURES)}개, AI 에피소드 {len(raw)}개 (조건 {list(CONDITIONS)})")
    for name, code in steps.items():
        print(f"  {name}: 종료 코드 {code}")
    for cond, kinds in verdicts.items():
        print(f"  조건 {cond} 판정: " + "; ".join(f"{k} {v}" for k, v in kinds.items()))
    print(f"  출력: {HERE.relative_to(ROOT).as_posix()}/  걸린 시간 {time.perf_counter() - started:.1f}초")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())
