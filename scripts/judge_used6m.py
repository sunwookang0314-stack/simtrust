# 무관심 재현 점검 AI 쪽 판정 (docs/measurement/무관심재현점검_계획.md 2장 묶음, 3장 판정)
# 입력: 실행기 --check used6m 원시 응답(*.used6m.jsonl, 조건 1·2가 한 파일에 쌓인다)과 사람 쪽 묶음 숫자 human_used6m.json
# 사람 쪽 숫자는 응답 원본을 가진 폼 소유자가 저장소 밖 로컬 스크립트(count_human.py)로 센다. 묶음별 사람 수와 비율만 들어 있다(계획 1장)
# 사용: python -I -X utf8 judge_used6m.py --human human_used6m.json --raw <raw_responses.used6m.jsonl ...> [--out result_used6m.json]
import argparse, json, math, os, random, sys
from collections import defaultdict

CELL_GROUP = {"S1": "재학", "S2": "재학", "J": "졸업 후 취업 준비", "W": "직장"}  # 계획 2장 4칸 패널
PER_CELL, REPEAT = 10, 5  # 칸마다 10명, 페르소나마다 5번 (계획 2장)
BOOT, SEED = 2000, 20261203
VERDICT = {"in": "무관심층 재현됨", "low": "열성 사용자 쪽으로 쏠림", "high": "무관심 과다"}
ROLE = {2: "본 점검", 1: "참고"}


class CantJudge(Exception):
    pass


def load(paths):
    """조건별 에피소드. 조건 1·2만 받는다(점검 모드는 조건 0이 없다)"""
    by_cond, meta = {1: {}, 2: {}}, defaultdict(set)
    for p in paths:
        with open(p, encoding="utf-8") as f:
            for i, line in enumerate(f, 1):
                if not line.strip():
                    continue
                d = json.loads(line)
                where = f"{p} {i}행"
                if d.get("check") != "used6m":
                    sys.exit(f"{where}: used6m 점검 줄이 아니다")
                cond = d.get("condition")
                if cond not in by_cond:
                    sys.exit(f"{where}: 조건이 1이나 2가 아니다 ({cond})")
                key = (d.get("persona_id"), d.get("repeat"))
                if key in by_cond[cond]:
                    sys.exit(f"{where}: 조건 {cond}에 같은 에피소드가 두 번 있다 {key}")
                prefix = str(key[0]).split("-")[0]
                if prefix not in CELL_GROUP:
                    sys.exit(f"{where}: 패널 칸을 모르는 페르소나 {key[0]}")
                if not isinstance(d.get("persona_age"), int):
                    sys.exit(f"{where}: persona_age가 없거나 정수가 아니다")
                if d.get("choice") not in ("있다", "없다", None):
                    sys.exit(f"{where}: choice 값이 있다/없다/null이 아니다")
                by_cond[cond][key] = {"pid": key[0], "cell": prefix, "group": CELL_GROUP[prefix],
                                      "age": "22세 이하" if d["persona_age"] <= 22 else "23세 이상", "choice": d["choice"]}
                for k in ("provider", "model", "protocol_version", "batch_id"):
                    meta[k].add(str(d.get(k)))
    # 조건 1·2는 같은 모델·프로토콜로 돌린다(계획 2장 "모델과 설정은 본실험과 같게")
    for k in ("provider", "model", "protocol_version"):
        if len(meta[k]) > 1:
            sys.exit(f"{k}가 섞여 있다: {sorted(meta[k])}")
    return by_cond, {k: sorted(v) for k, v in meta.items()}


