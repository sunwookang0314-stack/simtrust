// 한눈에 보기(#/quick)의 마지막 '알게 된 것' 장면.
// 처음 보는 사람용: 한 화면에 큰 문장 하나와 그림 하나. 박자(beat) 0 → 1 → 2
//   0  AI 답 640개를 점으로. '안 쓸 것 같다'만 빨간 점 (결과 v1 5장: 조건 2는 640개 중 9개)
//   1  진짜 대학생과 견줌. 같은 질문 "최근 6개월 안에 공고 서비스를 써 본 적이 없다" (결과 v1 6장 탐색 분석 1, 사람 43.9% · AI 조건 2 5.1%)
//   2  결론 대비 2장 카드: 쓰는 이유(참고할 만해요) vs 안 쓰는 이유(사람에게 물어야 해요)
// 박자 수(마지막 2)는 Quick.jsx의 FIND_LAST. 컴포넌트 파일에서 상수를 같이 내보내면 개발 서버 자동 갱신이 깨진다
// nNo·total은 판정 결과(public/data/main/cells.csv)의 안 쓸 이유 칸 AI 답 수를 더해 넘겨받는다
const NEVER = { human: 43.9, ai: 5.1 };

const COLS = 40;
/** 빨간 점 자리: 고르게 흩어 놓는다 (어느 답인지는 뜻이 없다) */
const redSpots = (n, total) => new Set(Array.from({ length: n }, (_, i) => Math.min(total - 1, Math.max(0, Math.floor(((i + 0.5) * total) / n + ((i * 37) % 23) - 11)))));

export default function FindScene({ beat, nNo, total, fromUse = true, onUse, more, qaLink }) {
  if (beat === 0) {
    const red = redSpots(nNo, total);
    return (
      <section className="f-scene f0">
        <p className="f-bridge">
          {fromUse
            ? "방금 본 건 ‘쓰는 이유’였어요 · 반대로 ‘안 쓸 이유’를 물었더니"
            : "기능 4개 전체에서 ‘안 쓸 이유’를 물었더니"}
        </p>
        <h1>AI는 거의 다<br /><em>“쓸 것 같아요”</em>라고 했어요</h1>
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
        <h1>진짜 대학생은 달랐어요</h1>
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
        <p className="f-foot">같은 질문을 사람과 AI에게 똑같이 물었어요 · 탐색 분석</p>
      </section>
    );
  }
  // 마지막 장: '이렇게 쓰세요'(소개 문구 느낌) 대신 방금 본 검증 결과를 쓰는 이유 vs 안 쓰는 이유 2장 대비 결론으로 정리
  return (
    <section className="f-scene f2">
      <h1>AI 가상 사용자,<br /><em>어디까지 믿을까?</em></h1>
      <div className="f-cards-2">
        <div className="f-card-2 use">
          <span>쓰는 이유</span>
          <b>참고할 만해요</b>
          <small>절반 넘게 맞힌 기능도 있어요</small>
        </div>
        <div className="f-card-2 nouse">
          <span>안 쓰는 이유</span>
          <b>사람에게 물어야 해요</b>
          <small>AI는 ‘안 쓴다’를 놓치기 쉬워요</small>
        </div>
      </div>
      <p className="f-summary">같은 AI도 기능과 질문에 따라 믿어도 되는 범위가 다릅니다.</p>
      {/* 12/5 결과 화면처럼 자세히 보기(#/demo)를 옆에 둔다 (김승하). 결과 지도·확장하기 링크는 그 아래 (12/6 김민우) */}
      {(onUse || more) && (
        <div className="f-actions">
          {more}
          {onUse && <button className="q-go" onClick={onUse}>다른 기능도 해 보기 →</button>}
        </div>
      )}
      {qaLink && <div className="f-qa-wrap">{qaLink}</div>}
    </section>
  );
}
