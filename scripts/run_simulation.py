"""AI 실행기 (TRD IF-05, FR-03). 2단계: 폼 B 질문 흐름.

페르소나마다 스냅샷의 캡처를 보여주고 AI 제시 프로토콜 순서대로 질문한 뒤, AI 응답과 실행 기록을 파일로 남긴다.
작업 범위는 docs/work-orders/kim-minwoo/AI실행기.md(11/1 개정판)와 AI제시프로토콜.md,
요구사항은 TRD FR-03, NFR-02/04/05/06, 6장 공통 규칙, 7장 실행 기록.

사용법:
    python scripts/use_provider.py gemini
    python scripts/run_simulation.py --service fake --platform app --condition 2 --repeat 1 --seed 1 \
        --config configs/simulation.dev.json --limit-personas 1

질문 흐름 (프로토콜 6번 (b), 참고 초안 6번)
    시작 안내 -> 섹션 안내와 캡처(see() 한 번) -> Q-AI-USE -> Q-AI-WHY-USE -> Q-AI-NOUSE -> Q-4-7
    쓸 것 같은 기능이 하나도 없으면 Q-AI-WHY-USE, 안 쓸 것 같은 기능이 하나도 없으면 Q-AI-NOUSE를 건너뛴다.
    Q-4-7은 폼에서 필수라 늘 묻는다. 문구와 기능 목록은 실행 설정의 protocol_dir에서 읽는다.

무관심 재현 점검 모드 (--check used6m, docs/measurement/무관심재현점검_계획.md 2장)
    python scripts/run_simulation.py --check used6m --condition 2 --repeat 5 --seed 1 --config <본실험 설정>
    시작 안내와 화면 없이 폼 2-6(Q-AI-USED6M) 한 문항만 묻는다. 서비스와 플랫폼은 받지 않고 조건은 1·2만 된다.
    답이 "있다"나 "없다"로 시작하지 않으면 같은 질문을 한 번 더 묻고, 그래도 아니면 무효로 센다.
    원시 응답은 본실험 파일 옆 *.used6m.jsonl에, 캐시는 used6m_ 폴더에 따로 쓴다. 실행 기록 폴더는 같이 써서
    비용 상한을 본실험과 합쳐 센다.

무관심 보기 점검 모드 (--check nouse46, docs/measurement/무관심보기점검_계획.md 2장)
    python scripts/run_simulation.py --check nouse46 --condition 2 --repeat 5 --seed 1 --config configs/simulation.nouse46.json
    시작 안내와 화면 없이 Q-AI-NOUSE46(폼 4-6 문구 + "써봤지만 아래 기능들은 안 써봤다고 하고") 한 문항만 묻는다.
    기능 4개를 한 번에 묻고, 답은 scripts/read_nouse46.py 규칙으로 읽는다(판정 스크립트도 같은 함수를 쓴다).
    보기를 못 읽은 기능이 있으면 같은 에이전트에게 한 번 더 묻고, 첫 답에서 읽힌 기능은 첫 답을 쓴다.
    원시 응답은 *.nouse46.jsonl, 캐시는 nouse46_ 폴더. 요약에는 줄 수만 찍고 보기별 숫자는 찍지 않는다(계획 2장).

아직 안 하는 것
- 질문 순서 (a): 강선우 결정 전이라 (b)만 짰다. (a)로 정해지면 넣는다.
- 기능별 제시(프로토콜 1번 ②): 3단계 실측 뒤 정한다. 지금은 캡처를 한 번에 보여준다(①).
- 조건 3(후기 검색 붙이기): 후기 출처가 정해지면 넣는다. 지금은 종료 코드 1로 막는다.

종료 코드 (TRD 6장)
    0 정상 / 1 사용법 오류, 입력 파일 없음 / 2 설정 불일치, 인증
    3 비용 상한 / 4 입력 검증 실패 / 5 API 실패 (전부 실패했거나 실패율이 NFR-06 문턱을 넘을 때)
"""

import argparse
import hashlib
import json
import os
import re
import secrets
import subprocess
import sys
import time
import traceback
from collections import Counter
from datetime import datetime
from pathlib import Path

import read_nouse46 as rn46  # 무관심 보기 점검 답 읽기. 판정 스크립트와 같은 함수를 쓴다 (scripts/ 안)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CONFIG = "configs/simulation.json"
GEMINI_HOST = "generativelanguage.googleapis.com"
ANTHROPIC_HOST = "api.anthropic.com"
PLATFORMS = ("app", "web")

EXIT_OK, EXIT_USAGE, EXIT_SETTINGS, EXIT_COST, EXIT_INPUT, EXIT_API = 0, 1, 2, 3, 4, 5
EXIT_INTERRUPTED = 130  # Ctrl-C (셸 관례 128 + SIGINT 2)

# 같은 에피소드인지 가리는 칸. 원시 응답에 이 값이 모두 같은 성공 줄이 있으면 다시 돌리지 않는다
EPISODE_KEY = ("service", "platform", "condition", "persona_id", "repeat", "provider", "model",
               "protocol_version", "snapshot_version", "input_mode", "question_order")

# NFR-04: 호출 1회 응답 토큰 상한. NFR-05: 동시 호출 상한.
MAX_COMPLETION_LIMIT = {"openai": 2048, "gemini": 8192, "claude": 2048}
CONCURRENCY_LIMIT = {"openai": 2, "gemini": 1, "claude": 2}

# FR-03-01: 조건 0은 슬롯 C0-01~C0-40으로 돌린다 (다른 조건의 페르소나 수와 호출 수를 맞춘다).
# 처음엔 페르소나 10명이라 10이었다. 11/18 패널 40명으로 바뀌어서 40으로 올림 (11/23 민우)
CONDITION0_SLOTS = 40

# NFR-06: 에피소드 실패율이 이 값을 넘으면 종료 코드 5
FAILURE_RATE_LIMIT = 0.05
# 답이 비어 무효로 친 에피소드, 점검 모드 무효 답이 이 비율을 넘으면 요약에 경고를 낸다 (11/21 조용한 실패 점검)
INVALID_RATE_WARN = 0.05
# 비용 상한은 "입력 토큰 환산"으로 센다. 출력 토큰 하나를 입력 토큰 몇 개로 칠지.
# gpt-5-mini 값(입력 $0.25, 출력 $2.00 / 100만 토큰)이 8배라서 기본 8. 실행 설정 output_token_weight로 바꾼다
OUTPUT_TOKEN_WEIGHT_DEFAULT = 8

# 시간 환산용. 대조 서비스 2 x 조건 3(0·1·2) x 페르소나 40 x 반복 3 x 플랫폼 2.
# 처음 값 480은 조건 4 x 페르소나 10 (AI제시프로토콜.md 235행). 조건 3은 아직 막혀 있고 패널이 40명이 됐다
PLANNED_EPISODES = 1440

# 무관심 재현 점검 (docs/measurement/무관심재현점검_계획.md 2장). 폼 2-6 한 문항만 묻는다
CHECK_USED6M = "used6m"
CHECK_QUESTION = "Q-AI-USED6M"
CHECK_CHOICES = ("있다", "없다")
# 무관심 보기 점검 (docs/measurement/무관심보기점검_계획.md 2장). 폼 4-6을 기능 4개 한 번에 묻는다
CHECK_NOUSE46 = "nouse46"
CHECK_QUESTION_IDS = {CHECK_USED6M: CHECK_QUESTION, CHECK_NOUSE46: "Q-AI-NOUSE46"}
CHECK_CONDITIONS = (1, 2)  # 조건 0은 페르소나가 없어서 "써본 적"을 물을 대상이 없다
# 이어 돌릴 때 같은 점검 에피소드인지 가리는 칸 (점검 원시 응답 파일 안에서)
CHECK_EPISODE_KEY = ("check", "condition", "persona_id", "repeat", "provider", "model", "protocol_version")
# 답 앞의 공백, 따옴표, 강조 기호는 건너뛰고 본다. "있습니다", "있어요", "있음"처럼 끝맺음만 다른 답도 받는다
# ("저는 있다"처럼 앞에 다른 말이 붙으면 다시 묻는다)
_CHOICE_HEAD = re.compile(r"^[\s\"'“”‘’「」『』*]*(있|없)(다|습니다|어요|음)")


class Stop(Exception):
    """검사에서 멈출 때 쓴다. 종료 코드와 이유를 들고 main까지 올라간다."""

    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


# 실행 도중 멈추는 신호들. 일부러 Exception이 아니라 BaseException을 상속한다.
# TinyTroupe send_message가 except Exception으로 오류를 전부 잡아 재시도한 뒤 None을 돌려주기 때문에,
# Exception으로 던지면 TinyTroupe 안에서 삼켜지고 빈 응답만 조용히 쌓인다.
# fatal이 True면 다음 에피소드도 같은 이유로 실패하니 실행 전체를 멈춘다.
class AbortRun(BaseException):
    code = EXIT_API
    label = "실패"
    fatal = False


class AuthFailed(AbortRun):
    code = EXIT_SETTINGS
    label = "실패(인증)"
    fatal = True


class SettingsFailed(AbortRun):
    code = EXIT_SETTINGS
    label = "실패(설정)"
    fatal = True


class CostCapReached(AbortRun):
    code = EXIT_COST
    label = "중단(비용 상한)"
    fatal = True


class ApiFailed(AbortRun):
    code = EXIT_API
    label = "실패(API)"


class Interrupted(AbortRun):
    # Ctrl-C. 그 에피소드에서 이미 쓴 토큰을 실행 기록에 남기고 멈춘다. 안 남기면 다음 실행의 누적 토큰이 모자라게 센다
    code = EXIT_INTERRUPTED
    label = "중단(Ctrl-C)"
    fatal = True


class _Parser(argparse.ArgumentParser):
    # argparse는 사용법 오류에 2를 내는데, TRD 표에서 2는 설정 불일치다. 1로 맞춘다.
    def error(self, message):
        self.print_usage(sys.stderr)
        print(f"[중단] {message}", file=sys.stderr)
        raise SystemExit(EXIT_USAGE)


def parse_args(argv):
    ap = _Parser(description="AI 실행기 (TRD IF-05)")
    ap.add_argument("--service", help="본실험 흐름에서 꼭 준다. 점검 모드에서는 주지 않는다")
    ap.add_argument("--platform", choices=PLATFORMS, help="캡처 플랫폼. 에이전트 하나에는 한 플랫폼 화면만 준다")
    ap.add_argument("--check", choices=[CHECK_USED6M, CHECK_NOUSE46],
                    help="used6m: 화면 없이 폼 2-6만 묻는다 (docs/measurement/무관심재현점검_계획.md). "
                         "nouse46: 화면 없이 폼 4-6을 묻는다 (docs/measurement/무관심보기점검_계획.md)")
    ap.add_argument("--condition", required=True, type=int, choices=[0, 1, 2, 3])
    ap.add_argument("--repeat", required=True, type=int)
    ap.add_argument("--seed", required=True, type=int)
    ap.add_argument("--config", default=DEFAULT_CONFIG, help=f"실행 설정 JSON (기본 {DEFAULT_CONFIG})")
    ap.add_argument("--limit-personas", type=int, default=None, help="시범 실행용. 앞에서부터 N명(조건 0은 N슬롯)만 쓴다")
    args = ap.parse_args(argv)
    if args.repeat < 1:
        ap.error("--repeat 는 1 이상이어야 한다")
    if args.limit_personas is not None and args.limit_personas < 1:
        ap.error("--limit-personas 는 1 이상이어야 한다")
    if args.check:
        if args.service is not None or args.platform is not None:
            ap.error("점검 모드는 화면을 주지 않아서 --service, --platform 을 받지 않는다")
        if args.condition not in CHECK_CONDITIONS:
            ap.error(f"점검 모드는 조건 {', '.join(map(str, CHECK_CONDITIONS))}만 된다 (조건 0은 물을 페르소나가 없다)")
    elif args.service is None or args.platform is None:
        ap.error("--service 와 --platform 을 꼭 준다 (점검 모드만 빼고)")
    return args


# ---------------------------------------------------------------------------
# 입력 검사. 여기서 걸리면 아무것도 쓰지 않고 멈춘다 (TRD 6장 공통 규칙)
# ---------------------------------------------------------------------------

