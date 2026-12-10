// 판정 이름은 판정 계산기 출력 그대로 (scripts/score_reasons.py VERDICTS)
// 색은 진할수록 믿을 만함 (mockup/base.css --v-*와 같은 규칙)
export const VERDICT_STYLE = {
  "믿고 써도 됨": { key: "trust", rank: 0, say: "사람 답과 충분히 겹쳐요" },
  "참고용": { key: "ref", rank: 1, say: "절반 넘게 겹치지만 확신하긴 일러요" },
  "사람에게 물어볼 것": { key: "ask", rank: 2, say: "아직 사람 답을 대신하기 어려워요" },
  "자료 부족": { key: "none", rank: 3, say: "비교할 대학생 답이 너무 적어요" },
  "계산 불가": { key: "none", rank: 4, say: "비교할 AI 이유가 없어요" },
};

export const verdictKey = v => VERDICT_STYLE[v]?.key ?? "none";

export const pct = v => (v == null ? "-" : Math.round(v * 100));

// 판정 규칙 fixed_70 (v2 시뮬레이션으로 고름 11/19, 11/24 동결. configs/rules.v1.json):
// 통과율·재현율이 둘 다 70% 이상 = 믿고 써도 됨, 둘 다 50% 이상 = 참고용, 아니면 사람에게 물어볼 것.
// 막대의 눈금, "왜" 문장, 판정(judgeFixed) 모두 이 문턱을 쓴다
export const RULE = { trust: 0.7, ref: 0.5 };
const METRIC_SAY = { precision: "AI 이유가 맞은 비율", recall: "사람 이유를 찾은 비율" };

// 동결 규칙 v1(configs/rules.v1.json, 11/24 김민우) 판정. lib/data.js loadAll이 모든 칸에 써서 세 화면이 같은 판정을 보게 한다(11/25).
// scripts/score_reasons.py judge()의 method "fixed"와 같은 순서: 사람 5명 미만 → 자료 부족, AI 이유 없음 → 계산 불가,
// 두 비율 모두 70% 이상 → 믿고 써도 됨, 모두 50% 이상 → 참고용, 나머지 → 사람에게 물어볼 것.
// 지금 견본의 verdict 칸은 초안 규칙(main)으로 낸 것이다(main 칸은 전부 "사람에게 물어볼 것", 그만둔 사람 칸은 "자료 부족"도 있음).
// 동결 규칙으로 견본이 다시 나오면 같아지니 그때 이 함수를 뺀다
export const MIN_HUMANS = 5;
export function judgeFixed(cell) {
  if (cell.n_humans < MIN_HUMANS) return "자료 부족";
  const vals = [cell.precision, cell.recall];
  if (!Number(cell.ai_codes) || vals.some(v => v == null)) return "계산 불가";
  if (vals.every(v => v >= RULE.trust)) return "믿고 써도 됨";
  return vals.every(v => v >= RULE.ref) ? "참고용" : "사람에게 물어볼 것";
}

/** 서비스 화면용 쉬운 판정 문구 */
export const SAY_EASY = {
  "믿고 써도 됨": "AI 말을 믿어도 돼요",
  "참고용": "참고만 하고, 대학생에게도 확인하세요",
  "사람에게 물어볼 것": "대학생에게 직접 물어보세요",
  "자료 부족": "비교할 대학생 답이 아직 적어요",
  "계산 불가": "아직 비교할 수 없어요",
};

/** 칸 하나가 왜 그 판정인지 한 문장. 숫자가 문턱과 안 맞으면 일반 문장으로 */
export function verdictWhy(cell) {
  if (!cell) return "";
  const v = cell.verdict, say = VERDICT_STYLE[v]?.say ?? "";
  const below = t => Object.keys(METRIC_SAY).filter(m => cell[m] != null && cell[m] < t);
  if (v === "믿고 써도 됨" && !below(RULE.trust).length) return "두 비율 모두 70% 이상이에요";   // 정확히 70%도 믿음이라 '넘어요'가 아니다
  if (v === "참고용" && below(RULE.trust).length && !below(RULE.ref).length)
    return `${below(RULE.trust).map(m => METRIC_SAY[m]).join("·")}이 70%에 못 미쳐요`;
  if (v === "사람에게 물어볼 것" && below(RULE.ref).length)
    return `${below(RULE.ref).map(m => METRIC_SAY[m]).join("·")}이 절반도 안 돼요`;
  return say;
}
