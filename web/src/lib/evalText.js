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

export function evalText(beat, model, feature, kind) {
  const cell = cellOf(model, POOLED, feature, kind);
  const rows = reasonsOf(model, POOLED, feature, kind);
  const ai = rows.filter(r => r.type === "ai_reason");
  const both = ai.filter(r => r.passed === "Y").length;
  const missed = rows.filter(r => r.type === "missed").length;
  const holes = rows.filter(r => r.human_count > 0).length;
  const n = cell?.ai_episodes ?? 0, total = SCALE.perFeature, say = KIND_SAY[kind];
  const humans = cell?.n_humans ?? 0;
  const who = model.condition === "0" ? "AI에게 같은 질문을 40번" : `${model.name} 40명에게`;
  const lit = kind === "use"
    // 쓸 이유 칸의 AI 답 수 = 쓸 이유가 나온 답 수 (결과 v1: 쓸지 안 쓸지 못 읽은 답이 조건 2에 2개 있어 '쓸 것 같다' 수와 1~2개 다를 수 있다)
    ? { h: n >= total ? `${total}개 모두 쓸 이유를 말했어요` : `${total}개 중 ${n}개가 쓸 이유를 말했어요`, p: "거의 다 ‘쓸 것 같다’는 쪽이었어요" }
    : n > 0
      ? { h: `그중 ‘안 쓸 것 같다’는 답은 ${n}개뿐이에요`, p: "AI 가상 사용자는 거의 다 ‘쓸 것 같다’고 했어요" }
      : { h: "‘안 쓸 것 같다’는 답이 하나도 없었어요", p: "그래서 진짜 대학생과 견줘 볼 AI의 ‘안 쓰는 이유’가 없어요" };
  const sieve = ai.length
    ? { h: `답 ${n}개에서 나온 이유는 ${ai.length}가지예요`, p: `말은 달라도 뜻이 같으면 한 이유로 묶어요. 이걸 진짜 대학생 ${humans}명이 말한 ${say.reason}(아래 구멍)에 걸러 봐요` }
    : { h: "진짜 대학생 답과 견줘 봐요", p: `아래 구멍 = 진짜 대학생 ${humans}명이 말한 ${say.reason}` };
  const end = !ai.length
    ? { h: `대학생이 말한 이유 ${missed}개를 AI는 하나도 말하지 않았어요`, p: missed ? "AI가 ‘안 쓸 것 같다’고 하지 않으니 안 쓰는 이유도 나오지 않아요" : "비교할 이유가 양쪽 다 없어요" }
    : !holes
      ? { h: "AI 이유와 견줄 대학생 이유가 없어요", p: `진짜 대학생 ${humans}명의 답에서 ${say.reason}가 나오지 않았어요` }
      : { h: `둘 다 말함 ${both} · AI만 말함 ${ai.length - both} · AI가 놓침 ${missed}`, p: "구멍을 지나간 이유만 사람도 한 말이에요" };
  return [
    { h: `${who} 이 화면을 보여 주고 물어요`, p: `“쓸 것 같다, 안 쓸 것 같다 중 하나로 답해 주세요.” ${say.ask}` },
    { h: `답 ${total}개가 모였어요`, p: model.condition === "0" ? "서비스 2곳 × 앱·웹 화면마다 40번씩 물었어요" : "서비스 2곳 × 앱·웹 화면을 한 명이 4번 봤어요" },
    lit, sieve, end,
  ][beat];
}
