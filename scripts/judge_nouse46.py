# 무관심 보기 점검 AI 쪽 판정 (docs/measurement/무관심보기점검_계획.md 3장, 탐색 분석 3)
# 입력: 실행기 --check nouse46 원시 응답(*.nouse46.jsonl, 조건 1·2가 한 파일에 쌓인다)
# 사람 쪽은 탐색 분석 2 숫자(결과_v1 7장, 무관심 보기가 들어간 줄 12 / 보기를 고른 줄 21)를 그대로 쓴다. 사람 응답은 읽지 않는다
# 답은 실행기와 같은 함수(read_nouse46.py)로 TALK에서 다시 읽고, 실행기가 기록한 값과 다르면 멈춘다(계획 2장)
# 사용: python -I -X utf8 scripts/judge_nouse46.py --raw runs/explore3/raw_responses.nouse46.jsonl [--out result_nouse46.json]
import argparse, json, math, os, random, re, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)  # -I는 스크립트 폴더를 import 경로에 안 넣는다. 실행기와 같은 읽기 함수를 쓰려고 넣는다
import read_nouse46 as rn46  # noqa: E402

PROTOCOL = os.path.join(HERE, "..", "docs", "ai-protocol")
HUMAN_K, HUMAN_N = 12, 21  # 탐색 분석 2 (결과_v1 7장). 새로 세지 않는다(계획 1장)
Z = 1.959964
BOOT, SEED = 2000, 20261205  # 계획 3장. 조건마다 Random(SEED + 조건)
APATHY = "딱히 써볼 생각을 안 해봐서"
# 계획 2장 블록대로 채운 질문의 sha256(d486e38에서 고정한 질문 파일. tests/test_run_simulation.py가 실행기 값과 맞춰 본다)
QUESTION_SHA256 = "f009abd928568a830f2dfe48be44cbec21d4930a4de0f2b0ee8b325aacf41314"
PROTOCOL_VERSION = "v0.2"
EXPECTED_EPISODES = 200  # 조건마다 페르소나 40명 × 5번 (계획 2장). 못 돈 에피소드 수를 적는 데만 쓴다(계획 5장)
VERDICT = {"low": "AI가 무관심 보기를 덜 고름", "high": "AI가 무관심 보기를 더 고름", "none": "차이 있다고 말할 수 없음"}
ROLE = {2: "본 점검", 1: "참고"}


class CantJudge(Exception):
    pass


def protocol():
    """기능 번호와 보기. 실행기와 같은 파일에서 읽는다"""
    def lines(name):
        with open(os.path.join(PROTOCOL, name), encoding="utf-8") as f:
            return [x.strip() for x in f.read().replace("\r\n", "\n").split("\n") if x.strip()]
    fids = [x.split("|", 1)[0].strip() for x in lines("features.txt")]
    options = lines("options_4-6.txt")
    if fids != ["F1", "F2", "F3", "F4"] or APATHY not in options:
        sys.exit(f"프로토콜 파일이 계획과 다르다: 기능 {fids}, 보기 {options}")
    return fids, options


def wilson(k, n, z=Z):
    p = k / n
    den = 1 + z * z / n
    center = (p + z * z / (2 * n)) / den
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return center - half, center + half


def reread(d, fids, options, where):
    """TALK를 같은 함수로 다시 읽어서 실행기 기록과 맞춰 본다(계획 2장). 다르면 멈춘다"""
    answers = d.get("answers") or []
    if not answers or len(answers) != d.get("attempts"):
        sys.exit(f"{where}: answers 수와 attempts가 다르다")
    picks, first_missing = None, None
    for i, a in enumerate(answers):
        now = rn46.read_picks(rn46.talk_text(a.get("actions")), fids, options)
        picks = now if picks is None else rn46.merge_attempts(picks, now)
        if i == 0:
            first_missing = rn46.missing(picks)
    if (len(answers) == 2) != bool(first_missing) or len(answers) > 2:
        sys.exit(f"{where}: 다시 물었는지가 읽기 결과와 다르다 (attempts {len(answers)}, 첫 답 못 읽은 기능 {first_missing})")
    if picks != d.get("picks") or rn46.missing(picks) != d.get("invalid_features"):
        sys.exit(f"{where}: 다시 읽은 보기가 실행기 기록과 다르다")
    return picks


def load(paths, fids, options):
    """조건별 에피소드 {(persona_id, repeat): picks}와 조건별 다시 물은 에피소드 수. 조건 1·2만 받는다"""
    by_cond, reasked, meta = {1: {}, 2: {}}, {1: 0, 2: 0}, defaultdict(set)
    for p in paths:
        with open(p, encoding="utf-8") as f:
            for i, line in enumerate(f, 1):
                if not line.strip():
                    continue
                d = json.loads(line)
                where = f"{p} {i}행"
                if d.get("check") != "nouse46":
                    sys.exit(f"{where}: nouse46 점검 줄이 아니다")
                cond = d.get("condition")
                if cond not in by_cond:
                    sys.exit(f"{where}: 조건이 1이나 2가 아니다 ({cond})")
                key = (d.get("persona_id"), d.get("repeat"))
                if not isinstance(key[0], str) or not isinstance(key[1], int):
                    sys.exit(f"{where}: persona_id나 repeat가 없다")
                if key in by_cond[cond]:
                    sys.exit(f"{where}: 조건 {cond}에 같은 에피소드가 두 번 있다 {key}")
                by_cond[cond][key] = reread(d, fids, options, where)
                reasked[cond] += d["attempts"] == 2
                for k in ("provider", "model", "protocol_version", "simtrust_commit", "question_sha256"):
                    meta[k].add(str(d.get(k)))
    # 조건 1·2는 같은 코드·모델·질문으로 돌린다(계획 2장, 5장)
    for k, v in meta.items():
        if len(v) > 1:
            sys.exit(f"{k}가 섞여 있다: {sorted(v)}")
    one = {k: next(iter(v), "") for k, v in meta.items()}
    # 40자리 커밋만 받는다. +dirty(추적 안 된 파일 포함), git이 실패한 "unknown", 빈 값은 여기서 걸린다
    if not re.fullmatch(r"[0-9a-f]{40}", one.get("simtrust_commit", "")):
        sys.exit(f"실행 커밋이 깨끗하지 않다: {one.get('simtrust_commit')!r} (계획 5장)")
    if not one.get("model", "").startswith("gpt-5-mini"):
        sys.exit(f"모델이 gpt-5-mini가 아니다: {one.get('model')!r} (계획 2장)")
    if one.get("question_sha256") != QUESTION_SHA256:
        sys.exit(f"질문이 계획에 고정한 질문과 다르다: {one.get('question_sha256')!r} (계획 2장)")
    if one.get("protocol_version") != PROTOCOL_VERSION:
        sys.exit(f"프로토콜이 {PROTOCOL_VERSION}가 아니다: {one.get('protocol_version')!r} (계획 2장)")
    return by_cond, reasked, {k: sorted(v) for k, v in meta.items()}


