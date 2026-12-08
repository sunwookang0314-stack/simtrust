// 직접 해 보기(#/)의 마지막 '전체 결과·차트' 장면. 박자(beat) 0 → 1 → 2
//   0  AI 답 640개를 점으로. '안 쓸 것 같다'만 빨간 점 (결과 v1 5장: 조건 2는 640개 중 9개)
//   1  진짜 대학생과 견줌. 같은 질문 "최근 6개월 안에 공고 서비스를 써 본 적이 없다" (사람 43.9% · AI 조건 2 5.1%)
//   2  전체 4기능 · AI 3종 결과 지도(ResultCharts) + 다음 행동 버튼 (결론 장표 없이 웹사이트 흐름으로 마무리)
// 박자 수(마지막 2)는 Quick.jsx의 FIND_LAST. 컴포넌트 파일에서 상수를 같이 내보내면 개발 서버 자동 갱신이 깨진다
import ResultCharts from "./ResultCharts.jsx";

const NEVER = { human: 43.9, ai: 5.1 };

const COLS = 40;
/** 빨간 점 자리: 고르게 흩어 놓는다 (어느 답인지는 뜻이 없다) */
const redSpots = (n, total) => new Set(Array.from({ length: n }, (_, i) => Math.min(total - 1, Math.max(0, Math.floor(((i + 0.5) * total) / n + ((i * 37) % 23) - 11)))));

export default function FindScene({ beat, nNo, total, models, onOpenCell, fromUse = true, onUse, more, qaLink }) {
  if (beat === 0) {
    const red = redSpots(nNo, total);
    return (
      <section className="f-scene f0">
        <p className="f-bridge">
          {fromUse
            ? "방금 AI는 거의 모두 “쓸 것 같아요”라고 답했죠."
            : "기능 4개 전체에서 “안 쓸 것 같다”는 답을 모아 봤어요."}
        </p>
        <h1>4개 기능 전체에서도 AI는<br />거의 <em>“안 쓸 것 같다”</em>고 안 했어요</h1>
        <div className="f-dots" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }} aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={red.has(i) ? "no" : ""} style={{ animationDelay: `${Math.floor(i / COLS) * 40}ms` }} />
          ))}
        </div>
        <p className="f-stat"><b>{total}</b>번 중 <em>‘안 쓸 것 같다’</em>는 <strong>{nNo}</strong>번</p>
      </section>
    );
  }
  if (beat === 1) {
    return (
      <section className="f-scene f1">
        <p className="f-bridge">화면 보고 ‘안 쓸 것 같다’고 한 것만 그랬을까요? 완전히 같은 질문으로 확인해 봤어요.</p>
        <h1>‘최근 6개월 미사용’ 같은 질문에서도<br />진짜 대학생 <em>44%</em> vs AI <em>5%</em></h1>
        <p className="f-q">“최근 6개월 동안 공고 서비스를 써 본 적이 없다”</p>
        <div className="f-bars">
          {[["hu", "진짜 대학생", NEVER.human], ["ai", "가상 대학생 AI", NEVER.ai]].map(([k, name, v]) => (
            <div key={k} className={`f-bar ${k}`}>
              <span>{name}</span>
              <div className="f-track"><i style={{ width: `${v}%` }} /></div>
              <b>{Math.round(v)}%</b>
            </div>
          ))}
        </div>
        <p className="f-foot">서비스 자체를 안 쓰는 대학생이 10명 중 4명인데, 가상 대학생 AI는 1/8 수준으로 줄여 답했어요 · 탐색 분석</p>
      </section>
    );
  }
  return (
    <section className="f-scene f-map">
      <h1>4개 기능 · AI 3종<br /><em>전체 판정 결과</em> 한눈에</h1>
      <p className="f-map-sub">조건을 바꿔 페르소나를 줘도 ‘안 쓰는 이유’ 편향과 판정 한계는 같았어요.</p>
      <div className="f-map-body">
        {models && <ResultCharts models={models} onOpenCell={onOpenCell} compact />}
      </div>
      {(onUse || more) && (
        <div className="f-actions">
          {more}
          {onUse && <button className="q-go" onClick={onUse}>다른 기능도 확인해 보기 →</button>}
        </div>
      )}
      {qaLink && <div className="f-qa-wrap">{qaLink}</div>}
    </section>
  );
}
