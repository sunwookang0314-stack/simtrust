// 서비스 화면(pages/Service.jsx)과 짧은 과정(components/QuickProcess.jsx)이 같이 쓰는 것
// 캡처가 어떤 기능인지 알아보는 건 lib/detect.js
import { POOLED, cellOf, reasonsOf } from "./data.js";

// 기타(C98·U98)는 내용이 제각각이라 계산기가 AI 것과 대학생 것을 서로 맞추지 않는다(늘 'AI만 말함'·'놓침' 쪽).
// 두 줄에 같은 이름이 떠서 모순처럼 보이지 않게 누가 한 말인지 붙인다. missed 줄의 code는 'U98@사람' 꼴
export const baseCode = code => code.split("@")[0];
export const isOther = code => /^[CU]98$/.test(baseCode(code));
export const reasonName = r => (isOther(r.code) ? (r.type === "missed" ? "대학생이 한 그 밖의 말" : "AI가 한 그 밖의 말") : r.name);
/** 예시 문장을 보여 줄 코드: 기능 전용 코드(F1-01 등)만. 공통 코드 예시는 특정 기능 얘기라 다른 기능 밑에 붙으면 엉뚱하다 */
export const showExample = code => /^F\d/.test(baseCode(code));

/** 칸 하나(기능 × 쓸/안 쓸)를 화면에 쓸 모양으로. 칸이 없으면 null.
 *  ai = AI가 말한 이유(많이 말한 순), both = 그중 대학생도 말한 것, aiOnly = AI만 말한 것, missed = AI가 놓친 대학생 이유,
 *  humans = 대학생이 말한 이유(많은 순), verdict = 동결 규칙 판정(lib/data.js loadAll).
 *  개수 세는 법은 발표 시연 ModelCard(pages/Demo.jsx)와 같다 */
export function splitSide(model, feature, kind) {
  const cell = cellOf(model, POOLED, feature, kind);
  if (!cell) return null;
  const rs = reasonsOf(model, POOLED, feature, kind);
  const ai = rs.filter(r => r.type === "ai_reason").sort((a, b) => b.ai_episodes_with_code - a.ai_episodes_with_code);
  return {
    cell, ai,
    both: ai.filter(r => r.human_count > 0),
    aiOnly: ai.filter(r => !(r.human_count > 0)),
    missed: rs.filter(r => r.type === "missed"),
    humans: rs.filter(r => r.human_count > 0).sort((a, b) => b.human_count - a.human_count),
    verdict: cell.verdict,
  };
}
