// 전체 결과 차트 (공유 컴포넌트): 결과 지도(#/map)와 직접 해 보기(#/)의 마지막 전체 결과 장면이 함께 쓴다.
// 1) DotGrid: 안 쓸 것 같다 비율 (대학생 41.4% vs AI 0.2~1.4%)
// 2) ZoneScatter: 쓸 이유 맞음·찾음 구역 산점도 (점 클릭 시 판정 과정 거름망으로 이동)
// 3) 접힌 칸별 숫자 막대 보기 (안 쓸 이유 · 쓸 이유 4기능 × AI 3종)
import DotGrid from "./DotGrid.jsx";
import ZoneScatter from "./ZoneScatter.jsx";
import { FEATURES, POOLED, cellOf } from "../lib/data.js";
import { HUMAN_NONUSE, NOUSE_TOTAL, SCALE } from "../lib/results.js";
import { VERDICT_STYLE, pct, verdictKey } from "../lib/verdict.js";

const judged = c => (VERDICT_STYLE[c?.verdict]?.rank ?? 9) < 3;

const COLORS = ["#3182F6", "#f47230", "#00b894"];
const SHORT = { c0: "그냥", c1: "나이·직업", c2: "가상 대학생" };

/** 판정이 안 난 칸의 까닭 한 줄 */
function whyNot(c, kind) {
  if (!c) return "";
  if (c.verdict === "자료 부족") return `대학생 ${c.n_humans}명뿐`;
  if (c.verdict === "계산 불가") {
    if (!c.ai_episodes) return kind === "nouse" ? "AI가 안 쓴다고 안 함" : "AI 답 없음";
    if (Number(c.human_codes) === 0) return "대학생 이유 없음";
  }
  return "";
}

/** 막대 하나: 0~100% 눈금 위에 판정 색 막대, 50%·70% 기준선 */
function Bar({ label, v, vk }) {
  return (
    <div className="vb-line">
      <em>{label}</em>
      <div className="vb-track">
        <i className={`v-${vk}`} style={{ width: `${Math.max(2, pct(v))}%` }} />
        <s style={{ left: "50%" }} /><s style={{ left: "70%" }} />
      </div>
      <b>{pct(v)}%</b>
    </div>
  );
}

/** 기능마다 카드 하나, AI마다 맞음·찾음 막대 두 개 */
function Bars({ models, kind, open }) {
  return (
    <div className="vbars">
      {FEATURES.map(f => {
        const n = cellOf(models[0], POOLED, f.id, kind)?.n_humans ?? 0;
        return (
          <article className="vb-card" key={f.id}>
            <header><b>{f.name}</b><span>대학생 {n}명</span></header>
            {!models.some(m => judged(cellOf(m, POOLED, f.id, kind))) ? (() => {
              const c = cellOf(models[0], POOLED, f.id, kind);
              return <p className="vb-none"><i className="v-none" />{c?.verdict ?? "-"} · {whyNot(c, kind)}</p>;
            })() : models.map(m => {
              const c = cellOf(m, POOLED, f.id, kind);
              const vk = verdictKey(c?.verdict);
              const ok = judged(c);
              const say = ok ? `맞음 ${pct(c.precision)}% · 찾음 ${pct(c.recall)}%` : whyNot(c, kind);
              return (
                <button key={m.id} type="button" className={`vb-row${ok ? "" : " off"}`} onClick={() => open?.(f.id, kind, m.id)}
                        title={`${f.name} · ${m.name}: ${c?.verdict ?? "결과 없음"} (${say})`}
                        aria-label={`${f.name} ${m.name} ${c?.verdict ?? "결과 없음"}, ${say}. 거름망 보기`}>
                  <span className="vb-name">{m.name}</span>
                  {ok
                    ? <span className="vb-pair"><Bar label="맞음" v={c.precision} vk={vk} /><Bar label="찾음" v={c.recall} vk={vk} /></span>
                    : <span className="vb-why">{say}</span>}
                  <span className="vb-verd"><i className={`v-${vk}`} />{c?.verdict ?? "-"}</span>
                </button>
              );
            })}
          </article>
        );
      })}
    </div>
  );
}