def cells_check(eps):
    """칸(S1·S2·J·W)마다 페르소나 수와 유효 답 수. 칸이 비거나 10명이 아니면 문제로 적는다"""
    per = {c: {"personas": set(), "episodes": 0, "valid": 0} for c in CELL_GROUP}
    for e in eps.values():
        c = per[e["cell"]]
        c["personas"].add(e["pid"])
        c["episodes"] += 1
        c["valid"] += e["choice"] is not None
    out = {c: {"personas": len(v["personas"]), "episodes": v["episodes"], "valid": v["valid"]} for c, v in per.items()}
    problems = [f"{c} 칸에 유효 답이 없다" for c, v in out.items() if v["valid"] == 0]
    warnings = [f"{c} 칸 페르소나 {v['personas']}명 (계획 {PER_CELL}명)" for c, v in out.items()
                if v["valid"] and v["personas"] != PER_CELL]
    warnings += [f"{c} 칸 에피소드 {v['episodes']}개 (계획 {v['personas'] * REPEAT}개)" for c, v in out.items()
                 if v["valid"] and v["episodes"] != v["personas"] * REPEAT]
    return out, problems, warnings


def rate_of(rows):
    no, valid = sum(r[0] for r in rows), sum(r[1] for r in rows)
    return no / valid if valid else None


def weighted(by_group, weights):
    rates = {g: rate_of(rows) for g, rows in by_group.items()}
    if any(r is None for r in rates.values()):
        return None, rates
    if weights is None:
        return rate_of([r for rows in by_group.values() for r in rows]), rates
    w = sum(weights.values())
    return sum(weights[g] / w * rates[g] for g in weights), rates


def judge(eps, human, rng):
    weighting = human["weighting"]
    if weighting == "가중 없음":
        gkey = lambda e: "전체"
    elif weighting == "재학·졸업 두 묶음":
        gkey = lambda e: "재학" if e["group"] == "재학" else "졸업"
    else:
        gkey = lambda e: e["group"]
    acc = {}  # 페르소나마다 [묶음, 없다 수, 유효 답 수]
    for e in eps.values():
        a = acc.setdefault(e["pid"], [gkey(e), 0, 0])
        a[1] += e["choice"] == "없다"
        a[2] += e["choice"] is not None
    by_group = defaultdict(list)
    for g, no, valid in acc.values():
        by_group[g].append((no, valid))
    weights = human["weights"]
    if weights is not None and set(weights) != set(by_group):
        raise CantJudge(f"가중 묶음이 안 맞다: 사람 {sorted(weights)} / AI {sorted(by_group)}")
    point, rates = weighted(by_group, weights)
    if point is None:
        raise CantJudge("유효 답이 없는 묶음이 있다: " + ", ".join(g for g, r in rates.items() if r is None))
    # AI 구간: 가중에 쓴 묶음마다 따로 페르소나 단위로 다시 뽑고 같은 가중으로 합친다 (계획 3장)
    boots, skipped = [], 0
    for _ in range(BOOT):
        b, _ = weighted({g: [rng.choice(rows) for _ in rows] for g, rows in by_group.items()}, weights)
        if b is None:
            skipped += 1
        else:
            boots.append(b)
    boots.sort()
    lo = boots[math.floor(0.025 * (len(boots) - 1))]
    hi = boots[math.ceil(0.975 * (len(boots) - 1))]
    h_lo, h_hi = human["total"]["wilson95"]
    verdict = "in" if h_lo <= point <= h_hi else ("low" if point < h_lo else "high")
    return {"rate": round(point, 4), "ci95": [round(lo, 4), round(hi, 4)], "boot_skipped": skipped,
            "group_rates": {g: round(r, 4) for g, r in rates.items()}, "verdict": VERDICT[verdict]}


