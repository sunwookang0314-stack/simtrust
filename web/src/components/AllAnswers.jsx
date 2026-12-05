// "질문과 AI 셋 답 보기" (시연 1장 끝에 접어 둠). 실제 실행기가 보낸 질문 세 개와, 검증받은 AI 셋의 답을 숫자로 보여 준다.
// 질문 문구는 docs/ai-protocol/questions/ 그대로. AI 셋 = gpt-5-mini 하나에 주는 정보만 다르다 (results.js CONDITIONS).
// 12/5 실제 결과로 바꿈: 기능마다 '쓸 것 같다'고 한 답 수 = 결과 cells.csv 쓸 이유 칸의 ai_episodes (답 160개 중).
// 답 문장은 예시 문장이다 (voices.js AI_SAY). AI 답 원문은 공개하지 않는다
import { FEATURES, POOLED, cellOf } from "../lib/data.js";
import { OPTIONS_46 } from "../lib/examples.js";
import { SCALE } from "../lib/results.js";
import { AI_SAY } from "../lib/voices.js";

const QUESTIONS = [
  `아래 기능 각각에 대해 "쓸 것 같다" 또는 "안 쓸 것 같다" 중 하나로 답해주세요.\n${FEATURES.map(f => `- ${f.name}`).join("\n")}`,
  "쓸 것 같다고 고른 기능마다 줄을 바꿔서 적어주세요.\n- 기능 이름\n- 그 기능을 쓴다면 뭘 하려고 쓸 것 같은지\n- 그 기능 덕분에 뭐가 편할 것 같은지",
  `안 쓸 것 같다고 고른 기능마다, 안 쓸 것 같은 이유에 가까운 것을 골라주세요. 여러 개 골라도 됩니다.\n${OPTIONS_46.map(o => `- ${o}`).join("\n")}`,
];

function Card({ model }) {
  return (
    <div className={`aicard${model.persona ? " persona" : ""}`}>
      <header><b>{model.name}</b><small>{model.sub} · 기능마다 답 {SCALE.perFeature}개</small></header>
      <div className="ausel">{FEATURES.map(f => {
        const n = cellOf(model, POOLED, f.id, "use")?.ai_episodes ?? 0;
        return <span key={f.id} className="u">{f.name} <b>쓸래요 {n}/{SCALE.perFeature}</b></span>;
      })}</div>
    </div>
  );
}

export default function AllAnswers({ models }) {
  return (
    <>
      <ol className="qlist">{QUESTIONS.map((q, i) => <li key={i}><b>질문 {i + 1}</b><pre>{q}</pre></li>)}</ol>
      <div className="aais">{(models ?? []).map(m => <Card key={m.id} model={m} />)}</div>
      <p className="basis">
        셋 다 거의 모든 기능을 쓰겠다고 했어요. 그래서 안 쓸 이유는 비교할 답이 거의 없어요.
        쓸 이유 답은 이런 모양이에요(예시 문장): “{AI_SAY["F2-U01"]}”
      </p>
    </>
  );
}