# 실행 설정 JSON의 필수 키와 타입. "_"로 시작하는 키는 설명용이라 무시한다.
CONFIG_KEYS = {
    "snapshot_root": (str,),
    "personas_dir": (str,),
    "images_root": (str, type(None)),
    "input_mode": (str,),
    "token_cap": (int,),
    "empty_retries": (int,),
    "max_actions_before_done": (int,),
    "neutral_agent_name": (str,),
    "cache": (bool,),
    "raw_responses_path": (str,),
    "meta_dir": (str,),
    "cache_dir": (str,),
    "protocol_version": (str, type(None)),
    "protocol_dir": (str,),
    "question_order": (str,),
    "max_image_stimuli_to_recall": (int,),
    "auto_image_description": (bool,),
    "require_random_capture_names": (bool,),
    "tinytroupe_log_dir": (str, type(None)),
}
# 없어도 되는 키: (타입, 기본값). 검사 뒤 기본값을 채운다
OPTIONAL_CONFIG_KEYS = {
    "output_token_weight": ((int, float), OUTPUT_TOKEN_WEIGHT_DEFAULT),
}

# 프로토콜 파일. 문구는 질문 ID마다 파일 하나다 (프로토콜 9번)
QUESTION_FILES = ["START", "SECTION4", "Q-AI-USE", "Q-AI-WHY-USE", "Q-AI-NOUSE", "Q-4-7"]
# 문구 안의 자리. Q-4-7은 폼 문구 그대로라 자리가 없어야 한다
PLACEHOLDERS = {"SECTION4": ["{service_name}", "{platform_label}"], "Q-AI-USE": ["{features}"],
                "Q-AI-NOUSE": ["{options_4_6}"]}
# 폼 3-3 보기와 맞춘다
PLATFORM_LABEL = {"app": "앱", "web": "웹사이트"}
RANDOM_CAPTURE_NAME = re.compile(r"[0-9a-f]{8}\.png")


def load_json(path: Path, what: str):
    if not path.is_file():
        raise Stop(EXIT_USAGE, f"{what} 파일이 없다: {path}")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        raise Stop(EXIT_INPUT, f"{what} 파일을 JSON으로 읽지 못했다: {path} ({e})")


def _type_ok(value, types):
    # bool은 int의 하위 클래스라서 따로 막는다. "token_cap": true 가 통과하면 안 된다.
    if isinstance(value, bool) and bool not in types:
        return False
    return isinstance(value, types)


def validate_config(cfg) -> list:
    if not isinstance(cfg, dict):
        return ["실행 설정의 최상위가 객체가 아니다"]
    problems = []
    for key, types in CONFIG_KEYS.items():
        if key not in cfg:
            problems.append(f"실행 설정에 {key} 가 없다")
        elif not _type_ok(cfg[key], types):
            problems.append(f"실행 설정 {key} 의 타입이 맞지 않다: {cfg[key]!r}")
    for key, (types, _) in OPTIONAL_CONFIG_KEYS.items():
        if key in cfg and not _type_ok(cfg[key], types):
            problems.append(f"실행 설정 {key} 의 타입이 맞지 않다: {cfg[key]!r}")
    for key in cfg:
        if key not in CONFIG_KEYS and key not in OPTIONAL_CONFIG_KEYS and not key.startswith("_"):
            problems.append(f"실행 설정에 모르는 키가 있다: {key}")
    if problems:
        return problems
    for key, (_, default) in OPTIONAL_CONFIG_KEYS.items():
        cfg.setdefault(key, default)
    if cfg["output_token_weight"] < 1:
        problems.append("output_token_weight 는 1 이상이어야 한다 (출력이 입력보다 싸게 매겨지는 모델은 없다)")

    if cfg["input_mode"] not in ("text", "image"):
        problems.append(f"input_mode 는 text 또는 image 여야 한다: {cfg['input_mode']!r}")
    if cfg["input_mode"] == "image" and not cfg["images_root"]:
        problems.append("input_mode 가 image 인데 images_root 가 비어 있다")
    if cfg["token_cap"] <= 0:
        problems.append("token_cap 은 1 이상이어야 한다")
    if not 0 <= cfg["empty_retries"] <= 5:
        problems.append("empty_retries 는 0~5 여야 한다")
    if cfg["max_actions_before_done"] < 1:
        problems.append("max_actions_before_done 은 1 이상이어야 한다 (기본값 15를 쓴다)")
    if not _nonempty_str(cfg["neutral_agent_name"]):
        problems.append("neutral_agent_name 이 비어 있다 (조건 0·1 에이전트 이름)")
    if cfg["question_order"] != "b":
        problems.append(f"question_order 는 지금 b 만 된다 ((a)는 강선우 결정 뒤에 넣는다): {cfg['question_order']!r}")
    if cfg["max_image_stimuli_to_recall"] < 1:
        problems.append("max_image_stimuli_to_recall 은 1 이상이어야 한다 (0이면 TinyTroupe가 전부 다시 넣는다)")
    return problems


def _read_text(path: Path) -> str:
    # 윈도에서 git이 줄바꿈을 CRLF로 바꿔 받을 수 있다. 폼 문구와 글자가 같아야 해서 LF로 맞춘다
    return path.read_text(encoding="utf-8").replace("\r\n", "\n").rstrip("\n")


def load_protocol(protocol_dir: Path):
    """기능 목록, 4-6 보기, 질문 문구를 읽는다. 문제가 있으면 목록으로 돌려준다."""
    problems = []
    if not protocol_dir.is_dir():
        return None, [f"프로토콜 폴더가 없다: {protocol_dir}"]
    features, seen = [], set()
    path = protocol_dir / "features.txt"
    if not path.is_file():
        problems.append(f"기능 목록 파일이 없다: {path}")
    else:
        for n, line in enumerate(_read_text(path).split("\n"), 1):
            if not line.strip():
                continue
            fid, sep, name = line.partition("|")
            fid = fid.strip()  # "F1 |..."과 "F1|..."이 겹치는 것도 잡는다 (11/9 김승하 리뷰)
            if not sep or not re.fullmatch(r"F\d+", fid) or not name.strip():
                problems.append(f"features.txt {n}행이 'F숫자|기능 이름' 형식이 아니다: {line!r}")
                continue
            if fid in seen:
                problems.append(f"기능 ID가 겹친다: {fid}")
            seen.add(fid)
            features.append((fid, name.strip()))
        if not features and not problems:
            problems.append("features.txt 가 비어 있다")
    path = protocol_dir / "options_4-6.txt"
    options = [x.strip() for x in _read_text(path).split("\n") if x.strip()] if path.is_file() else []
    if not options:
        problems.append(f"4-6 보기 파일이 없거나 비어 있다: {path}")
    questions = {}
    for qid in QUESTION_FILES:
        path = protocol_dir / "questions" / f"{qid}.txt"
        if not path.is_file():
            problems.append(f"질문 파일이 없다: {path}")
            continue
        text = _read_text(path)
        if not text.strip():
            problems.append(f"질문 파일이 비어 있다: {path}")
        for ph in PLACEHOLDERS.get(qid, []):
            if ph not in text:
                problems.append(f"{qid}.txt 에 {ph} 자리가 없다")
        if qid == "Q-4-7" and re.search(r"\{[a-z_0-9]+\}", text):
            problems.append("Q-4-7.txt 는 폼 문구 그대로여야 해서 {자리}를 넣으면 안 된다")
        questions[qid] = text
    return {"features": features, "options_4_6": options, "questions": questions}, problems


def load_check_question(protocol_dir: Path):
    """점검 모드 질문(폼 2-6 문구). 폼 문구 그대로라 {자리}가 없어야 하고, 두 보기가 다 들어 있어야 한다."""
    path = protocol_dir / "questions" / f"{CHECK_QUESTION}.txt"
    if not path.is_file():
        return None, [f"점검 질문 파일이 없다: {path}"]
    text = _read_text(path)
    problems = []
    if not text.strip():
        problems.append(f"점검 질문 파일이 비어 있다: {path}")
    if re.search(r"\{[a-z_0-9]+\}", text):
        problems.append(f"{CHECK_QUESTION}.txt 는 폼 문구 그대로여야 해서 {{자리}}를 넣으면 안 된다")
    for choice in CHECK_CHOICES:
        if choice not in text:
            problems.append(f"{CHECK_QUESTION}.txt 에 보기 {choice!r} 가 없다")
    return text, problems


def load_nouse46_question(protocol_dir: Path):
    """무관심 보기 점검 질문(계획 2장). {features}는 features.txt를 "F1: 이름" 줄로, {options_4_6}은 보기를 줄마다 하나로 채운다.
    (채운 질문 글, 기능 번호 목록, 보기 목록, 문제 목록)을 돌려준다."""
    qid = CHECK_QUESTION_IDS[CHECK_NOUSE46]
    proto, problems = load_protocol(protocol_dir)
    path = protocol_dir / "questions" / f"{qid}.txt"
    if not path.is_file():
        return None, [], [], problems + [f"점검 질문 파일이 없다: {path}"]
    text = _read_text(path)
    for ph in ("{features}", "{options_4_6}"):
        if ph not in text:
            problems.append(f"{qid}.txt 에 {ph} 자리가 없다")
    if proto is None or problems:
        return None, [], [], problems
    ids = [fid for fid, _ in proto["features"]]
    if ids != ["F1", "F2", "F3", "F4"]:
        # 읽기 규칙이 F1~F4 번호만 찾는다 (read_nouse46.py)
        problems.append(f"features.txt 기능 번호가 F1~F4가 아니다: {ids}")
    question = fill(text, features="\n".join(f"{fid}: {name}" for fid, name in proto["features"]),
                    options_4_6="\n".join(proto["options_4_6"]))
    if re.search(r"\{[a-z_0-9]+\}", question):
        problems.append(f"{qid}.txt 에 채우지 못한 {{자리}}가 있다")
    return question, ids, list(proto["options_4_6"]), problems


def read_choice(text: str):
    """점검 답이 "있다"나 "없다"(있습니다·있어요·있음 포함)로 시작하면 "있다"/"없다", 아니면 None.
    앞의 공백과 따옴표는 건너뛴다."""
    m = _CHOICE_HEAD.match(text or "")
    return (m.group(1) + "다") if m else None


def check_raw_path(raw_path: Path, check: str = CHECK_USED6M) -> Path:
    """점검 원시 응답 파일. 본실험 파일과 같은 폴더에 이름만 다르게 둔다 (추출기가 본실험 파일만 읽게)."""
    return raw_path.with_name(f"{raw_path.stem}.{check}{raw_path.suffix}")


def _nonempty_str(v):
    return isinstance(v, str) and v.strip() != ""


def validate_snapshot(snap, service: str, platform: str, input_mode: str, images_dir,
                      require_random_names: bool = False, feature_ids=None) -> list:
    if not isinstance(snap, dict):
        return ["스냅샷의 최상위가 객체가 아니다"]
    problems = []
    if snap.get("service") != service:
        problems.append(f"스냅샷 service 가 {service!r} 가 아니다: {snap.get('service')!r}")
    if snap.get("platform") != platform:
        problems.append(f"스냅샷 platform 이 {platform!r} 가 아니다: {snap.get('platform')!r}")
    if not _nonempty_str(snap.get("snapshot_version")):
        problems.append("스냅샷에 snapshot_version 이 없다")
    if not _nonempty_str(snap.get("service_name")):
        problems.append("스냅샷에 service_name 이 없다 (캡처에 실제로 뜨는 서비스 이름, 프로토콜 8번)")
    missing = snap.get("missing_features", [])
    if not isinstance(missing, list):
        problems.append("missing_features 는 기능 ID 목록이어야 한다")
    elif feature_ids is not None:
        for fid in missing:
            if fid not in feature_ids:
                problems.append(f"missing_features 의 {fid!r} 가 features.txt 에 없다")

    screens = snap.get("screens")
    if not isinstance(screens, list) or not screens:
        problems.append("스냅샷 screens 가 비어 있거나 목록이 아니다")
        screens = []
    screen_ids = set()
    for i, s in enumerate(screens):
        if not isinstance(s, dict):
            problems.append(f"screens[{i}] 가 객체가 아니다")
            continue
        sid = s.get("screen_id")
        if not (isinstance(sid, str) and re.fullmatch(r"S\d+", sid)):
            problems.append(f"screens[{i}].screen_id 가 S숫자 형식이 아니다: {sid!r}")
            continue
        if sid in screen_ids:
            problems.append(f"screen_id 가 겹친다: {sid}")
        screen_ids.add(sid)
        if input_mode == "text" and not _nonempty_str(s.get("text")):
            problems.append(f"{sid}: 텍스트 입력인데 text 가 비어 있다")
        if input_mode == "image":
            img = s.get("image")
            if not _nonempty_str(img):
                problems.append(f"{sid}: 이미지 입력인데 image 가 비어 있다")
                continue
            if images_dir is not None and not (images_dir / img).is_file():
                problems.append(f"{sid}: 화면 캡처 파일이 없다: {images_dir / img}")
            # 캡처 파일 경로가 글자로 모델 입력에 들어간다. 이름에 기능 이름이나 S번호가 있으면 힌트가 된다(프로토콜 3번)
            if require_random_names and not RANDOM_CAPTURE_NAME.fullmatch(Path(img).name):
                problems.append(f"{sid}: 캡처 파일 이름이 무작위 16진수 8자리 + .png 가 아니다: {img}")
    return problems


