// 3사 모델 비교 (김민우 #/extend에서 옮김, 12/6). 같은 4칸 패널 40명 · 조건 2에 모델만 바꿔 돌린 탐색 비교 (사전등록 밖)
// 숫자 출처: experiments/claude_exploration/README.md (PR #72). Gemini는 강선우 탐색(feat/gemini-used6m, 아직 레포에 안 합침)
const MODEL_BENCH = [
  { id: "gpt", name: "gpt-5-mini", sub: "본실험 기준 모델", used6m: 5.1, used6mTag: "쏠림", used6mOk: false, webNo: 0.6, webCount: "1/160", webNote: "거의 전부 ‘쓸 것 같다’" },
  { id: "gemini", name: "Gemini 3.1 Flash-Lite", sub: "탐색 비교 (강선우)", used6m: 47.0, used6mTag: "재현됨", used6mOk: true, webNo: 1.9, webCount: "3/160", webNote: "화면에서 긍정 편향" },
  { id: "claude", name: "Claude Haiku 4.5", sub: "탐색 비교 (김민우)", used6m: 49.1, used6mTag: "재현됨", used6mOk: true, webNo: 17.5, webCount: "28/160", webNote: "유일하게 두 자릿수 ‘안 씀’" },
];
const HUMAN_USED6M = 43.9;

export default function ModelBench() {
  return (
    <section className="ext-bench tsec" aria-label="3사 모델 비교">
      <header><h2>같은 파이프라인으로 모델 3개를 견줘 봤어요</h2><span>탐색 비교</span></header>
      <p className="ext-bintro">같은 가상 대학생 40명에게 모델만 바꿔 물었어요. 사람 기준이 있으면 새 모델도 같은 자로 잴 수 있어요.</p>
        <div className="ext-bench-grid">
          <div className="ext-bpanel">
            <div className="ext-bp-head">
              <h3>1. 화면 없이 물었을 때</h3>
              <span>최근 6개월 미사용 (used6m) · 실제 대학생 <b>{HUMAN_USED6M.toFixed(1)}%</b></span>
            </div>
            <div className="ext-bbars">
              <div className="ext-brow human">
                <div className="ext-blab"><b>실제 대학생</b><small>동의 57명 기준 (95% 구간 31.8~56.7%)</small></div>
                <div className="ext-btrack"><i style={{ width: `${HUMAN_USED6M}%` }} /></div>
                <div className="ext-bval"><b>{HUMAN_USED6M.toFixed(1)}%</b><span>기준</span></div>
              </div>
              {MODEL_BENCH.map(m => (
                <div className={`ext-brow${m.used6mOk ? " ok" : " low"}`} key={m.id}>
                  <div className="ext-blab"><b>{m.name}</b><small>{m.sub}</small></div>
                  <div className="ext-btrack">
                    <i style={{ width: `${m.used6m}%` }} />
                    <em style={{ left: `${HUMAN_USED6M}%` }} title="실제 대학생 기준 43.9%" />
                  </div>
                  <div className="ext-bval"><b>{m.used6m.toFixed(1)}%</b><span>{m.used6mTag}</span></div>
                </div>
              ))}
              <div className="ext-axis" aria-hidden="true"><span /><div className="ext-axis-ticks"><i>0%</i><i>50%</i><i>100%</i></div><span /></div>
            </div>
          </div>

          <div className="ext-bpanel">
            <div className="ext-bp-head">
              <h3>2. 실제 웹 화면을 보여 주고 물었을 때</h3>
              <span>링커리어 웹 1세트 (40명 × 4기능 = 160답) · ‘안 쓸 것 같다’ 비율</span>
            </div>
            <div className="ext-bbars">
              {MODEL_BENCH.map(m => (
                <div className={`ext-brow${m.webNo >= 10 ? " ok" : " low"}`} key={m.id}>
                  <div className="ext-blab"><b>{m.name}</b><small>{m.webNote}</small></div>
                  <div className="ext-btrack">
                    <i style={{ width: `${m.webNo}%` }} />
                  </div>
                  <div className="ext-bval"><b>{m.webNo.toFixed(1)}%</b><span>{m.webCount}</span></div>
                </div>
              ))}
              <div className="ext-axis" aria-hidden="true"><span /><div className="ext-axis-ticks"><i>0%</i><i>50%</i><i>100%</i></div><span /></div>
            </div>
            <p className="ext-bfoot">참고: 실제 대학생의 기능 비사용 응답은 41.4%(48/116) · Claude는 엄격 파싱 기준(17.5%+)</p>
          </div>
        </div>

        <ul className="ext-takeaways">
          <li><b>패널보다 모델 차이가 컸어요</b>같은 40명인데 5.1% · 47.0% · 49.1%로 갈렸어요.</li>
          <li><b>질문 하나 통과해도 화면에선 달라요</b>Gemini는 화면을 보여 주니 1.9%로 쏠렸어요.</li>
        </ul>
    </section>
  );
}
