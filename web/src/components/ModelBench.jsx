// 3사 모델 비교 (김민우 #/extend에서 옮김, 12/6). 같은 4칸 패널 40명 · 조건 2에 모델만 바꿔 돌린 탐색 비교 (사전등록 밖)
// 숫자 출처: experiments/claude_exploration/README.md (PR #72). Gemini는 강선우 탐색(feat/gemini-used6m, 아직 레포에 안 합침)
import { ClaudeIcon, GeminiIcon, OpenAiIcon, UserIcon } from "./BrandIcons.jsx";

const ICONS = { gpt: OpenAiIcon, gemini: GeminiIcon, claude: ClaudeIcon };

const MODEL_BENCH = [
  { id: "gpt", name: "gpt-5-mini", sub: "본실험 기준 모델", used6m: 5.1, used6mTag: "쏠림", used6mOk: false, webNo: 0.6, webCount: "1/160", webNote: "거의 전부 ‘쓸 것 같다’" },
  { id: "gemini", name: "Gemini 3.1 Flash-Lite", sub: "탐색 비교 (강선우)", used6m: 47.0, used6mTag: "재현됨", used6mOk: true, webNo: 1.9, webCount: "3/160", webNote: "화면에서 긍정 편향" },
  { id: "claude", name: "Claude Haiku 4.5", sub: "탐색 비교 (김민우)", used6m: 49.1, used6mTag: "재현됨", used6mOk: true, webNo: 17.5, webCount: "28/160", webNote: "유일하게 두 자릿수 ‘안 씀’" },
];
const HUMAN_USED6M = 43.9;

export default function ModelBench({ embedded = false }) {
  const Tag = embedded ? "div" : "section";
  return (
    <Tag className={embedded ? "ext-bench demo-bench" : "ext-bench tsec"} aria-label="3사 모델 비교">
      {/* 12/7 글 줄이기: 소개 문단·작은 설명·각주·정리 카드 뺌 */}
      {!embedded && <header><h2>같은 40명, 모델만 바꾸니 답이 갈렸어요</h2><span>탐색 비교</span></header>}
        <div className="ext-bench-grid">
          <div className="ext-bpanel">
            <div className="ext-bp-head">
              <h3>화면 없이 · 최근 6개월 안 써 봄</h3>
            </div>
            <div className="ext-bbars">
              <div className="ext-brow human">
                <div className="ext-blab ext-blab-brand"><UserIcon size={16} color="#B45309" /><b>실제 대학생</b></div>
                <div className="ext-btrack"><i style={{ width: `${HUMAN_USED6M}%` }} /></div>
                <div className="ext-bval"><b>{HUMAN_USED6M.toFixed(1)}%</b><span>기준</span></div>
              </div>
              {MODEL_BENCH.map(m => {
                const Icon = ICONS[m.id];
                return (
                  <div className={`ext-brow${m.used6mOk ? " ok" : " low"}`} key={m.id}>
                    <div className="ext-blab ext-blab-brand">{Icon && <Icon size={16} />}<b>{m.name}</b></div>
                    <div className="ext-btrack">
                      <i style={{ width: `${m.used6m}%` }} />
                      <em style={{ left: `${HUMAN_USED6M}%` }} title="실제 대학생 기준 43.9%" />
                    </div>
                    <div className="ext-bval"><b>{m.used6m.toFixed(1)}%</b><span>{m.used6mTag}</span></div>
                  </div>
                );
              })}
              <div className="ext-axis" aria-hidden="true"><span /><div className="ext-axis-ticks"><i>0%</i><i>50%</i><i>100%</i></div><span /></div>
            </div>
          </div>

          <div className="ext-bpanel">
            <div className="ext-bp-head">
              <h3>화면 보고 · ‘안 쓸 것 같다’</h3>
            </div>
            <div className="ext-bbars">
              {MODEL_BENCH.map(m => {
                const Icon = ICONS[m.id];
                return (
                  <div className={`ext-brow${m.webNo >= 10 ? " ok" : " low"}`} key={m.id}>
                    <div className="ext-blab ext-blab-brand">{Icon && <Icon size={16} />}<b>{m.name}</b></div>
                    <div className="ext-btrack">
                      <i style={{ width: `${m.webNo}%` }} />
                    </div>
                    <div className="ext-bval"><b>{m.webNo.toFixed(1)}%</b></div>
                  </div>
                );
              })}
              <div className="ext-axis" aria-hidden="true"><span /><div className="ext-axis-ticks"><i>0%</i><i>50%</i><i>100%</i></div><span /></div>
            </div>
          </div>
        </div>

    </Tag>
  );
}
