// 한눈에 보기 평가 과정 장면(EvalScene)의 박자 수와 박자마다 위에 띄울 문구 (12/4).
// 컴포넌트 파일과 나눠 둔다 (한 파일에 컴포넌트와 함수를 같이 내보내면 개발 서버 자동 갱신이 깨진다)
// 질문 문구는 docs/ai-protocol/questions/Q-AI-USE · Q-AI-WHY-USE · Q-AI-NOUSE를 줄인 것
import { POOLED, cellOf, reasonsOf } from "./data.js";
import { SCALE } from "./results.js";

export const EVAL_LAST = 4;

export const KIND_SAY = {
  use: { answer: "쓸 것 같다", count: "쓸 이유를 말한 답", reason: "쓰는 이유", tag: "쓸 이유 · 참고", ask: "쓸 것 같다면 뭘 하려고, 뭐가 편할 것 같은지도 물어요" },
  nouse: { answer: "안 쓸 것 같다", count: "‘안 쓸 것 같다’", reason: "안 쓰는 이유", tag: "안 쓸 이유", ask: "안 쓸 것 같다면 이유도 골라요" },
};

// 12/5 글 줄이기: 박자마다 짧은 제목 하나만 (설명 줄 p는 비움). 마지막 박자 제목은 결과 화면 큰 문장과 같은 말
export function evalText(beat, model, feature, kind) {
  const cell = cellOf(model, POOLED, feature, kind);
  const rows = reasonsOf(model, POOLED, feature, kind);
  const ai = rows.filter(r => r.type === "ai_reason");
  const both = ai.filter(r => r.passed === "Y").length;
  const holes = rows.filter(r => r.human_count > 0).length;
  const n = cell?.ai_episodes ?? 0, total = SCALE.perFeature;
  const ask = model.condition === "0" ? "AI에게 같은 질문을 40번" : `AI ${SCALE.personas}명에게 물어요`;
  const lit = kind === "use"
    // 쓸 이유 칸의 AI 답 수 = 쓸 이유가 나온 답 수 (결과 v1: 쓸지 안 쓸지 못 읽은 답이 조건 2에 2개 있어 '쓸 것 같다' 수와 1~2개 다를 수 있다)
    ? (n >= total ? `${total}개 모두 “쓸 것 같아요”` : `${total}개 중 ${n}개가 “쓸 것 같아요”`)
    : (n > 0 ? `‘안 쓸 것 같다’는 ${n}개뿐` : "‘안 쓸 것 같다’는 0개");
  const sieve = ai.length ? `이유 ${ai.length}가지를 걸러 봐요` : "걸러 볼 AI 이유가 없어요";
  const end = !ai.length ? "걸러 볼 AI 이유가 없어요"
    : !holes ? "견줄 대학생 답이 없어요"
      : both ? `${both}개가 같았어요` : "같은 게 없었어요";
  return { h: [ask, `답 ${total}개`, lit, sieve, end][beat], p: "" };
}