def persona_id_from_path(path: Path) -> str:
    # 임시 페르소나는 "S01_김지원.agent.json" 형식이다. 앞의 ID만 쓴다.
    stem = path.name
    for suffix in (".json", ".agent"):
        if stem.endswith(suffix):
            stem = stem[: -len(suffix)]
    return stem.split("_")[0]


def load_personas(personas_dir: Path, limit):
    files = sorted(personas_dir.glob("*.json"))
    if limit is not None:
        files = files[:limit]
    problems, units, seen = [], [], set()
    if not files:
        problems.append(f"페르소나 파일이 없다: {personas_dir}")
    for path in files:
        try:
            spec = json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as e:
            problems.append(f"{path.name}: JSON으로 읽지 못했다 ({e})")
            continue
        persona = spec.get("persona") if isinstance(spec, dict) else None
        if not isinstance(spec, dict) or spec.get("type") != "TinyPerson" or not isinstance(persona, dict):
            problems.append(f"{path.name}: TinyPerson 형식이 아니다")
            continue
        if not _nonempty_str(persona.get("name")):
            problems.append(f"{path.name}: persona.name 이 없다")
        if not _type_ok(persona.get("age"), (int,)):
            problems.append(f"{path.name}: persona.age 가 정수가 아니다")
        occ = persona.get("occupation")
        if not (isinstance(occ, dict) and _nonempty_str(occ.get("title"))):
            problems.append(f"{path.name}: persona.occupation.title 이 없다 (조건 1에 필요)")
        pid = persona_id_from_path(path)
        if pid in seen:
            problems.append(f"페르소나 ID가 겹친다: {pid}")
        seen.add(pid)
        units.append({"persona_id": pid, "path": path, "spec": spec})
    return units, problems


def write_json_atomic(path: Path, data: dict):
    """실행 기록을 임시 파일에 쓴 뒤 이름을 바꾼다. 두 프로세스를 같이 돌릴 때 다른 쪽이 누적 토큰을 세려고
    쓰는 중인 기록을 읽으면 반쯤 쓴 파일이라 못 읽고 멈춘다(previous_tokens). 임시 이름은 *.json에 안 걸린다."""
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def weighted_tokens(tokens_in: int, tokens_out: int, weight) -> int:
    """비용 상한에 세는 값 (입력 토큰 환산). 출력 토큰은 weight배로 센다."""
    return int(tokens_in + tokens_out * weight)


def previous_tokens(meta_dir: Path, provider: str, weight=1) -> int:
    """비용 상한은 본실험 전체 누적으로 센다. 같은 실행 기록 폴더에 남은 이전 에피소드의 토큰을 더한다.

    명령은 서비스 x 플랫폼 x 조건으로 나눠 도니까 명령마다 따로 세면 상한의 몇 배까지 쓸 수 있다.
    제공자가 다른 기록(예: 무료 Gemini로 돌린 개발 기록)은 이 예산에서 돈이 나가지 않아서 뺀다.
    """
    if not meta_dir.is_dir():
        return 0
    total, broken = 0, []
    for path in sorted(meta_dir.glob("*.json")):
        if path.name.endswith(".summary.json"):
            continue  # 요약은 에피소드 기록을 다시 더한 것이라 두 번 세게 된다
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            broken.append(path.name)
            continue
        if meta.get("provider") == provider:
            total += weighted_tokens(int(meta.get("tokens_in") or 0), int(meta.get("tokens_out") or 0), weight)
    if broken:
        # 못 읽은 기록을 빼고 세면 상한보다 더 쓸 수 있다. 고친 뒤에 다시 돌린다.
        raise Stop(EXIT_INPUT, f"이전 실행 기록을 읽지 못해서 누적 토큰을 셀 수 없다: {', '.join(broken)}")
    return total


def episode_key(record: dict, keys=EPISODE_KEY) -> tuple:
    return tuple(str(record.get(k)) for k in keys)


def recorded_episodes(raw_path: Path, keys=EPISODE_KEY) -> set:
    """원시 응답에 이미 있는 에피소드(성공한 것만 쓰인다). 같은 명령을 다시 돌려도 같은 에피소드가 두 번 쌓이지
    않게 하고, 중간에 멈춘 실행은 남은 에피소드만 이어서 돌게 한다(11/9 김승하 리뷰).
    다시 돌려서 새로 받고 싶으면 실행 설정의 raw_responses_path를 바꾼다."""
    if not raw_path.is_file():
        return set()
    done = set()
    for i, text in enumerate(raw_path.read_text(encoding="utf-8").splitlines(), 1):
        if not text.strip():
            continue
        try:
            done.add(episode_key(json.loads(text), keys))
        except json.JSONDecodeError:
            # 못 읽은 줄을 빼고 가리면 같은 에피소드가 또 쌓일 수 있다. 고친 뒤에 다시 돌린다.
            raise Stop(EXIT_INPUT, f"원시 응답 {raw_path.name} {i}행을 읽지 못해서 이미 돈 에피소드를 가릴 수 없다")
    return done


# ---------------------------------------------------------------------------
# 설정 검사 (종료 코드 2)
# ---------------------------------------------------------------------------

def check_env(root: Path):
    from dotenv import load_dotenv

    # smoke_tinytroupe.py와 같은 이유로 override=True. 셸에 남은 OPENAI_* 가 .env를 가리면
    # 의도와 반대쪽(유료/무료)으로 호출이 나간다.
    load_dotenv(root / ".env", override=True)
    api_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    base_url = (os.getenv("OPENAI_BASE_URL") or "").strip()

    if not api_key:
        raise Stop(EXIT_SETTINGS, "OPENAI_API_KEY 가 비어 있다. .env 나 환경변수에 넣어라.")
    if not (root / "config.ini").is_file():
        raise Stop(EXIT_SETTINGS, "config.ini 가 없다. 먼저 python scripts/use_provider.py gemini")
    if not base_url:
        provider = "openai"
    elif GEMINI_HOST in base_url:
        provider = "gemini"
    elif ANTHROPIC_HOST in base_url:
        provider = "claude"
    else:
        raise Stop(EXIT_SETTINGS, f"OPENAI_BASE_URL 이 OpenAI/Gemini/Anthropic 주소가 아니다: {base_url}")
    return provider, base_url


def check_tinytroupe_settings(config_manager, provider: str):
    model = str(config_manager.get("model"))
    ml = model.lower()
    expected = "gemini" if "gemini" in ml else "claude" if "claude" in ml else "openai"
    if expected != provider:
        raise Stop(
            EXIT_SETTINGS,
            f"config.ini 의 모델({model})과 OPENAI_BASE_URL({provider})이 어긋난다. "
            "python scripts/use_provider.py [openai|gemini|claude] 로 맞춰라.",
        )
    mct = config_manager.get("max_completion_tokens")
    if mct is None or int(mct) > MAX_COMPLETION_LIMIT[provider]:
        raise Stop(
            EXIT_SETTINGS,
            f"MAX_COMPLETION_TOKENS={mct} 가 상한 {MAX_COMPLETION_LIMIT[provider]} 을 넘는다 (NFR-04)",
        )
    conc = config_manager.get("max_concurrent_model_calls")
    if conc is None or int(conc) > CONCURRENCY_LIMIT[provider]:
        raise Stop(
            EXIT_SETTINGS,
            f"MAX_CONCURRENT_MODEL_CALLS={conc} 가 상한 {CONCURRENCY_LIMIT[provider]} 을 넘는다 (NFR-05)",
        )
    return model, int(mct)


def simtrust_commit(root: Path = ROOT, untracked: bool = False) -> str:
    """실행 기록용. 이 리포의 커밋. 추적 중인 파일이 커밋과 다르면 뒤에 +dirty를 붙인다 (FR-10 재현).
    untracked=True면 추적 안 된 파일이 있어도 +dirty다(nouse46: 읽기 함수를 커밋 안 하고 돌리는 걸 막는다)."""
    try:
        head = subprocess.run(["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True,
                              timeout=15).stdout.strip()
        status = ["git", "-C", str(root), "status", "--porcelain"] + ([] if untracked else ["--untracked-files=no"])
        dirty = subprocess.run(status, capture_output=True, text=True, timeout=15).stdout.strip()
        return (head + ("+dirty" if dirty else "")) if head else "unknown"
    except Exception:
        return "unknown"


def tinytroupe_commit() -> str:
    """실행 기록용. 이 PC는 TinyTroupe/, 팀 README는 external/TinyTroupe 라서 import 위치에서 찾는다."""
    import tinytroupe

    repo = Path(tinytroupe.__file__).resolve().parents[1]
    try:
        out = subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True, timeout=15
        )
        if out.stdout.strip():
            return out.stdout.strip()
    except Exception:
        pass
    # git이 없거나 폴더 소유자 검사(safe.directory)에 걸리면 .git 파일을 직접 읽는다
    try:
        head = (repo / ".git" / "HEAD").read_text().strip()
        if not head.startswith("ref:"):
            return head
        ref = head.split(" ", 1)[1]
        ref_file = repo / ".git" / ref
        if ref_file.is_file():
            return ref_file.read_text().strip()
        for line in (repo / ".git" / "packed-refs").read_text().splitlines():
            if line.endswith(" " + ref):
                return line.split(" ", 1)[0]
    except Exception:
        pass
    return "unknown"


# ---------------------------------------------------------------------------
# TinyTroupe 감싸기: 비용 상한, 인증 오류, 빈 응답, 호출 집계, 행동 목록 잘림
# ---------------------------------------------------------------------------

def _new_counts():
    return {
        "calls_real": 0,  # 실제 API 호출 (돈이 드는 것)
        "calls_cached": 0,  # 캐시에서 나온 응답
        "tokens_in": 0,
        "tokens_in_cached": 0,  # 입력 중 API 쪽 프롬프트 캐시로 싸게 매겨진 토큰 (usage.prompt_tokens_details)
        "tokens_out": 0,
        "messages": 0,  # send_message 결과 수 (재시도 포함)
        "empty": 0,  # 그중 빈 응답 또는 실패(None)
        "length": 0,  # finish_reason=length
        "truncated": 0,  # 행동 목록이 MAX_ACTIONS_BEFORE_DONE보다 길어서 잘린 횟수
        # 실제 호출인데 응답에 사용량(usage)이 없던 횟수. 0으로 더해져서 비용이 덜 세어진다
        "usage_missing": 0,
        # 출력 상한에 닿아 응답을 못 읽은 호출 (LengthFinishReasonError). TinyTroupe가 다시 묻는다. length에도 들어간다
        "length_errors": 0,
        "retried_answers": 0,  # 답(TALK)이 비어서 같은 질문을 한 번 더 물은 횟수
        "empty_answers": 0,  # 다시 물어도 답(TALK)이 빈 질문 수. 그 에피소드는 무효로 표시한다
    }


class RunState:
    """이번 실행의 호출 집계. 아래 감싼 함수들이 여기에 쓴다."""

    def __init__(self, token_cap: int, empty_retries: int, tokens_before: int = 0, output_weight=1):
        self.token_cap = token_cap
        self.empty_retries = empty_retries
        self.output_weight = output_weight  # 비용 상한에서 출력 토큰 하나를 입력 토큰 몇 개로 칠지
        self.tokens_before = tokens_before  # 이전 실행에서 이미 쓴 토큰 (입력 토큰 환산)
        self.tokens_used = tokens_before  # 실제 호출만 센다. 캐시 응답은 돈이 안 든다
        self.last_api_error = None  # 마지막 API 오류 종류 (문구는 키가 섞일 수 있어서 안 남긴다)
        self.totals = _new_counts()
        self.episode = _new_counts()
        self.requests = []  # 이번 에피소드의 요청마다 들어간 이미지 장수 (캐시 응답 포함)

    def add(self, key, n=1):
        self.totals[key] += n
        self.episode[key] += n


_STATE = None
_GUARDS_INSTALLED = False


def provider_cached_tokens(usage) -> int:
    """입력 중 API 쪽 프롬프트 캐시에서 나온 토큰. OpenAI와 Gemini 호환 주소는 usage.prompt_tokens_details.cached_tokens에
    준다. 값이 없으면 0. TinyTroupe의 로컬 캐시(calls_cached)와는 다른 것이다. 이쪽은 API를 부르지만 입력값이 싸진다"""
    details = getattr(usage, "prompt_tokens_details", None)
    if isinstance(details, dict):
        value = details.get("cached_tokens")
    else:
        value = getattr(details, "cached_tokens", None)
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else 0