/** 범례: 막대 두 개의 뜻, 기준선, 판정 색 */
function Legend() {
  return (
    <div className="vb-legend">
      <span><b>맞음</b> AI 이유 중 대학생도 말함</span>
      <span><b>찾음</b> 대학생 이유 중 AI도 말함</span>
      <span><s />선 50% · 70%</span>
      {[["trust", "믿고 써도 됨"], ["ref", "참고용"], ["ask", "사람에게 물어볼 것"], ["none", "판정 안 남"]].map(([k, t]) => <span key={k}><i className={`v-${k}`} />{t}</span>)}
    </div>
  );
}

export default function ResultCharts({ models, onOpenCell, compact = false }) {
  if (!models?.length) return null;

  const aiMax = Math.max(...models.map(m => (NOUSE_TOTAL[m.id] / SCALE.allFeatures) * 100), 0);
  const dots = [
    { id: "human", name: "대학생 (기능 비사용·참고)", human: true, pct: HUMAN_NONUSE.pct, count: HUMAN_NONUSE.count, total: HUMAN_NONUSE.total },
    ...models.map(m => ({ id: m.id, name: m.name, pct: (NOUSE_TOTAL[m.id] / SCALE.allFeatures) * 100, count: NOUSE_TOTAL[m.id], total: SCALE.allFeatures })),
  ];

  const useFeats = FEATURES.filter(f => models.some(m => judged(cellOf(m, POOLED, f.id, "use"))));
  const feats = useFeats.map((f, k) => ({
    id: f.id,
    name: f.name,
    color: COLORS[k % COLORS.length],
    pts: models.map(m => ({ m, c: cellOf(m, POOLED, f.id, "use") })).filter(({ c }) => judged(c))
      .map(({ m, c }) => ({ id: m.id, model: m.name, short: SHORT[m.id], x: c.recall * 100, y: c.precision * 100, verdict: c.verdict })),
  }));
  const noFeats = FEATURES.filter(f => !useFeats.includes(f)).map(f => f.name).join(", ");

  return (
    <div className={`tmap rcharts${compact ? " compact" : ""}`}>
      <section className="tsec">
        <header>
          <h2>대학생 {Math.round(HUMAN_NONUSE.pct)}%가 안 쓴다는데, AI는 {Math.round(aiMax)}%만 그렇게 말했어요</h2>
          <span>안 쓸 이유 · 본 판정</span>
        </header>
        <div className="lc-card">
          <DotGrid groups={dots} label={`'안 쓸 것 같다' 비율: ${dots.map(g => `${g.name} ${g.pct.toFixed(1)}%`).join(", ")}`} />
        </div>
        <p className="mnote">
          대학생 비율은 설문 기준 기능 비사용(참고)이며, AI는 화면을 보고 ‘안 쓸 것 같다’고 답한 비율이에요. AI가 거의 모두 쓰겠다고 해 안 쓸 이유는 대부분 견줄 수 없었어요.
        </p>
      </section>

      <section className="tsec">
        <header>
          <h2>페르소나를 줘도 믿을 칸은 늘지 않았어요</h2>
          <span>쓸 이유 · 참고</span>
        </header>
        <div className="lc-card">
          <ZoneScatter feats={feats} onPoint={(f, p) => onOpenCell?.(f.id, "use", p.id)}
                       label={`쓸 이유 맞음·찾음: ${feats.map(f => `${f.name} ${f.pts.map(p => `${p.short} 맞음 ${Math.round(p.y)}% 찾음 ${Math.round(p.x)}%`).join(", ")}`).join("; ")}`} />
        </div>
        <p className="mnote">
          점을 누르면 그 칸의 거름망 과정을 바로 볼 수 있어요. {noFeats && `${noFeats}은 판정이 안 나서 뺐어요. `}
          판정자 일치도가 낮아(kappa 0.545) 참고로만 봐요.
        </p>
      </section>

      <details className="tsec vdetails">
        <summary>
          <span>기능·AI 전체 24칸 숫자 막대 펼쳐 보기</span>
          <em>안 쓸 이유 4기능 · 쓸 이유 4기능</em>
        </summary>
        <Legend />
        <h3>안 쓸 이유 (본 판정)</h3>
        <Bars models={models} kind="nouse" open={onOpenCell} />
        <h3>쓸 이유 (참고)</h3>
        <Bars models={models} kind="use" open={onOpenCell} />
      </details>
    </div>
  );
}
