// 결과 지도: 기능 4개 × AI 셋(gpt-5-mini 조건 0·1·2). 12/7 표 → 막대그래프. 판정 과정(#/demo) 마지막 버튼으로만 온다. 줄을 누르면 판정 과정 3장 거름망에서 그 칸을 본다.
// 12/5 가짜 견본(AI 넷, data/sample) → 실제 결과(public/data/main/, results.js). 판정은 계산기 verdict 그대로 (동결 규칙 v1과 같음).
// 두 표를 위아래로: 안 쓸 이유(본 판정, 사전등록 11/24) 먼저, 쓸 이유(참고 칸, AI 쓰는 이유 kappa 0.6 미만)는 아래.
// 판정이 안 난 칸은 왜 안 났는지(대학생 수, AI 답 수)를 칸 안에 같이 적는다. 결과 v1 4·5장
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHead } from "../components/ui.jsx";
import { FEATURES, POOLED, cellOf } from "../lib/data.js";
import { HUMAN_NONUSE, NOUSE_TOTAL, SCALE, loadMain } from "../lib/results.js";
import LineChart from "../components/LineChart.jsx";
import { VERDICT_STYLE, pct, verdictKey } from "../lib/verdict.js";

const judged = c => (VERDICT_STYLE[c?.verdict]?.rank ?? 9) < 3;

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