def count_images(messages) -> int:
    n = 0
    for m in messages or []:
        content = m.get("content") if isinstance(m, dict) else None
        if isinstance(content, list):
            n += sum(1 for p in content if isinstance(p, dict) and p.get("type") == "image_url")
    return n


def _is_empty(result) -> bool:
    if result is None:
        return True
    if isinstance(result, dict):
        content = result.get("content")
        return content is None or (isinstance(content, str) and not content.strip())
    return False


def _is_auth_error(e) -> bool:
    import openai

    if isinstance(e, (openai.AuthenticationError, openai.PermissionDeniedError)):
        return True
    # Gemini 호환 주소는 틀린 키에 401 대신 400을 준다. 2026-11-04 틀린 키로 실제 호출해 보니
    # 400, INVALID_ARGUMENT, "Please pass a valid API key" 였다 (API_KEY_INVALID 표시는 없었다).
    # TinyTroupe는 400을 받으면 None을 돌려주므로, 여기서 못 가려내면 빈 응답 재시도 뒤 종료 코드 5로 끝난다.
    if isinstance(e, openai.BadRequestError):
        text = f"{e} {getattr(e, 'body', '')}"
        return any(s in text for s in ("valid API key", "API key not valid", "API_KEY_INVALID"))
    return False


def _is_quota_error(e) -> bool:
    """충전금·사용 한도 소진 (OpenAI 429 insufficient_quota). 잠깐 몰린 429(rate limit)와는 다르게 기다려도 안 풀린다."""
    import openai

    if not isinstance(e, openai.RateLimitError):
        return False
    body = getattr(e, "body", None)
    code = getattr(e, "code", None) or (body.get("code") if isinstance(body, dict) else None)
    return code == "insufficient_quota" or "insufficient_quota" in str(e)


def install_guards():
    """한 프로세스에서 한 번만 감싼다. 감싼 함수는 모듈 전역 _STATE를 본다."""
    global _GUARDS_INSTALLED
    if _GUARDS_INSTALLED:
        return
    import openai
    from tinytroupe.agent import TinyPerson
    from tinytroupe.agent.action_generator import ActionGenerator
    from tinytroupe.clients.openai_client import OpenAIClient

    orig_raw = OpenAIClient._raw_model_call
    orig_update = OpenAIClient._update_cost_stats
    orig_send = OpenAIClient.send_message
    orig_generate = ActionGenerator.generate_next_actions

    def guarded_raw(self, model, chat_api_params):
        st = _STATE
        # 상한은 다음 실제 호출 전에 본다. 그래서 마지막 호출 하나만큼은 넘을 수 있다.
        if st is not None and st.tokens_used >= st.token_cap:
            raise CostCapReached(
                f"누적 토큰 {st.tokens_used:,}(이전 실행 {st.tokens_before:,} 포함)이 상한 {st.token_cap:,} 에 닿았다"
            )
        # 받은 dict는 그대로 두고 사본을 넘긴다. TinyTroupe send_message는 재시도할 때마다 같은 dict로 캐시 키를
        # 다시 만드는데, 여기서 penalty를 빼거나 TinyTroupe _raw_model_call이 stream(응답 형식을 줄 때)·temperature
        # (gpt-5 계열)를 지우면 재시도 뒤 응답이 다른 키로 저장돼서 다시 돌릴 때 캐시를 못 찾는다(11/9 김승하 리뷰)
        chat_api_params = dict(chat_api_params)
        # Gemini/Anthropic 호환 주소는 frequency/presence_penalty를 400으로 거부한다 (FINDINGS 3번)
        base_url = os.getenv("OPENAI_BASE_URL") or ""
        if base_url and "openai.com" not in base_url:
            chat_api_params.pop("frequency_penalty", None)
            chat_api_params.pop("presence_penalty", None)
        if ANTHROPIC_HOST in base_url:
            # Claude 4.x는 temperature와 top_p 동시 전달을 거부한다
            if "temperature" in chat_api_params:
                chat_api_params.pop("top_p", None)
            if "max_completion_tokens" in chat_api_params and "max_tokens" not in chat_api_params:
                chat_api_params["max_tokens"] = chat_api_params.pop("max_completion_tokens")
        try:
            return orig_raw(self, model, chat_api_params)
        except Exception as e:
            if st is not None:
                # TinyTroupe는 400·429 등을 None으로 바꿔서 돌려준다. 원인을 실행 기록에 남기려고 종류만 적어 둔다
                st.last_api_error = type(e).__name__
                if isinstance(e, getattr(openai, "LengthFinishReasonError", ())):
                    # 응답 형식을 줄 때 출력 상한에 닿으면 응답을 못 읽고 이 예외가 난다. TinyTroupe가 잡아서 다시 묻기
                    # 때문에 _update_cost_stats까지 안 가서 토큰과 길이 초과가 안 세어졌다 (11/22 gpt-5-mini 시범: 추론
                    # 토큰이 2,048을 다 씀). 돈은 나갔으니 여기서 센다
                    usage = getattr(getattr(e, "completion", None), "usage", None)
                    t_in = getattr(usage, "prompt_tokens", 0) or 0
                    t_out = getattr(usage, "completion_tokens", 0) or 0
                    st.add("calls_real")
                    st.add("length")
                    st.add("length_errors")
                    if usage is None:
                        st.add("usage_missing")
                    st.add("tokens_in", t_in)
                    st.add("tokens_in_cached", provider_cached_tokens(usage))
                    st.add("tokens_out", t_out)
                    st.tokens_used += weighted_tokens(t_in, t_out, st.output_weight)
            if _is_quota_error(e):
                # 충전금이 바닥나면 다시 물어도 같다. 남은 에피소드를 하나씩 실패시키며 돌지 않고 바로 멈춘다
                raise SettingsFailed("API 사용 한도·충전금이 바닥났다 (insufficient_quota). 결제 화면을 확인해라") from None
            if _is_auth_error(e):
                # 오류 문구에 키 일부가 섞여 나올 수 있어서 종류만 남긴다
                raise AuthFailed(f"인증 오류 ({type(e).__name__})") from None
            if isinstance(e, openai.NotFoundError):
                # 모델 이름이 없어졌거나 틀린 경우. 다시 물어도 같아서 설정 오류로 바로 멈춘다.
                # (2026-11-01 새 Gemini 키로 gemini-2.5-flash를 부르자 404가 왔다)
                raise SettingsFailed(f"모델을 찾지 못했다 ({model}). config.ini 의 MODEL 을 확인해라") from None
            raise

    def counting_update(self, response, was_cached):
        orig_update(self, response, was_cached)
        st = _STATE
        if st is None:
            return
        usage = getattr(response, "usage", None)
        tokens_in = getattr(usage, "prompt_tokens", 0) or 0
        tokens_out = getattr(usage, "completion_tokens", 0) or 0
        tokens_cached = provider_cached_tokens(usage)
        if was_cached:
            st.add("calls_cached")
        else:
            st.add("calls_real")
            if usage is None or not (tokens_in or tokens_out):
                # 실제 호출인데 사용량이 없으면 0으로 더해져 비용이 덜 세어진다. 몇 번인지 남겨서 요약에 경고한다
                st.add("usage_missing")
            st.add("tokens_in", tokens_in)
            st.add("tokens_in_cached", tokens_cached)
            st.add("tokens_out", tokens_out)
            st.tokens_used += weighted_tokens(tokens_in, tokens_out, st.output_weight)
        try:
            if response.choices[0].finish_reason == "length":
                st.add("length")
        except Exception:
            pass

    def checked_send(self, *args, **kwargs):
        st = _STATE
        if st is not None:
            # 요청 한 번에 이미지가 몇 장 들어가는지 센다(AI실행기.md 이미지 입력). 캐시보다 앞이라 캐시 응답도 센다
            st.requests.append(count_images(args[0] if args else kwargs.get("current_messages")))
        attempts = 1 + (st.empty_retries if st is not None else 0)
        for _ in range(attempts):
            result = orig_send(self, *args, **kwargs)
            if st is not None:
                st.add("messages")
            if not _is_empty(result):
                return result
            if st is not None:
                st.add("empty")
            # 빈 응답이 캐시에 들어가 있으면 다시 물어도 같은 빈 응답이 나온다. 지우고 다시 묻는다.
            self.invalidate_last_cache_entry()
        raise ApiFailed(f"빈 응답 또는 API 실패 ({attempts}번 시도)")

    def counting_generate(self, agent, current_messages):
        # TinyTroupe는 행동 목록이 상한보다 길면 앞부분만 남기고 마지막을 DONE으로 바꾸면서 로그를 안 남긴다
        # (tiny_person.py 872~875행). 잘리면 답(TALK)이 사라질 수 있어서 여기서 센다.
        result = orig_generate(self, agent, current_messages)
        st = _STATE
        actions = result[0] if isinstance(result, tuple) and result else None
        if st is not None and isinstance(actions, list) and len(actions) > TinyPerson.MAX_ACTIONS_BEFORE_DONE:
            st.add("truncated")
        return result

    OpenAIClient._raw_model_call = guarded_raw
    OpenAIClient._update_cost_stats = counting_update
    OpenAIClient.send_message = checked_send
    ActionGenerator.generate_next_actions = counting_generate
    _GUARDS_INSTALLED = True


# ---------------------------------------------------------------------------
# 실행
# ---------------------------------------------------------------------------

def _rel(path: Path, root: Path) -> str:
    """기록에는 리포 기준 경로를 남긴다. 설정에서 리포 밖 경로를 주면 그대로 남긴다.
    구분자는 운영체제와 상관없이 /로 쓴다 (윈도우에서 돌려도 기록이 같게)."""
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def model_tag(model: str) -> str:
    """캐시 폴더 이름에 쓰는 모델 이름. 실행기와 이미지 확인 스크립트가 같이 쓴다."""
    return re.sub(r"[^A-Za-z0-9.-]+", "_", model)


def hangul_ratio(text: str) -> float:
    """공백, 숫자, 구두점을 뺀 글자 중 한글 비율 (run_smoke.py와 같은 정의)."""
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return 0.0
    ko = sum(1 for c in letters if "가" <= c <= "힣" or "ㄱ" <= c <= "ㆎ")
    return ko / len(letters)


def build_agent(condition: int, unit: dict, neutral_name: str):
    from tinytroupe.agent import TinyPerson

    # 에피소드마다 새 에이전트를 만든다. 같은 에이전트를 다시 쓰면 이전 에피소드가 기억 앞부분에 남고,
    # 같은 이름으로 다시 만들면 TinyTroupe가 "이미 쓰는 이름" 오류를 낸다. 그래서 등록부터 비운다.
    TinyPerson.clear_agents()
    if condition == 0:
        # FR-03-01: 페르소나 없이 같은 과제. 이름은 조건 0·1 공통 중립 이름 (프로토콜 7번)
        return TinyPerson(name=neutral_name)
    persona = unit["spec"]["persona"]
    if condition == 1:
        # FR-03-02: 나이와 직업만 남긴다. 한국 이름은 성별 단서라서 중립 이름으로 바꾼다.
        spec = {
            "type": "TinyPerson",
            "persona": {
                "name": neutral_name,
                "age": persona["age"],
                "occupation": {"title": persona["occupation"]["title"]},
            },
        }
        return TinyPerson.load_specification(spec)
    # 조건 2: Nemotron 페르소나 필드 그대로
    return TinyPerson.load_specification(json.loads(json.dumps(unit["spec"])))


# TinyTroupe는 페르소나와 메시지를 json.dumps 기본값(ensure_ascii=True)으로 글로 바꿔 모델에 보낸다
# (agent/tiny_person.py:319·322, agent/action_generator.py:125·498). 그러면 한글 한 글자가 \uXXXX 여섯 글자로 가고,
# 페르소나는 두 번 감싸져 일곱 글자가 된다. gpt-5 계열 토크나이저로 입력이 거의 두 배였다 (runner_dev README).
# 11/6 팀 결정으로 고친다. TinyTroupe 파일은 그대로 두고 그 모듈들이 쓰는 json 이름만 바꿔 끼운다.
# TinyTroupe를 직접 고치면 팀원마다 따로 깐 TinyTroupe에는 반영되지 않기 때문이다.
JSON_PATCH_MODULES = ("tinytroupe.agent.tiny_person", "tinytroupe.agent.action_generator", "tinytroupe.utils.llm")
_JSON_PATCHED = False


def _dumps_keep_unicode(obj, *args, **kwargs):
    kwargs.setdefault("ensure_ascii", False)
    return json.dumps(obj, *args, **kwargs)


