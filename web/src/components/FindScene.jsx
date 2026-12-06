// 한눈에 보기(#/quick)의 마지막 '알게 된 것' 장면 (12/4). 안 쓸 이유 결과 다음에 → 로 넘어온다.
// 처음 보는 사람용: 한 화면에 큰 문장 하나와 그림 하나. 박자(beat) 0 → 1 → 2 → 3
//   0  AI 답 640개를 점으로. '안 쓸 것 같다'만 빨간 점 (결과 v1 5장: 조건 2는 640개 중 9개)
//   1  진짜 대학생과 견줌. 같은 질문 "최근 6개월 안에 공고 서비스를 써 본 적이 없다" (결과 v1 6장 탐색 분석 1, 사람 43.9% · AI 조건 2 5.1%)
//   2  안 써 봤다고 정해 줘도 이유가 다름. 폼 4-6 보기 '딱히 써볼 생각을 안 해봐서' (12/5 강선우, 결과 v1 8장 탐색 분석 3, 사람 57.1% · AI 조건 2 21.1%)
//   3  그래서 이렇게 쓰세요: 쓰는 이유는 AI에게 먼저 → 안 쓰는 이유는 사람에게 → AI 말이 맞는지는 SimTrust로 확인
// 박자 수(마지막 3)는 Quick.jsx의 FIND_LAST. 컴포넌트 파일에서 상수를 같이 내보내면 개발 서버 자동 갱신이 깨진다
// nNo·total은 판정 결과(public/data/main/cells.csv)의 안 쓸 이유 칸 AI 답 수를 더해 넘겨받는다
// 결과 v1 6장 표. 사전등록 밖 탐색 분석이라 화면에도 그 말을 붙인다
import { NOUSE46 } from "../lib/results.js";

const NEVER = { human: 43.9, ai: 5.1 };

const COLS = 40;
/** 빨간 점 자리: 고르게 흩어 놓는다 (어느 답인지는 뜻이 없다) */
const redSpots = (n, total) => new Set(Array.from({ length: n }, (_, i) => Math.min(total - 1, Math.max(0, Math.floor(((i + 0.5) * total) / n + ((i * 37) % 23) - 11)))));

export default function FindScene({ beat, nNo, total, fromUse = true, onUse, more }) {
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
  // 12/5 탐색 분석 3: 안 써 봤다고 정해 준 뒤 안 써 본 이유를 고르게 함. 사람은 실제로 안 써 본 기능에 답해서 질문 조건이 같지 않다 (foot에 적음)
  if (beat === 2) {
    return (
      <section className="f-scene f1">
        <h1>안 써 봤다고 정해 줘도<br />이유가 달랐어요</h1>
        <p className="f-q">안 써 본 이유 “{NOUSE46.option}”</p>
        <div className="f-bars">
          {[["hu", "진짜 대학생", NOUSE46.human.pct], ["ai", "가상 대학생 AI", NOUSE46.c2.pct]].map(([k, name, v]) => (
            <div key={k} className={`f-bar ${k}`}>
              <span>{name}</span>
              <div className="f-track"><i style={{ width: `${v}%` }} /></div>
              <b>{Math.round(v)}%</b>
            </div>
          ))}
        </div>
        <p className="f-foot">AI가 가장 많이 고른 이유는 “{NOUSE46.c2.top.option}”({Math.round(NOUSE46.c2.top.pct)}%) · AI에게는 기능을 안 써 봤다고 정해 주고 물었어요 · 탐색 분석</p>
      </section>
    );
  }
  // 12/5 마지막 장은 '결과가 이래요'로 끝내지 않고 '그래서 이렇게 쓰세요'(해결책)로 끝낸다
  return (
    <section className="f-scene f2">
      <h1>그래서, 이렇게 쓰세요</h1>
      <div className="f-steps">
        {[
          ["use", "쓰는 이유는", "AI에게 먼저", "절반 넘게 맞힌 기능도 있어요"],
          ["nouse", "안 쓰는 이유는", "사람에게 직접", "AI는 ‘안 쓴다’를 놓치기 쉬워요"],
          ["check", "AI 말이 맞는지는", "SimTrust로 확인", "진짜 사용자 답과 견줘 알려 드려요"],
        ].map(([k, top, big, sub], i) => (
          <div key={k} className={`f-step ${k}`} style={{ animationDelay: `${0.2 + i * 0.35}s` }}>
            <span>{top}</span>
            <b>{big}</b>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      {/* 12/5 결과 화면처럼 자세히 보기(자세한 비교 과정, #/demo)를 옆에 둔다 (12/6 결과 지도 링크 대신 다시, 김승하) */}
      {(onUse || more) && (
        <div className="f-actions">
          {more}
          {onUse && <button className="q-go" onClick={onUse}>다른 기능도 해 보기 →</button>}
        </div>
      )}
    </section>
  );
}