// 12/7 표(칸 격자) → 기능마다 카드 하나, AI마다 맞음·찾음 막대 두 개 (작은 그래프 여러 개). 색은 판정 색 그대로(진할수록 믿을 만함)
function Bars({ models, kind, open }) {
  return (
    <div className="vbars">
      {FEATURES.map(f => {
        const n = cellOf(models[0], POOLED, f.id, kind)?.n_humans ?? 0;
        return (
          <article className="vb-card" key={f.id}>
            <header><b>{f.name}</b><span>대학생 {n}명</span></header>
            {/* 12/7 AI 셋 다 판정이 안 났으면 줄 셋 대신 한 줄 (글 줄이기) */}
            {!models.some(m => judged(cellOf(m, POOLED, f.id, kind))) ? (() => {
              const c = cellOf(models[0], POOLED, f.id, kind);
              return <p className="vb-none"><i className="v-none" />{c?.verdict ?? "-"} · {whyNot(c, kind)}</p>;
            })() : models.map(m => {
              const c = cellOf(m, POOLED, f.id, kind);
              const vk = verdictKey(c?.verdict);
              const ok = judged(c);
              const say = ok ? `맞음 ${pct(c.precision)}% · 찾음 ${pct(c.recall)}%` : whyNot(c, kind);
              return (
                <button key={m.id} type="button" className={`vb-row${ok ? "" : " off"}`} onClick={() => open(f.id, kind, m.id)}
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

export default function TrustMap() {
  const nav = useNavigate();
  const [models, setModels] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { loadMain().then(setModels, e => setErr(e.message)); }, []);
  const open = (f, kind, m) => nav(`/demo?feature=${f}&kind=${kind}&ai=${m}&go=sieve`);

  const cells = kind => (models ?? []).flatMap(m => FEATURES.map(f => cellOf(m, POOLED, f.id, kind)));
  const mainJudged = cells("nouse").filter(judged).length;
  // 12/6 본 판정(안 쓸 이유)을 먼저 말한다: 판정까지 간 AI, 안 쓸 답이 많은 순서, 판정 난 칸
  const mainWho = (models ?? []).filter(m => FEATURES.some(f => judged(cellOf(m, POOLED, f.id, "nouse"))));
  const title = !models ? "불러오는 중"
    : mainWho.length === 1 ? `본 판정까지 간 AI는 ${mainWho[0].name}뿐이에요`
    : `본 판정 ${cells("nouse").length}칸 중 판정이 난 칸은 ${mainJudged}칸이에요`;
  const others = (models ?? []).filter(m => !mainWho.includes(m)).map(m => m.name).join("와 ");

  // 12/7 꺾은선: x축 = 조건 0·1·2 (AI에게 준 정보 순서)
  const xs = (models ?? []).map(m => m.name.replace(" AI", "").replace("만 준", "만"));
  const noseriesOf = models && [
    { id: "human", name: "대학생", color: "var(--g800)", dash: true, values: models.map(() => HUMAN_NONUSE.pct) },
    { id: "ai", name: "AI", color: "var(--b500)", values: models.map(m => (NOUSE_TOTAL[m.id] / SCALE.allFeatures) * 100) },
  ];
  const COLORS = ["#3182F6", "#f47230", "#00b894"];
  const useFeats = FEATURES.filter(f => (models ?? []).some(m => judged(cellOf(m, POOLED, f.id, "use"))));
  const seriesOf = key => useFeats.map((f, k) => ({
    id: f.id, name: f.name, color: COLORS[k],
    values: models.map(m => { const c = cellOf(m, POOLED, f.id, "use"); return judged(c) ? c[key] * 100 : null; }),
  }));
  const BANDS = [{ from: 70, to: 100, label: "믿고 써도 됨", cls: "trust" }, { from: 50, to: 70, label: "참고용", cls: "ref" }];
  const useTip = (s, i) => { const c = cellOf(models[i], POOLED, s.id, "use"); return <><b>{s.name}</b> {models[i].name}<br />맞음 {pct(c.precision)}% · 찾음 {pct(c.recall)}% · {c.verdict}</>; };
  const noFeats = FEATURES.filter(f => !useFeats.includes(f)).map(f => f.name).join(", ");

  return (
    <div className="page tmap">
      <PageHead title={title}
                sub={mainWho.length === 1
                  ? `${others}는 '안 쓸 것 같다'는 답이 거의 없었어요.`
                  : "AI 셋이 거의 다 쓰겠다고 해서 견줄 답이 거의 없었어요."} />
      {err && <p className="err">{err}</p>}
      {models && (
        <>
          <section className="tsec">
            <header><h2>AI는 ‘안 쓸 것 같다’고 거의 안 해요</h2><span>안 쓸 이유 · 본 판정</span></header>
            <div className="lc-card">
              <LineChart xs={xs} series={noseriesOf} yMax={50} ticks={[0, 25, 50]} gap={["human", "ai"]} w={1100} h={300}
                         label={`'안 쓸 것 같다' 비율: 대학생 ${HUMAN_NONUSE.pct}%, AI ${xs.map((n, i) => `${n} ${noseriesOf[1].values[i].toFixed(1)}%`).join(", ")}`}
                         tip={(s, i, v) => <><b>{s.name}</b>{s.dash ? ` ${HUMAN_NONUSE.count}/${HUMAN_NONUSE.total}` : ` ${xs[i]} · ${NOUSE_TOTAL[models[i].id]}/${SCALE.allFeatures}`} · {v.toFixed(1)}%</>} />
            </div>
            <p className="mnote">그래서 안 쓸 이유는 대부분 견줄 수 없었어요.</p>
          </section>

          <section className="tsec">
            <header><h2>정보를 더 줘도 나아지지 않았어요</h2><span>쓸 이유 · 참고</span></header>
            <div className="lc-pair">
              {[["precision", "맞음", "AI 이유 중 대학생도 말함"], ["recall", "찾음", "대학생 이유 중 AI도 말함"]].map(([key, t, d]) => (
                <div className="lc-card" key={key}>
                  <h3>{t}<span>{d}</span></h3>
                  <LineChart xs={xs} series={seriesOf(key)} bands={BANDS} ticks={[0, 50, 70, 100]} tip={useTip}
                             label={`쓸 이유 ${t}: ${seriesOf(key).map(s => `${s.name} ${s.values.map(v => (v == null ? "-" : Math.round(v) + "%")).join("→")}`).join(", ")}`}
                             onPoint={(s, i) => open(s.id, "use", models[i].id)} />
                </div>
              ))}
            </div>
            <p className="mnote">점을 누르면 그 칸의 거름망을 봐요. {noFeats && `${noFeats}은 판정이 안 나서 뺐어요. `}판정자 일치도가 낮아(kappa 0.545) 참고로만 봐요.</p>
          </section>

          <p className="mnote mclose">그래서 AI 답을 쓰기 전에 진짜 사용자 답과 견줘 봐야 해요.</p>

          <details className="tsec vdetails">
            <summary>칸별 숫자 보기</summary>
            <Legend />
            <h3>안 쓸 이유</h3>
            <Bars models={models} kind="nouse" open={open} />
            <h3>쓸 이유</h3>
            <Bars models={models} kind="use" open={open} />
          </details>
        </>
      )}
    </div>
  );
}