def patch_tinytroupe_json():
    """한 프로세스에서 한 번만 바꿔 끼운다. 표준 json 모듈 자체는 건드리지 않는다."""
    global _JSON_PATCHED
    if _JSON_PATCHED:
        return
    import importlib
    import types

    shim = types.ModuleType("json_keep_unicode")
    shim.__dict__.update({k: v for k, v in vars(json).items() if not k.startswith("__")})
    shim.dumps = _dumps_keep_unicode
    for name in JSON_PATCH_MODULES:
        module = importlib.import_module(name)
        if getattr(module, "json", None) is not json:
            # TinyTroupe 버전이 바뀌어 json을 다르게 부르면 조용히 넘어가지 않고 멈춘다
            raise Stop(EXIT_SETTINGS, f"{name} 에서 json 모듈을 찾지 못했다. TinyTroupe 버전을 확인해라")
        module.json = shim
    _JSON_PATCHED = True


def _no_image_description(self, image_refs, user_context=None):
    # TinyPerson._describe_images 대신 쓴다. 영어 요약 호출을 하지 않는다 (프로토콜 3번)
    return ""


def relocate_tinytroupe_log(log_dir: Path, name: str):
    """TinyTroupe는 실행한 폴더에 tinytroupe.*.log를 만들고 프롬프트 전문을 남긴다.
    실제 캡처 시범 내용은 비공개라서 실행 설정의 폴더(git 제외)로 옮긴다."""
    import logging

    from tinytroupe.utils import config as tt_config

    log_dir.mkdir(parents=True, exist_ok=True)
    for logger in (logging.getLogger(), logging.getLogger("tinytroupe")):
        for h in list(logger.handlers):
            if not (isinstance(h, logging.FileHandler) and Path(h.baseFilename).name.startswith("tinytroupe.")):
                continue
            old = Path(h.baseFilename)
            new = type(h)(str(log_dir / name), encoding="utf-8")
            new.setFormatter(h.formatter)
            new.setLevel(h.level)
            logger.removeHandler(h)
            h.close()
            logger.addHandler(new)
            if getattr(tt_config, "_file_handler", None) is h:
                tt_config._file_handler = new
            # import 때 이미 쓴 앞부분은 새 파일 앞에 붙이고 원래 파일은 지운다
            if old.exists() and old.resolve() != (log_dir / name).resolve():
                head = old.read_text(encoding="utf-8", errors="replace")
                if head:
                    with open(log_dir / name, "r+", encoding="utf-8") as f:
                        rest = f.read()
                        f.seek(0)
                        f.write(head + rest)
                old.unlink()


def fill(template: str, **values) -> str:
    text = template
    for key, value in values.items():
        text = text.replace("{" + key + "}", value)
    return text


# 실행 중에 다음 질문을 건너뛸지 정할 때만 쓴다. 원문은 그대로 남기고, 정식 정리는 추출 단계(IF-06)가 한다
# "쓸 것 같지 않다", "별로 쓸 것 같진 않아요"처럼 _USE 꼴을 품은 부정형은 앞에 둬서 먼저 지운다
_NOUSE = re.compile(r"(쓸|사용할)\s*것\s*같(지|진)\s*(는\s*)?않|않을\s*것\s*같|안\s*쓸|쓰지\s*않|안\s*쓰|사용하지\s*않|안\s*사용")
_USE = re.compile(r"쓸\s*것\s*같|쓸\s*거\s*같|사용할\s*것\s*같")


# 기능 이름 안의 띄어쓰기와 가운뎃점·빗금·쉼표는 AI가 바꿔 쓰기 쉬워서 아무 구분자(없어도 됨)로 본다
_NAME_SEP = r"[\s·・/,，、]*"


def feature_keys(name: str) -> list:
    # "공고 저장 (스크랩, 찜, 북마크)"를 AI가 "공고 저장"으로 줄여 쓰는 경우까지 잡는다.
    # "공고"를 뗀 "검색·필터" 같은 별칭은 넣지 않는다. "검색 필터로 찾는다"처럼 다른 기능의 대체 수단으로 나오는
    # 말까지 기능 이름으로 잡혀서 이유 줄이 엉뚱한 기능으로 간다 (11/21 시험에서 확인)
    keys = [name, name.split(" (")[0]]
    return [k for k in dict.fromkeys(keys) if k]


def _key_regex(key: str):
    tokens = [t for t in re.split(r"[\s·・/,，、]+", key.replace("(", " ( ").replace(")", " ) ")) if t]
    return re.compile(_NAME_SEP.join(re.escape(t) for t in tokens))


def feature_match(piece: str, name: str, at_start: bool = False):
    """piece 안에서 기능 이름(별칭 포함)을 찾는다. "공고 검색/필터", "공고검색 필터"처럼 구분자만 달라도 잡는다.
    at_start면 문장 첫머리만 본다. 찾으면 맞은 길이가 가장 긴 re.Match, 없으면 None."""
    best = None
    for key in feature_keys(name):
        rx = _key_regex(key)
        m = rx.match(piece) if at_start else rx.search(piece)
        if m and (best is None or len(m.group(0)) > len(best.group(0))):
            best = m
    return best


def parse_use_answers(text: str, features: list) -> dict:
    """기능마다 "use" / "nouse" / "unknown". 한 줄(또는 문장)에 기능 이름과 답이 같이 있어야 판정한다."""
    pieces = [p for p in re.split(r"[\n.;]", text or "") if p.strip()]
    result = {}
    for fid, name in features:
        hits = [p for p in pieces if feature_match(p, name)]
        joined = " ".join(hits)
        if not hits:
            result[fid] = "unknown"
        elif _NOUSE.search(joined) and not _USE.search(_NOUSE.sub("", joined)):
            result[fid] = "nouse"
        elif _USE.search(joined) and not _NOUSE.search(joined):
            result[fid] = "use"
        else:
            result[fid] = "unknown"
    return result


def split_actions(actions) -> dict:
    raw = []
    for a in actions or []:
        act = a.get("action", {}) if isinstance(a, dict) else {}
        raw.append({"type": act.get("type"), "content": act.get("content"), "target": act.get("target")})
    return {
        "actions": raw,  # AI 행동 원문
        "think": "\n".join(x["content"] for x in raw if x["type"] == "THINK" and x["content"]),
        "talk": "\n".join(x["content"] for x in raw if x["type"] == "TALK" and x["content"]),
    }


def run_episode(ctx: dict, unit: dict, repeat: int):
    from tinytroupe.clients import force_api_cache

    st = _STATE
    st.episode = _new_counts()
    st.last_api_error = None
    st.requests = []
    pid = unit["persona_id"]
    run_id = f"{ctx['batch_id']}_{pid}_r{repeat}"
    proto = ctx["protocol"]
    q = proto["questions"]

    cache_file = None
    if ctx["cfg"]["cache"]:
        # FR-03-05: 서비스 x 플랫폼 x 조건 x 페르소나(조건 0은 슬롯) x 회차마다 캐시를 따로 쓴다.
        # 같이 쓰면 TinyTroupe가 같은 요청에 같은 답을 돌려줘서 반복이 전부 똑같아진다.
        # force_api_cache는 모든 클라이언트에 걸리는 전역 설정이라 에피소드마다 다시 지정하고 순서대로 돈다.
        group = f"{ctx['service']}_{ctx['platform']}_c{ctx['condition']}_{ctx['model_tag']}"
        cache_file = ctx["cache_dir"] / group / f"{pid}_r{repeat}.json"
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        force_api_cache(True, str(cache_file))
    else:
        force_api_cache(False)

    asked_features = ctx["asked_features"]
    answers, parsed_use, abort, error_detail = [], None, None, None
    invalid, cut = [], []  # 다시 물어도 답이 빈 질문 / 답은 있지만 잘렸을 수 있는 질문
    started = time.time()

    def ask(agent, qid, text):
        before = len(st.requests)
        cut_before = (st.episode["truncated"], st.episode["length"])
        parts = split_actions(agent.listen_and_act(text, return_actions=True, communication_display=False))
        first = None
        if not parts["talk"].strip():
            # 모델이 생각(THINK)만 하고 말(TALK) 없이 끝냈거나, 행동 목록이 잘리면서 TALK가 사라진 경우.
            # 빈 답을 그대로 두면 추출 단계에서 "이유 없음"으로 조용히 빠진다(11/21 점검 1번). 같은 질문을 한 번 더 묻는다
            st.add("retried_answers")
            first = parts
            parts = split_actions(agent.listen_and_act(text, return_actions=True, communication_display=False))
        images = max(st.requests[before:], default=0)
        entry = {
            "question_id": qid,
            "feature_id": "",  # (b)에서는 질문 하나가 기능 여럿을 묻는다
            "asked": True,
            "skipped": None,
            # 그 질문 때 모델 입력에 들어간 캡처. ①에서는 see()로 묶은 캡처가 질문마다 다시 들어간다
            "captures": ctx["capture_names"] if images else [],
            "images_in_request": images,
        }
        entry.update(parts)
        if first is not None:
            entry["first_attempt"] = first  # 빈 답이던 첫 시도의 행동 원문
        truncs = st.episode["truncated"] - cut_before[0]
        lengths = st.episode["length"] - cut_before[1]
        entry["action_truncations"] = truncs
        entry["length_cutoffs"] = lengths
        if not parts["talk"].strip():
            st.add("empty_answers")
            invalid.append({"question_id": qid, "why": "다시 물어도 빈 답"})
        elif truncs or lengths:
            # 답은 있지만 행동 목록이나 응답 길이가 잘려 뒷부분이 빠졌을 수 있다. 무효로 치지는 않고 표시만 한다
            cut.append({"question_id": qid, "action_truncations": truncs, "length_cutoffs": lengths})
        answers.append(entry)
        return entry

    def skip(qid, reason, feature_id=""):
        answers.append({"question_id": qid, "feature_id": feature_id, "asked": False, "skipped": reason,
                        "captures": [], "images_in_request": 0, "actions": [], "think": "", "talk": ""})

    try:
        agent = build_agent(ctx["condition"], unit, ctx["cfg"]["neutral_agent_name"])
        # 시작 안내 (폼 설명 대응, 프로토콜 8번). "처음 보는 서비스" 문장은 페르소나가 아니라 여기에 둔다(7번)
        agent.listen(q["START"])
        # 섹션 안내와 캡처를 see() 한 번에 준다. 나눠서 주면 이전 화면 다시 보여주기(1)로 마지막 묶음만 남는다
        section = fill(q["SECTION4"], service_name=ctx["service_name"], platform_label=ctx["platform_label"])
        # 프로토콜 2번: 화면별 기능 설명(feature_description)과 S번호는 넣지 않는다
        if ctx["input_mode"] == "image":
            agent.see(images=ctx["image_paths"], description=section)
        else:
            texts = "\n\n".join(f"화면 {i}: {s['text']}" for i, s in enumerate(ctx["screens"], 1))
            agent.see(description=f"{section}\n\n{texts}")

        features_text = "\n".join(name for _, name in asked_features)
        use = ask(agent, "Q-AI-USE", fill(q["Q-AI-USE"], features=features_text))
        parsed_use = parse_use_answers(use["talk"] or use["think"], asked_features)
        # 판정이 안 된 기능이 있으면 두 꼬리 질문을 다 묻는다. 건너뛰어서 답을 잃는 것보다 낫다
        if any(v in ("use", "unknown") for v in parsed_use.values()):
            ask(agent, "Q-AI-WHY-USE", q["Q-AI-WHY-USE"])
        else:
            skip("Q-AI-WHY-USE", "쓸 것 같은 기능 없음")
        if any(v in ("nouse", "unknown") for v in parsed_use.values()):
            ask(agent, "Q-AI-NOUSE", fill(q["Q-AI-NOUSE"], options_4_6="\n".join(proto["options_4_6"])))
        else:
            skip("Q-AI-NOUSE", "안 쓸 것 같은 기능 없음")
        ask(agent, "Q-4-7", q["Q-4-7"])  # 폼에서 필수라 늘 묻는다
        # 캡처가 없는 기능은 묻지 않고 기록만 남긴다 (참고 초안 3번)
        for fid in ctx["missing_features"]:
            skip("", "없음", feature_id=fid)
    except AbortRun as e:
        abort = e
    except KeyboardInterrupt:
        abort = Interrupted("Ctrl-C로 멈췄다. 같은 명령으로 다시 돌리면 끝난 에피소드는 건너뛴다")
    except Exception as e:
        # TinyTroupe 안에서 예상 못 한 오류. 원인을 볼 수 있게 기록에 남기고 실패로 친다.
        abort = ApiFailed(f"예상 못 한 오류 ({type(e).__name__}: {e})")
        error_detail = traceback.format_exc()
    elapsed = round(time.time() - started, 1)

    status = "성공" if abort is None else f"{abort.label}: {abort}"
    asked = [a for a in answers if a["asked"]]
    meta = {
        # TRD 7장 실행 기록 13칸 (platform은 TRD v0.3에 추가)
        "run_id": run_id,
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "provider": ctx["provider"],
        "base_url": ctx["base_url"] or None,
        "model": ctx["model"],
        "tinytroupe_commit": ctx["tinytroupe_commit"],
        "simtrust_commit": ctx["simtrust_commit"],
        "service": ctx["service"],
        "platform": ctx["platform"],
        "condition": ctx["condition"],
        "persona_id": pid,
        "repeat": repeat,
        "seed": ctx["seed"],
        "input_mode": ctx["input_mode"],
        "cache_file": _rel(cache_file, ctx["root"]) if cache_file else None,
        "max_completion_tokens": ctx["max_completion_tokens"],
        "tokens_in": st.episode["tokens_in"],
        "tokens_in_cached": st.episode["tokens_in_cached"],
        "tokens_out": st.episode["tokens_out"],
        "elapsed_sec": elapsed,
        "status": status,
        # AI실행기.md에서 더하기로 한 칸 (TRD v0.3에 들어감)
        "protocol_version": ctx["cfg"]["protocol_version"],
        "snapshot_version": ctx["snapshot_version"],
        "action_truncations": st.episode["truncated"],
        # 아래는 이 구현에서 더한 칸 (TRD 6장: 입력 파일 경로와 설정을 남긴다)
        "batch_id": ctx["batch_id"],
        "question_order": ctx["cfg"]["question_order"],
        "questions_asked": [a["question_id"] for a in asked],
        "images_per_request": list(st.requests),
        "calls_real": st.episode["calls_real"],
        "calls_cached": st.episode["calls_cached"],
        "empty_responses": st.episode["empty"],
        "length_cutoffs": st.episode["length"],
        "usage_missing": st.episode["usage_missing"],
        "length_errors": st.episode["length_errors"],
        "retried_answers": st.episode["retried_answers"],
        "invalid_answers": invalid,
        "cut_answers": cut,
        "last_api_error": st.last_api_error,
        "output_token_weight": ctx["cfg"]["output_token_weight"],
        "max_actions_before_done": ctx["cfg"]["max_actions_before_done"],
        "max_image_stimuli_to_recall": ctx["cfg"]["max_image_stimuli_to_recall"],
        "auto_image_description": ctx["cfg"]["auto_image_description"],
        # 한글을 그대로 보냈는지 (patch_tinytroupe_json). 11/6 전 기록에는 이 칸이 없다
        "json_ensure_ascii": False,
        "neutral_agent_name": ctx["cfg"]["neutral_agent_name"] if ctx["condition"] in (0, 1) else None,
        "config_file": ctx["config_file"],
        "snapshot_file": ctx["snapshot_file"],
        "protocol_dir": ctx["protocol_dir"],
        "capture_files": ctx["capture_files"],
        "persona_file": _rel(unit["path"], ctx["root"]) if "path" in unit else None,
    }
    if error_detail:
        meta["error_detail"] = error_detail
    ctx["meta_dir"].mkdir(parents=True, exist_ok=True)
    write_json_atomic(ctx["meta_dir"] / f"{run_id}.json", meta)

    if abort is None:
        # 한 줄 = 한 에피소드 (서비스 x 플랫폼 x 조건 x 페르소나 x 회차). 실패한 에피소드는 실행 기록에만 남긴다.
        # 원문은 다 남기고 허용값 정리는 추출 단계에서 한다 (프로토콜 10번)
        line = {
            "run_id": run_id,
            "batch_id": ctx["batch_id"],
            "service": ctx["service"],
            "platform": ctx["platform"],
            "condition": ctx["condition"],
            "persona_id": pid,
            "repeat": repeat,
            "protocol_version": ctx["cfg"]["protocol_version"],
            "snapshot_version": ctx["snapshot_version"],
            "input_mode": ctx["input_mode"],
            # 모델이 다른 실행이 한 칸에 섞이지 않게 원시 응답에도 남긴다 (#35 여러 모델 비교)
            "provider": ctx["provider"],
            "model": ctx["model"],
            "question_order": ctx["cfg"]["question_order"],
            "status": "성공",
            "features": [{"feature_id": fid, "name": name} for fid, name in ctx["all_features"]],
            "use_parsed_at_runtime": parsed_use,  # 꼬리 질문을 건너뛸지 정하는 데만 썼다
            # 다시 물어도 답이 빈 질문. 하나라도 있으면 추출·판정 시트에서 이 에피소드를 빼고 개수를 알린다
            "invalid_answers": invalid,
            # 답은 있지만 행동 목록·응답 길이가 잘린 질문. 쓰되 개수를 알린다
            "cut_answers": cut,
            "answers": answers,
        }
        ctx["raw_path"].parent.mkdir(parents=True, exist_ok=True)
        with ctx["raw_path"].open("a", encoding="utf-8") as f:
            f.write(json.dumps(line, ensure_ascii=False) + "\n")

    text = "\n".join(a["think"] + "\n" + a["talk"] for a in asked)
    return {"run_id": run_id, "ok": abort is None, "elapsed": elapsed, "text": text, "abort": abort,
            "questions": len(asked), "images": list(st.requests),
            "invalid": abort is None and bool(invalid), "cut": abort is None and bool(cut)}