def reference(eps, human):
    """묶음별(상태, 나이) 참고. 사람이 5명 이상인 묶음만 (계획 3장). 사람 숫자는 human JSON 값을 그대로 옮긴다"""
    out = {}
    for part, field, hgroups in (("상태", "group", human["status_groups"]), ("나이", "age", human["age_groups"])):
        merge = part == "상태" and "졸업" in hgroups
        for g, hc in hgroups.items():
            if hc["n"] is None:
                continue
            rows = [e for e in eps.values() if ("졸업" if merge and e[field] != "재학" else e[field]) == g]
            valid = [e for e in rows if e["choice"] is not None]
            out[f"{part} {g}"] = {"ai_rate": round(sum(e["choice"] == "없다" for e in valid) / len(valid), 4) if valid else None,
                                 "ai_valid": len(valid), "ai_personas": len({e["pid"] for e in rows}),
                                 "human_n": hc["n"], "human_rate": hc["rate"]}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--human", required=True)
    ap.add_argument("--raw", nargs="+", required=True, help="실행기 *.used6m.jsonl (조건 1·2가 섞여 있어도 된다)")
    ap.add_argument("--out", default="result_used6m.json")
    a = ap.parse_args()
    if not a.out.lower().endswith(".json"):
        sys.exit("--out은 .json 파일이어야 한다")
    if os.path.abspath(a.out) in {os.path.abspath(p) for p in [a.human, *a.raw]}:
        sys.exit("--out이 입력 파일과 같다. 다른 이름을 준다")
    with open(a.human, encoding="utf-8") as f:
        human = json.load(f)
    if os.path.exists(a.out):
        os.remove(a.out)  # 멈췄을 때 이전 결과가 남지 않게
    by_cond, meta = load(a.raw)
    if not by_cond[2]:
        sys.exit("조건 2(본 점검) 줄이 없다")

    result = {"plan": "docs/measurement/무관심재현점검_계획.md", "boot": BOOT, "seed": SEED, "meta": meta,
              "human": {"total": human["total"], "weighting": human["weighting"], "weights": human["weights"]}}
    for cond in (2, 1):
        eps = by_cond[cond]
        if not eps:
            continue
        cells, problems, warnings = cells_check(eps)
        r = {"role": ROLE[cond], "episodes": len(eps), "invalid": sum(e["choice"] is None for e in eps.values()),
             "cells": cells, "warnings": warnings}
        try:
            if problems:
                raise CantJudge("; ".join(problems))
            r.update(judge(eps, human, random.Random(SEED + cond)), by_group=reference(eps, human))
        except CantJudge as e:
            if cond == 2:
                sys.exit(f"조건 2(본 점검)를 판정할 수 없다: {e}")
            r["error"] = f"계산 못 함: {e}"
        result[f"condition_{cond}"] = r

    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)

    h = human["total"]
    print(f"[사람] 2-6 없다 {h['rate']:.1%}, 95% 구간 {h['wilson95'][0]:.1%}~{h['wilson95'][1]:.1%} | 가중: {human['weighting']}")
    print(f"[AI] 모델 {meta['model']} | 프로토콜 {meta['protocol_version']} | 배치 {len(meta['batch_id'])}개")
    for cond in (2, 1):
        r = result.get(f"condition_{cond}")
        if not r:
            print(f"[조건 {cond}, {ROLE[cond]}] 줄 없음")
            continue
        cells = ", ".join(f"{c} {v['personas']}명/유효 {v['valid']}" for c, v in r["cells"].items())
        print(f"[조건 {cond}, {r['role']}] 에피소드 {r['episodes']}, 무효 {r['invalid']} | {cells}")
        for w in r["warnings"]:
            print(f"  경고: {w}")
        if "error" in r:
            print(f"  {r['error']}")
            continue
        print(f"  가중 비율 {r['rate']:.1%}, 95% 구간 {r['ci95'][0]:.1%}~{r['ci95'][1]:.1%} -> {r['verdict']}"
              + (" (참고)" if cond == 1 else ""))
        print("  가중에 쓴 묶음: " + ", ".join(f"{g} {v:.1%}" for g, v in r["group_rates"].items()))
        for g, v in r["by_group"].items():
            ai = "없음" if v["ai_rate"] is None else f"{v['ai_rate']:.1%} (유효 {v['ai_valid']}, 페르소나 {v['ai_personas']}명)"
            hu = "숨김" if v["human_rate"] is None else f"{v['human_rate']:.1%}"
            print(f"  참고 {g}: AI {ai} / 사람 {v['human_n']}명 {hu}")
    print(f"  저장: {a.out}")


if __name__ == "__main__":
    main()