def per_persona(eps, fids):
    """페르소나마다 (무관심 줄, 읽은 줄). persona_id 오름차순(계획 3장)"""
    acc = defaultdict(lambda: [0, 0])
    for (pid, _), picks in eps.items():
        a = acc[pid]
        for fid in fids:
            if picks[fid]:
                a[1] += 1
                a[0] += APATHY in picks[fid]
    return [tuple(acc[pid]) for pid in sorted(acc)]


def judge(eps, fids, rng):
    rows = per_persona(eps, fids)
    k, n = sum(r[0] for r in rows), sum(r[1] for r in rows)
    if n == 0:
        raise CantJudge("보기를 읽은 줄이 하나도 없다")
    point = k / n
    boots, skipped = [], 0
    for _ in range(BOOT):
        sample = [rng.choice(rows) for _ in rows]  # judge_used6m.py와 같은 호출
        den = sum(r[1] for r in sample)
        if den == 0:
            skipped += 1
        else:
            boots.append(sum(r[0] for r in sample) / den)
    boots.sort()
    lo = boots[math.floor(0.025 * (len(boots) - 1))]
    hi = boots[math.ceil(0.975 * (len(boots) - 1))]
    return {"apathy_lines": k, "lines_read": n, "rate": point, "ci95": [lo, hi], "boot_skipped": skipped,
            "personas": len(rows), "verdict": verdict(lo, hi)}


def verdict(lo, hi):
    """AI 구간과 사람 Wilson 구간 맞대기. 반올림 전 값으로 비교하고 등호는 넣지 않는다(계획 3장)"""
    h_lo, h_hi = wilson(HUMAN_K, HUMAN_N)
    return VERDICT["low" if hi < h_lo else ("high" if lo > h_hi else "none")]


def reference(eps, fids, options, reasked):
    """참고로 적는 것(계획 3장·5장): 보기별 줄 수와 비율, 기능별 무관심 비율, 줄마다 고른 보기 수, 무효 줄,
    다시 물은 에피소드 수, 못 돈 에피소드 수"""
    lines = [(fid, picks[fid]) for picks in eps.values() for fid in fids]
    read = [(fid, p) for fid, p in lines if p]
    by_option = {o: sum(o in p for _, p in read) for o in options}
    by_feature = {}
    for fid in fids:
        f = [p for g, p in read if g == fid]
        by_feature[fid] = {"apathy": sum(APATHY in p for p in f), "read": len(f)}
    return {"episodes": len(eps), "episodes_missing": EXPECTED_EPISODES - len(eps), "episodes_reasked": reasked,
            "lines_total": len(lines), "lines_invalid": len(lines) - len(read),
            "option_lines": by_option,
            "option_rates": {o: (c / len(read) if read else None) for o, c in by_option.items()},
            "by_feature": by_feature,
            "mean_options_per_line": (sum(len(p) for _, p in read) / len(read)) if read else None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", nargs="+", required=True)
    ap.add_argument("--out")
    a = ap.parse_args()
    # 결과 파일이 원시 응답을 덮어쓰지 않게 한다(judge_used6m.py와 같은 보호)
    if a.out and os.path.realpath(a.out) in {os.path.realpath(p) for p in a.raw}:
        sys.exit(f"--out이 원시 응답 파일과 같다: {a.out}")
    fids, options = protocol()
    by_cond, reasked, meta = load(a.raw, fids, options)
    h_lo, h_hi = wilson(HUMAN_K, HUMAN_N)
    result = {"plan": "docs/measurement/무관심보기점검_계획.md", "boot": BOOT, "seed": SEED, "meta": meta,
              "human": {"apathy_lines": HUMAN_K, "lines": HUMAN_N, "rate": HUMAN_K / HUMAN_N, "wilson95": [h_lo, h_hi],
                        "source": "결과_v1 7장 탐색 분석 2"},
              "conditions": {}}
    for cond in (2, 1):
        eps = by_cond[cond]
        r = {"role": ROLE[cond]}
        if not eps:
            r["note"] = "돌린 에피소드가 없다"
        else:
            r.update(reference(eps, fids, options, reasked[cond]))
            try:
                r.update(judge(eps, fids, random.Random(SEED + cond)))
            except CantJudge as e:
                r["note"] = f"판정 못 함: {e}"
        result["conditions"][str(cond)] = r
    text = json.dumps(result, ensure_ascii=False, indent=2)
    if a.out:
        with open(a.out, "w", encoding="utf-8") as f:
            f.write(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