def decide_exit_code(episodes: list, fatal) -> int:
    if fatal is not None:
        return fatal.code
    failed = sum(1 for e in episodes if not e["ok"])
    if episodes and (failed == len(episodes) or failed / len(episodes) > FAILURE_RATE_LIMIT):
        return EXIT_API
    return EXIT_OK


def summarize(ctx: dict, episodes: list, exit_code: int) -> dict:
    st = _STATE
    t = st.totals
    ok = [e for e in episodes if e["ok"]]
    responses = t["calls_real"] + t["calls_cached"]
    all_text = "\n".join(e["text"] for e in ok)
    per_episode = [hangul_ratio(e["text"]) for e in ok]
    elapsed = round(sum(e["elapsed"] for e in episodes), 1)
    sec_per_episode = round(sum(e["elapsed"] for e in ok) / len(ok), 1) if ok else None

    def rate(n, d):
        return round(n / d, 3) if d else None

    return {
        "batch_id": ctx["batch_id"],
        "service": ctx["service"],
        "platform": ctx["platform"],
        "condition": ctx["condition"],
        "seed": ctx["seed"],
        "provider": ctx["provider"],
        "model": ctx["model"],
        "input_mode": ctx["input_mode"],
        "exit_code": exit_code,
        "episodes_planned": ctx["episodes_planned"],
        "episodes_skipped": ctx.get("episodes_skipped", 0),  # 원시 응답에 이미 있어서 건너뛴 에피소드
        "episodes_run": len(episodes),
        "episodes_ok": len(ok),
        "calls_real": t["calls_real"],
        "calls_cached": t["calls_cached"],
        "tokens_in": t["tokens_in"],
        "tokens_in_cached": t["tokens_in_cached"],
        "tokens_out": t["tokens_out"],
        "tokens_total": t["tokens_in"] + t["tokens_out"],
        "tokens_before": st.tokens_before,
        "tokens_cumulative": st.tokens_used,
        "token_cap": st.token_cap,
        "failure_rate": rate(len(episodes) - len(ok), len(episodes)),
        # 성공했지만 다시 물어도 답이 빈 질문이 있는 에피소드. 추출·판정 시트에서 빠진다
        "episodes_invalid": sum(1 for e in ok if e.get("invalid")),
        "invalid_rate": rate(sum(1 for e in ok if e.get("invalid")), len(ok)),
        "episodes_cut": sum(1 for e in ok if e.get("cut")),
        "retried_answers": t["retried_answers"],
        "empty_answers": t["empty_answers"],
        "usage_missing": t["usage_missing"],
        "length_errors": t["length_errors"],
        "output_token_weight": st.output_weight,
        "empty_rate": rate(t["empty"], t["messages"]),
        "length_cutoff_rate": rate(t["length"], responses),
        "action_truncations": t["truncated"],
        "questions_asked": sum(e["questions"] for e in ok),
        # 요청 한 번에 들어간 이미지 장수 (AI실행기.md 숫자 요약). 텍스트 모드면 0
        "images_per_request_max": max((n for e in episodes for n in e["images"]), default=0),
        "images_per_request_min": min((n for e in episodes for n in e["images"]), default=0),
        "hangul_ratio": round(hangul_ratio(all_text), 3) if ok else None,
        "hangul_ratio_min_episode": round(min(per_episode), 3) if per_episode else None,
        "elapsed_sec": elapsed,
        "sec_per_episode": sec_per_episode,
        # NFR-05 참고용: 계획한 에피소드 전체를 지금 속도로 순서대로 돌리면 걸릴 시간. 캐시 응답이면 의미 없다
        "hours_for_planned_episodes": (
            round(sec_per_episode * PLANNED_EPISODES / 3600, 1) if sec_per_episode and t["calls_real"] else None
        ),
    }


def summary_warnings(s: dict) -> list:
    """종료 코드는 안 바꾸지만 그냥 지나치면 측정값이 틀어지는 것들 (11/21 조용한 실패 점검 1·5번)."""
    out = []
    if (s.get("invalid_rate") or 0) > INVALID_RATE_WARN:
        unit = "무효 줄이" if s.get("check") == CHECK_NOUSE46 else "무효 에피소드가"
        out.append(f"{unit} {s['invalid_rate'] * 100:.1f}%다 (문턱 {INVALID_RATE_WARN * 100:.0f}%). "
                   "조건마다 빠지는 비율이 다르면 일치율이 기운다. 원인을 보고 다시 돌릴지 정한다")
    if s.get("usage_missing"):
        out.append(f"사용량(usage)이 없는 실제 호출 {s['usage_missing']}회. 비용이 그만큼 덜 세어졌다")
    return out


def print_summary(s: dict) -> None:
    # 프로토콜 시범 실행 규칙: 실제 스냅샷 시범의 응답 내용은 정답지 정리자, 판정자가 보면 안 된다.
    # 그래서 화면에는 숫자만 찍는다.
    def pct(v):
        return "-" if v is None else f"{v * 100:.1f}%"

    print("=" * 60)
    print(f"[요약] {s['batch_id']}  종료 코드 {s['exit_code']}")
    print(f"  에피소드     : 성공 {s['episodes_ok']} / 실행 {s['episodes_run']} / 계획 {s['episodes_planned']}"
          f" (이미 있어서 건너뜀 {s['episodes_skipped']})")
    print(f"  호출         : 실제 {s['calls_real']}회, 캐시 {s['calls_cached']}회")
    print(f"  토큰         : 이번 {s['tokens_total']:,} (입력 {s['tokens_in']:,} + 출력 {s['tokens_out']:,})")
    cached_share = pct(s["tokens_in_cached"] / s["tokens_in"]) if s["tokens_in"] else "-"
    print(f"  입력 중 캐시 : {s['tokens_in_cached']:,} ({cached_share}). API 쪽 프롬프트 캐시라 입력값이 싸게 매겨진다")
    print(f"  누적 토큰    : {s['tokens_cumulative']:,} / 상한 {s['token_cap']:,} (이전 실행 {s['tokens_before']:,}, "
          f"입력 토큰 환산: 출력 x{s['output_token_weight']})")
    print(f"  실패 비율    : {pct(s['failure_rate'])} (NFR-06 문턱 {FAILURE_RATE_LIMIT * 100:.0f}%)")
    print(f"  빈 답        : 다시 물은 질문 {s['retried_answers']}개, 그래도 빈 질문 {s['empty_answers']}개 -> "
          f"무효 에피소드 {s['episodes_invalid']}개 ({pct(s['invalid_rate'])})")
    print(f"  잘린 답      : {s['episodes_cut']}개 에피소드 (답은 있지만 뒷부분이 빠졌을 수 있음, 그대로 씀)")
    for w in summary_warnings(s):
        print(f"  [경고] {w}")
    print(f"  빈 응답 비율 : {pct(s['empty_rate'])}")
    print(f"  길이 초과    : {pct(s['length_cutoff_rate'])} (finish_reason=length, 그중 응답을 못 읽고 다시 물은 호출 "
          f"{s['length_errors']}회)")
    print(f"  행동 잘림    : {s['action_truncations']}회")
    print(f"  질문         : {s['questions_asked']}개 물음 (성공한 에피소드 합계)")
    print(f"  요청당 이미지: {s['images_per_request_min']}~{s['images_per_request_max']}장")
    print(f"  한글 비율    : 전체 {pct(s['hangul_ratio'])}, 에피소드 최저 {pct(s['hangul_ratio_min_episode'])}")
    per_ep = "-" if s["sec_per_episode"] is None else f"{s['sec_per_episode']}초"
    print(f"  걸린 시간    : {s['elapsed_sec']}초, 에피소드 평균 {per_ep}")
    if s["hours_for_planned_episodes"] is not None:
        print(f"  {PLANNED_EPISODES}에피소드 환산: {s['hours_for_planned_episodes']}시간 (순서대로 돌릴 때)")
    print("=" * 60)


