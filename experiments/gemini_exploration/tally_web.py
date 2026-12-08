# 링커리어 웹 1세트 집계. 김민우 claude_exploration 표와 같은 칸을 센다.
# 판별은 그 실행 폴더의 scripts/extract_reasons.py(= run_simulation.parse_use_answers 규칙)를 그대로 부른다.
# 사용 (리포 루트): python -I -X utf8 experiments/gemini_exploration/tally_web.py . runs/gemini_linkareer_web/raw_responses.jsonl
import json, re, sys
from collections import Counter
from pathlib import Path

root, raw = Path(sys.argv[1]), Path(sys.argv[2])
sys.path.insert(0, str(root / "scripts"))
import extract_reasons as er  # noqa: E402

options = [l.strip() for l in open(root / "docs/ai-protocol/options_4-6.txt", encoding="utf-8") if l.strip() and not l.startswith("#")]
INDIFF = re.sub(r"\s+", "", "딱히 써볼 생각을 안 해봐서")
lines = [json.loads(l) for l in open(raw, encoding="utf-8") if l.strip()]
choice, by_f, by_g = Counter(), Counter(), Counter()
invalid = nouse_text = indiff = 0
models = set()
for ln in lines:
    models.add(ln.get("model"))
    bad = ln.get("status") != "성공" or bool(ln.get("invalid_answers"))
    invalid += bad
    recs, _, _ = er.extract_episode(ln, options, "talk")
    for r in recs:
        c = "unknown" if (bad or not r.get("asked")) else r.get("use_choice", "unknown")
        choice[c] += 1
        if c == "nouse":
            by_f[r["feature_id"]] += 1
            by_g[ln["persona_id"].split("-")[0]] += 1
    ans = {a["question_id"]: a for a in ln.get("answers", []) if a.get("asked")}
    t = er.answer_text(ans.get("Q-AI-NOUSE", {}), "talk")
    if t.strip():
        nouse_text += 1
        indiff += INDIFF in re.sub(r"\s+", "", t)
out = {
    "model": sorted(m for m in models if m), "episodes": len(lines), "invalid_episodes": invalid,
    "use": choice["use"], "nouse": choice["nouse"], "other_or_unknown": choice["unknown"],
    "by_feature_nouse": {f: by_f[f] for f in ("F1", "F2", "F3", "F4")},
    "by_group_nouse": {g: by_g[g] for g in ("S1", "S2", "J", "W")},
    "q_ai_nouse_episodes_with_text": nouse_text, "q_ai_nouse_mentions_indiff_option": indiff,
}
print(json.dumps(out, ensure_ascii=False))
