"""탐색 분석 3 답 읽기 (docs/measurement/무관심보기점검_계획.md 2장 "답 읽기").

실행기(run_simulation.py --check nouse46)와 판정 스크립트(judge_nouse46.py)가 이 함수 하나를 같이 쓴다.
두 곳의 읽기가 달라서 "다시 묻지 않았는데 무효"인 줄이 생기는 걸 막으려는 것이다. 표준 라이브러리만 쓴다.

규칙 (계획 2장)
- TALK 글만 받는다. 줄바꿈으로 나눈다
- 기능 번호는 F나 f 바로 뒤의 1~4 숫자 하나다. 뒤에 숫자가 더 붙으면 번호가 아니다. 기호(**, -)는 상관없다
- 번호가 한 종류만 나오는 줄은 그 기능 줄이다
- 번호가 없는 줄은 바로 위 기능 줄에 이어 붙인다. 빈 줄을 만나면 이어 붙이기를 끊는다. 첫 기능 줄 앞의 줄은 버린다
- 번호가 두 종류 이상 나오는 줄은 버리고, 그 뒤 번호 없는 줄도 다음 기능 줄까지 버린다
- 같은 번호가 여러 줄이면 보기를 합친다
- 보기는 기능 줄과 이어 붙인 줄을 합친 글에서 공백을 빼고 글자가 들어 있는지로 찾는다(extract_reasons.options_in과 같은 방식). 부정문이어도 센다
"""

import re

_FEATURE_NO = re.compile(r"[Ff]([1-4])(?![0-9])")


def options_in(piece: str, options: list) -> list:
    """extract_reasons.options_in과 같은 방식. 공백을 다 빼고 보기 글자가 들어 있는지 본다."""
    flat = re.sub(r"\s+", "", piece)
    return [o for o in options if re.sub(r"\s+", "", o) in flat]


def talk_text(actions) -> str:
    """에이전트 행동 목록에서 읽을 글. TALK만 쓰고, TALK 행동이 여러 개면 빈 줄로 잇는다.
    그래서 행동 사이에서 이어 붙이기가 끊긴다(둘째 TALK의 번호 없는 맺음말이 앞 기능에 붙지 않는다. 계획 변경 기록 12/5)."""
    return "\n\n".join(a["content"] for a in actions or [] if a.get("type") == "TALK" and a.get("content"))


def read_picks(text, feature_ids: list, options: list) -> dict:
    """기능마다 고른 보기. {"F1": [보기, ...], ...}. 보기 순서는 options 순서. 못 읽은 기능은 빈 목록."""
    found = {fid: set() for fid in feature_ids}
    current, piece = None, []  # 지금 기능 번호와, 그 기능 줄에 이어 붙인 줄들

    def flush():
        # 기능 줄과 이어 붙인 줄을 합친 뒤에 보기를 찾는다. 보기 하나가 두 줄로 나뉘어도 읽힌다
        if current is not None:
            found[current].update(options_in("\n".join(piece), options))

    for line in (text or "").splitlines():
        numbers = {"F" + m.group(1) for m in _FEATURE_NO.finditer(line)}
        if not line.strip() or numbers:
            flush()  # 빈 줄이나 번호 있는 줄에서 앞 기능 줄이 끝난다
            current, piece = None, []
        if not line.strip() or len(numbers) > 1:
            continue  # 빈 줄은 이어 붙이기를 끊고, 번호가 둘 이상인 줄은 뒤에 이어지는 줄까지 버린다
        if len(numbers) == 1:
            fid = numbers.pop()
            current = fid if fid in found else None
        if current is not None:
            piece.append(line)
    flush()
    return {fid: [o for o in options if o in found[fid]] for fid in feature_ids}


def merge_attempts(first: dict, second) -> dict:
    """다시 물은 답 합치기 (계획 2장). 첫 답에서 읽힌 기능은 첫 답을 쓰고, 못 읽은 기능만 둘째 답에서 읽는다."""
    if second is None:
        return dict(first)
    return {fid: (picks if picks else second.get(fid, [])) for fid, picks in first.items()}


def missing(picks: dict) -> list:
    """보기를 하나도 못 읽은 기능 번호."""
    return [fid for fid, p in picks.items() if not p]