def setup_tinytroupe(cfg: dict, root: Path, provider: str, label: str):
    """TinyTroupe를 불러 설정을 검사하고 실행기 감싸기를 건다. 본실험 흐름과 점검 모드가 같이 쓴다.
    (모델, 응답 토큰 상한, batch_id)를 돌려준다."""
    os.chdir(root)  # TinyTroupe는 import 시점에 현재 폴더의 config.ini를 읽는다
    import tinytroupe  # noqa: F401
    from tinytroupe import config_manager
    from tinytroupe.agent import TinyPerson

    model, max_completion_tokens = check_tinytroupe_settings(config_manager, provider)

    stamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    batch_id = f"{label}_{stamp}_{secrets.token_hex(2)}"
    if cfg["tinytroupe_log_dir"]:
        relocate_tinytroupe_log(root / cfg["tinytroupe_log_dir"], f"tinytroupe.{batch_id}.log")

    install_guards()
    patch_tinytroupe_json()
    # 기본값 15를 그대로 쓴다. 3으로 낮추면 [THINK, THINK, TALK, DONE]이 [THINK, THINK, DONE]이 돼서 답이 사라진다.
    # (TRD FR-03-07의 "호출 3회"는 TRD v0.3에서 고친다)
    TinyPerson.MAX_ACTIONS_BEFORE_DONE = cfg["max_actions_before_done"]
    # 응답 내용이 화면에 찍히지 않게 한다 (print_summary 주석 참고)
    TinyPerson.communication_display = False
    # 프로토콜 3번: 이전 화면 다시 보여주기 수, 자동 영어 요약
    TinyPerson.MAX_IMAGE_STIMULI_TO_RECALL = cfg["max_image_stimuli_to_recall"]
    if not cfg["auto_image_description"]:
        # 사람은 못 받는 영어 해석 문장이고, 클래스 공용 캐시를 거쳐 다른 에피소드에도 들어간다
        TinyPerson._describe_images = _no_image_description
    return model, max_completion_tokens, batch_id


def run(args, root: Path) -> int:
    global _STATE

    if args.check:
        return run_check(args, root)
    if args.condition == 3:
        raise Stop(EXIT_USAGE, "조건 3(후기 검색)은 아직 자리만 있다. 후기 출처가 정해진 뒤 넣는다 (FR-03-03)")

    # --- 입력 검사 (여기까지는 아무것도 쓰지 않는다) ---
    config_path = root / args.config
    cfg = load_json(config_path, "실행 설정")
    problems = validate_config(cfg)
    if problems:
        raise Stop(EXIT_INPUT, "실행 설정 검증 실패\n  - " + "\n  - ".join(problems))

    protocol_dir = root / cfg["protocol_dir"]
    protocol, problems = load_protocol(protocol_dir)
    if problems:
        raise Stop(EXIT_INPUT, "프로토콜 파일 검증 실패\n  - " + "\n  - ".join(problems))
    feature_ids = [fid for fid, _ in protocol["features"]]

    # 앱과 웹은 화면이 달라서 스냅샷도 플랫폼마다 따로 둔다
    snapshot_path = root / cfg["snapshot_root"] / args.service / args.platform / "snapshot.json"
    snap = load_json(snapshot_path, "스냅샷")
    images_dir = root / cfg["images_root"] / args.service / args.platform if cfg["images_root"] else None
    problems = validate_snapshot(snap, args.service, args.platform, cfg["input_mode"], images_dir,
                                 cfg["require_random_capture_names"], feature_ids)

    personas_dir = root / cfg["personas_dir"].replace("{service}", args.service)
    if not personas_dir.is_dir():
        raise Stop(EXIT_USAGE, f"페르소나 폴더가 없다: {personas_dir}")
    personas, persona_problems = load_personas(personas_dir, args.limit_personas)
    problems += persona_problems
    if problems:
        raise Stop(EXIT_INPUT, "입력 검증 실패\n  - " + "\n  - ".join(problems))

    if args.condition == 0:
        n_slots = min(CONDITION0_SLOTS, args.limit_personas or CONDITION0_SLOTS)
        units = [{"persona_id": f"C0-{i:02d}"} for i in range(1, n_slots + 1)]
    else:
        units = personas
    done = recorded_episodes(root / cfg["raw_responses_path"])

    # --- 설정 검사 ---
    provider, base_url = check_env(root)
    tokens_before = previous_tokens(root / cfg["meta_dir"], provider, cfg["output_token_weight"])
    model, max_completion_tokens, batch_id = setup_tinytroupe(
        cfg, root, provider, f"{args.service}_{args.platform}_c{args.condition}")

    missing = snap.get("missing_features", [])
    screens = snap["screens"]
    image_paths = []
    if cfg["input_mode"] == "image":
        # 경로가 글자로 모델 입력에 들어가서 PC 경로가 안 보이게 리포 기준 상대 경로로 넘긴다
        image_paths = [_rel(images_dir / s["image"], root) for s in screens]
    ctx = {
        "root": root,
        "cfg": cfg,
        "service": args.service,
        "platform": args.platform,
        "condition": args.condition,
        "seed": args.seed,  # 지금은 기록만 한다. TinyTroupe가 API에 seed를 넘기지 않는다
        "batch_id": batch_id,
        "provider": provider,
        "base_url": base_url,
        "model": model,
        "model_tag": model_tag(model),
        "max_completion_tokens": max_completion_tokens,
        "tinytroupe_commit": tinytroupe_commit(),
        "simtrust_commit": simtrust_commit(root),
        "input_mode": cfg["input_mode"],
        "images_dir": images_dir,
        "snapshot_version": snap["snapshot_version"],
        "service_name": snap["service_name"],
        "platform_label": PLATFORM_LABEL[args.platform],
        "screens": screens,
        "image_paths": image_paths,
        "capture_names": [Path(p).name for p in image_paths],
        "capture_files": image_paths,
        "protocol": protocol,
        "protocol_dir": _rel(protocol_dir, root),
        "all_features": protocol["features"],
        "asked_features": [f for f in protocol["features"] if f[0] not in missing],
        "missing_features": missing,
        "config_file": _rel(config_path, root),
        "snapshot_file": _rel(snapshot_path, root),
        "raw_path": root / cfg["raw_responses_path"],
        "meta_dir": root / cfg["meta_dir"],
        "cache_dir": root / cfg["cache_dir"],
        "episodes_planned": len(units) * args.repeat,
    }
    _STATE = RunState(cfg["token_cap"], cfg["empty_retries"], tokens_before, cfg["output_token_weight"])

    print(f"[실행] {batch_id}: {provider}/{model}, {args.platform}, 조건 {args.condition}, "
          f"{'슬롯' if args.condition == 0 else '페르소나'} {len(units)} x 반복 {args.repeat}, "
          f"캡처 {len(screens)}장({cfg['input_mode']}), 기능 {len(ctx['asked_features'])}개")

    same = {"service": args.service, "platform": args.platform, "condition": args.condition, "provider": provider,
            "model": model, "protocol_version": cfg["protocol_version"], "snapshot_version": snap["snapshot_version"],
            "input_mode": cfg["input_mode"], "question_order": cfg["question_order"]}
    plan = [(unit, repeat) for unit in units for repeat in range(1, args.repeat + 1)]
    todo = [(unit, repeat) for unit, repeat in plan
            if episode_key({**same, "persona_id": unit["persona_id"], "repeat": repeat}) not in done]
    ctx["episodes_skipped"] = len(plan) - len(todo)
    if ctx["episodes_skipped"]:
        print(f"[이어서] 원시 응답에 이미 있는 에피소드 {ctx['episodes_skipped']}개는 다시 돌리지 않는다. "
              f"남은 {len(todo)}개만 돈다")

    episodes, fatal = run_episodes(ctx, todo, run_episode)
    exit_code = decide_exit_code(episodes, fatal)
    summary = summarize(ctx, episodes, exit_code)
    ctx["meta_dir"].mkdir(parents=True, exist_ok=True)
    write_json_atomic(ctx["meta_dir"] / f"{batch_id}.summary.json", summary)
    print_summary(summary)
    return exit_code


def run_episodes(ctx: dict, todo: list, one) -> tuple:
    """에피소드를 차례로 돌린다. 본실험 흐름과 점검 모드가 같이 쓴다. (에피소드 결과 목록, 멈춘 이유)를 돌려준다."""
    episodes, fatal = [], None
    try:
        for unit, repeat in todo:
            ep = one(ctx, unit, repeat)
            episodes.append(ep)
            print(f"  {ep['run_id']}: {'성공' if ep['ok'] else ep['abort'].label} ({ep['elapsed']}초)")
            if ep["ok"]:
                continue
            if ep["abort"].fatal:
                # 인증, 설정, 비용 상한, Ctrl-C는 다음 에피소드도 못 돈다. 바로 멈춘다.
                fatal = ep["abort"]
                print(f"[중단] {ep['abort']}", file=sys.stderr)
                break
            # 그 밖의 실패는 실행 기록에 남기고 다음 에피소드로 간다. 종료 코드는 끝에서 실패율로 정한다.
            print(f"[실패] {ep['abort']} (다음 에피소드로 넘어간다)", file=sys.stderr)
    except KeyboardInterrupt:
        # 에피소드 사이에 멈춘 경우. 끝난 에피소드 기록은 이미 써 있고, 요약만 남긴다
        fatal = Interrupted("Ctrl-C로 멈췄다. 같은 명령으로 다시 돌리면 끝난 에피소드는 건너뛴다")
        print(f"[중단] {fatal}", file=sys.stderr)
    return episodes, fatal


# ---------------------------------------------------------------------------
# 무관심 재현 점검 모드 (--check used6m)
# ---------------------------------------------------------------------------

def run_check_episode(ctx: dict, unit: dict, repeat: int):
    """페르소나에게 시작 안내와 화면 없이 점검 질문 하나만 묻는다. 매번 새 에이전트다(두 계획 2장).
    used6m은 폼 2-6, nouse46은 폼 4-6(기능 4개 한 번에)."""
    from tinytroupe.clients import force_api_cache

    st = _STATE
    st.episode = _new_counts()
    st.last_api_error = None
    st.requests = []
    pid = unit["persona_id"]
    run_id = f"{ctx['batch_id']}_{pid}_r{repeat}"
    check = ctx["check"]
    qid = CHECK_QUESTION_IDS[check]

    cache_file = None
    if ctx["cfg"]["cache"]:
        # 본실험 캐시 폴더(서비스_플랫폼_조건_모델)와 겹치지 않게 점검 이름(used6m_, nouse46_)으로 시작하는 폴더를 쓴다
        cache_file = ctx["cache_dir"] / f"{check}_c{ctx['condition']}_{ctx['model_tag']}" / f"{pid}_r{repeat}.json"
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        force_api_cache(True, str(cache_file))
    else:
        force_api_cache(False)

    answers, choice, picks, abort, error_detail = [], None, None, None, None
    started = time.time()
    try:
        agent = build_agent(ctx["condition"], unit, ctx["cfg"]["neutral_agent_name"])
        # 못 읽으면 같은 에이전트에게 같은 질문을 한 번 더 묻는다(두 계획 2장 답 읽기)
        for attempt in (1, 2):
            actions = agent.listen_and_act(ctx["question"], return_actions=True, communication_display=False)
            entry = {"question_id": qid, "attempt": attempt}
            entry.update(split_actions(actions))
            answers.append(entry)
            if check == CHECK_USED6M:
                choice = read_choice(entry["talk"])
                if choice:
                    break
            else:
                # TALK만 읽는다(행동 사이는 빈 줄). 첫 답에서 읽힌 기능은 첫 답, 못 읽은 기능만 둘째 답에서 (read_nouse46.py)
                now = rn46.read_picks(rn46.talk_text(entry["actions"]), ctx["feature_ids"], ctx["options"])
                picks = now if picks is None else rn46.merge_attempts(picks, now)
                if not rn46.missing(picks):
                    break
    except AbortRun as e:
        abort = e
    except KeyboardInterrupt:
        abort = Interrupted("Ctrl-C로 멈췄다. 같은 명령으로 다시 돌리면 끝난 에피소드는 건너뛴다")
    except Exception as e:
        abort = ApiFailed(f"예상 못 한 오류 ({type(e).__name__}: {e})")
        error_detail = traceback.format_exc()
    elapsed = round(time.time() - started, 1)

    status = "성공" if abort is None else f"{abort.label}: {abort}"
    meta = {
        "run_id": run_id,
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "check": check,
        "provider": ctx["provider"],
        "base_url": ctx["base_url"] or None,
        "model": ctx["model"],
        "tinytroupe_commit": ctx["tinytroupe_commit"],
        "simtrust_commit": ctx["simtrust_commit"],
        "service": None,  # 화면을 안 준다
        "platform": None,
        "condition": ctx["condition"],
        "persona_id": pid,
        "repeat": repeat,
        "seed": ctx["seed"],
        "cache_file": _rel(cache_file, ctx["root"]) if cache_file else None,
        "max_completion_tokens": ctx["max_completion_tokens"],
        "tokens_in": st.episode["tokens_in"],
        "tokens_in_cached": st.episode["tokens_in_cached"],
        "tokens_out": st.episode["tokens_out"],
        "elapsed_sec": elapsed,
        "status": status,
        "protocol_version": ctx["cfg"]["protocol_version"],
        "action_truncations": st.episode["truncated"],
        "batch_id": ctx["batch_id"],
        "attempts": len(answers),
        "calls_real": st.episode["calls_real"],
        "calls_cached": st.episode["calls_cached"],
        "empty_responses": st.episode["empty"],
        "length_cutoffs": st.episode["length"],
        "usage_missing": st.episode["usage_missing"],
        "last_api_error": st.last_api_error,
        "output_token_weight": ctx["cfg"]["output_token_weight"],
        "max_actions_before_done": ctx["cfg"]["max_actions_before_done"],
        "json_ensure_ascii": False,
        "neutral_agent_name": ctx["cfg"]["neutral_agent_name"] if ctx["condition"] == 1 else None,
        "config_file": ctx["config_file"],
        "question_file": ctx["question_file"],
        "persona_file": _rel(unit["path"], ctx["root"]),
    }
    if error_detail:
        meta["error_detail"] = error_detail
    ctx["meta_dir"].mkdir(parents=True, exist_ok=True)
    write_json_atomic(ctx["meta_dir"] / f"{run_id}.json", meta)

    if abort is None:
        line = {
            "run_id": run_id,
            "batch_id": ctx["batch_id"],
            "check": check,
            "condition": ctx["condition"],
            "persona_id": pid,
            # 묶음을 나눌 때 쓴다(계획 2장: 나이는 페르소나 age로 22세 이하 / 23세 이상)
            "persona_age": unit["spec"]["persona"]["age"],
            "repeat": repeat,
            "protocol_version": ctx["cfg"]["protocol_version"],
            "provider": ctx["provider"],
            "model": ctx["model"],
            "status": "성공",
            "attempts": len(answers),
            "answers": answers,
        }
        if check == CHECK_USED6M:
            line["choice"] = choice  # "있다" / "없다" / None(두 번 다 아니면 무효)
        else:
            # 기능마다 읽은 보기. 빈 목록은 무효 줄. 판정 스크립트가 TALK를 같은 함수로 다시 읽어 맞춰 본다
            line["picks"] = picks
            line["invalid_features"] = rn46.missing(picks)
            # 판정 스크립트가 같은 코드·같은 질문으로 돌았는지 확인한다(+dirty 없음, 질문 해시 하나)
            line["simtrust_commit"] = ctx["simtrust_commit"]
            line["question_sha256"] = ctx["question_sha256"]
        ctx["raw_path"].parent.mkdir(parents=True, exist_ok=True)
        with ctx["raw_path"].open("a", encoding="utf-8") as f:
            f.write(json.dumps(line, ensure_ascii=False) + "\n")

    out = {"run_id": run_id, "ok": abort is None, "elapsed": elapsed, "abort": abort, "choice": choice,
           "attempts": len(answers)}
    if check == CHECK_NOUSE46:
        n_invalid = len(rn46.missing(picks)) if picks is not None else len(ctx["feature_ids"])
        out.update(lines_read=len(ctx["feature_ids"]) - n_invalid, lines_invalid=n_invalid)
    return out


def summarize_check(ctx: dict, episodes: list, exit_code: int) -> dict:
    t = _STATE.totals
    ok = [e for e in episodes if e["ok"]]
    s = {
        "batch_id": ctx["batch_id"],
        "check": ctx["check"],
        "condition": ctx["condition"],
        "seed": ctx["seed"],
        "provider": ctx["provider"],
        "model": ctx["model"],
        "exit_code": exit_code,
        "episodes_planned": ctx["episodes_planned"],
        "episodes_skipped": ctx["episodes_skipped"],
        "episodes_run": len(episodes),
        "episodes_ok": len(ok),
    }
    if ctx["check"] == CHECK_USED6M:
        count = Counter(e["choice"] or "무효" for e in ok)
        # 이번에 돈 에피소드만 센다. 묶음별 비율과 가중은 분석 단계에서 점검 원시 응답 전체로 낸다
        s["answers"] = {k: count.get(k, 0) for k in (*CHECK_CHOICES, "무효")}
        # 무효 답 비율. 유효 답(있다·없다)만 분모에 들어가서, 많으면 남은 답이 한쪽으로 기울 수 있다
        invalid_rate = round(count.get("무효", 0) / len(ok), 3) if ok else None
    else:
        # 보기별 숫자는 찍지 않는다. 읽은 줄과 무효 줄 수만 (무관심보기점검_계획.md 2장)
        read, bad = sum(e["lines_read"] for e in ok), sum(e["lines_invalid"] for e in ok)
        s["lines"] = {"읽음": read, "무효": bad}
        invalid_rate = round(bad / (read + bad), 3) if (read + bad) else None
    return {
        **s,
        "asked_twice": sum(1 for e in ok if e["attempts"] > 1),
        "calls_real": t["calls_real"],
        "calls_cached": t["calls_cached"],
        "tokens_in": t["tokens_in"],
        "tokens_in_cached": t["tokens_in_cached"],
        "tokens_out": t["tokens_out"],
        "tokens_total": t["tokens_in"] + t["tokens_out"],
        "tokens_before": _STATE.tokens_before,
        "tokens_cumulative": _STATE.tokens_used,
        "token_cap": _STATE.token_cap,
        "failure_rate": round((len(episodes) - len(ok)) / len(episodes), 3) if episodes else None,
        "action_truncations": t["truncated"],
        "invalid_rate": invalid_rate,
        "usage_missing": t["usage_missing"],
        "output_token_weight": _STATE.output_weight,
        "elapsed_sec": round(sum(e["elapsed"] for e in episodes), 1),
    }


def print_summary_check(s: dict) -> None:
    print("=" * 60)
    print(f"[점검 요약] {s['batch_id']}  종료 코드 {s['exit_code']}")
    print(f"  에피소드     : 성공 {s['episodes_ok']} / 실행 {s['episodes_run']} / 계획 {s['episodes_planned']}"
          f" (이미 있어서 건너뜀 {s['episodes_skipped']})")
    if s["check"] == CHECK_USED6M:
        a = s["answers"]
        print(f"  답           : 있다 {a['있다']}, 없다 {a['없다']}, 무효 {a['무효']} (다시 물은 에피소드 {s['asked_twice']})")
    else:
        n = s["lines"]
        print(f"  기능 줄      : 읽음 {n['읽음']}, 무효 {n['무효']} (다시 물은 에피소드 {s['asked_twice']})")
    print(f"  호출         : 실제 {s['calls_real']}회, 캐시 {s['calls_cached']}회")
    print(f"  토큰         : 이번 {s['tokens_total']:,}, 누적 {s['tokens_cumulative']:,} / 상한 {s['token_cap']:,}")
    rate = "-" if s["failure_rate"] is None else f"{s['failure_rate'] * 100:.1f}%"
    print(f"  실패 비율    : {rate} (NFR-06 문턱 {FAILURE_RATE_LIMIT * 100:.0f}%)")
    print(f"  걸린 시간    : {s['elapsed_sec']}초")
    for w in summary_warnings(s):
        print(f"  [경고] {w}")
    print("=" * 60)


def run_check(args, root: Path) -> int:
    """점검 모드(used6m: 무관심 재현 점검, nouse46: 무관심 보기 점검). 스냅샷 칸은 읽지 않는다.
    원시 응답과 캐시는 본실험과 따로 둔다. 실행 기록 폴더(meta_dir)는 설정 파일을 따른다.
    used6m은 본실험 설정을 그대로 써서 본실험과 같이 쓰고(비용 상한 합산), nouse46 설정은 runs/explore3/meta를 따로 쓴다."""
    global _STATE

    check = args.check
    qid = CHECK_QUESTION_IDS[check]
    config_path = root / args.config
    cfg = load_json(config_path, "실행 설정")
    problems = validate_config(cfg)
    if problems:
        raise Stop(EXIT_INPUT, "실행 설정 검증 실패\n  - " + "\n  - ".join(problems))
    protocol_dir = root / cfg["protocol_dir"]
    feature_ids, options = [], []
    if check == CHECK_USED6M:
        question, problems = load_check_question(protocol_dir)
    else:
        question, feature_ids, options, problems = load_nouse46_question(protocol_dir)
    if "{service}" in cfg["personas_dir"]:
        problems.append("점검 모드는 서비스가 없어서 personas_dir 에 {service} 를 쓸 수 없다")
    personas_dir = root / cfg["personas_dir"]
    if not problems and not personas_dir.is_dir():
        raise Stop(EXIT_USAGE, f"페르소나 폴더가 없다: {personas_dir}")
    if not problems:
        personas, persona_problems = load_personas(personas_dir, args.limit_personas)
        problems += persona_problems
    if problems:
        raise Stop(EXIT_INPUT, "입력 검증 실패\n  - " + "\n  - ".join(problems))
    raw_path = check_raw_path(root / cfg["raw_responses_path"], check)
    done = recorded_episodes(raw_path, CHECK_EPISODE_KEY)

    provider, base_url = check_env(root)
    tokens_before = previous_tokens(root / cfg["meta_dir"], provider, cfg["output_token_weight"])
    model, max_completion_tokens, batch_id = setup_tinytroupe(cfg, root, provider, f"{check}_c{args.condition}")
    ctx = {
        "root": root,
        "cfg": cfg,
        "check": check,
        "feature_ids": feature_ids,
        "options": options,
        "condition": args.condition,
        "seed": args.seed,
        "batch_id": batch_id,
        "provider": provider,
        "base_url": base_url,
        "model": model,
        "model_tag": model_tag(model),
        "max_completion_tokens": max_completion_tokens,
        "tinytroupe_commit": tinytroupe_commit(),
        "simtrust_commit": simtrust_commit(root, untracked=(check == CHECK_NOUSE46)),
        "question": question,
        "question_sha256": hashlib.sha256(question.encode("utf-8")).hexdigest(),
        "question_file": _rel(protocol_dir / "questions" / f"{qid}.txt", root),
        "config_file": _rel(config_path, root),
        "raw_path": raw_path,
        "meta_dir": root / cfg["meta_dir"],
        "cache_dir": root / cfg["cache_dir"],
        "episodes_planned": len(personas) * args.repeat,
    }
    _STATE = RunState(cfg["token_cap"], cfg["empty_retries"], tokens_before, cfg["output_token_weight"])
    print(f"[점검] {batch_id}: {provider}/{model}, 조건 {args.condition}, 페르소나 {len(personas)} x 반복 {args.repeat}, "
          f"{'폼 2-6' if check == CHECK_USED6M else '폼 4-6(기능 4개)'} 한 문항")

    same = {"check": check, "condition": args.condition, "provider": provider, "model": model,
            "protocol_version": cfg["protocol_version"]}
    plan = [(unit, repeat) for unit in personas for repeat in range(1, args.repeat + 1)]
    todo = [(unit, repeat) for unit, repeat in plan
            if episode_key({**same, "persona_id": unit["persona_id"], "repeat": repeat}, CHECK_EPISODE_KEY) not in done]
    ctx["episodes_skipped"] = len(plan) - len(todo)
    if ctx["episodes_skipped"]:
        print(f"[이어서] 점검 원시 응답에 이미 있는 에피소드 {ctx['episodes_skipped']}개는 다시 돌리지 않는다. "
              f"남은 {len(todo)}개만 돈다")

    episodes, fatal = run_episodes(ctx, todo, run_check_episode)
    exit_code = decide_exit_code(episodes, fatal)
    summary = summarize_check(ctx, episodes, exit_code)
    ctx["meta_dir"].mkdir(parents=True, exist_ok=True)
    write_json_atomic(ctx["meta_dir"] / f"{batch_id}.summary.json", summary)
    print_summary_check(summary)
    return exit_code


def main(argv=None, root: Path = ROOT) -> int:
    args = parse_args(argv)
    try:
        return run(args, Path(root))
    except Stop as e:
        print(f"[중단] {e}", file=sys.stderr)
        return e.code


if __name__ == "__main__":
    raise SystemExit(main())
