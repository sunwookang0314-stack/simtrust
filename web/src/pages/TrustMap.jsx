// 결과 지도: 기능 4개 × AI 셋(gpt-5-mini 조건 0·1·2). 12/7 표 → 막대그래프. 판정 과정(#/demo) 마지막 버튼으로만 온다. 줄을 누르면 판정 과정 3장 거름망에서 그 칸을 본다.
// 12/5 가짜 견본(AI 넷, data/sample) → 실제 결과(public/data/main/, results.js). 판정은 계산기 verdict 그대로 (동결 규칙 v1과 같음).
// 두 표를 위아래로: 안 쓸 이유(본 판정, 사전등록 11/24) 먼저, 쓸 이유(참고 칸, AI 쓰는 이유 kappa 0.6 미만)는 아래.
// 판정이 안 난 칸은 왜 안 났는지(대학생 수, AI 답 수)를 칸 안에 같이 적는다. 결과 v1 4·5장
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHead } from "../components/ui.jsx";
import { FEATURES, POOLED, cellOf } from "../lib/data.js";
import { HUMAN_NONUSE, NOUSE_TOTAL, SCALE, loadMain } from "../lib/results.js";
import DotGrid from "../components/DotGrid.jsx";
import ZoneScatter from "../components/ZoneScatter.jsx";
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
  // 12/7 제목은 'AI가 별로였다'가 아니라 '판정기가 찾아냈다'로. 옛 제목(본 판정까지 간 AI)은 부제로 내림
  const title = !models ? "불러오는 중" : "AI 답, 사람 답과 견줘 보니 이랬어요";
  const pageSub = mainWho.length === 1 ? `본 판정까지 간 AI는 ${mainWho[0].name}뿐이에요.`
    : `본 판정 ${cells("nouse").length}칸 중 판정이 난 칸은 ${mainJudged}칸이에요.`;
  const aiMax = Math.max(...(models ?? []).map(m => (NOUSE_TOTAL[m.id] / SCALE.allFeatures) * 100), 0);

  // 12/7 점 그림(안 쓸 것 같다 비율)과 산점도(쓸 이유 맞음·찾음). 꺾은선은 조건 셋이 이어진 변화처럼 보여서 바꿈
  const dots = models && [
    { id: "human", name: "대학생", human: true, pct: HUMAN_NONUSE.pct, count: HUMAN_NONUSE.count, total: HUMAN_NONUSE.total },
    ...models.map(m => ({ id: m.id, name: m.name, pct: (NOUSE_TOTAL[m.id] / SCALE.allFeatures) * 100, count: NOUSE_TOTAL[m.id], total: SCALE.allFeatures })),
  ];
  const COLORS = ["#3182F6", "#f47230", "#00b894"];
  const SHORT = { c0: "그냥", c1: "나이·직업", c2: "가상 대학생" };
  const useFeats = FEATURES.filter(f => (models ?? []).some(m => judged(cellOf(m, POOLED, f.id, "use"))));
  const feats = models && useFeats.map((f, k) => ({
    id: f.id, name: f.name, color: COLORS[k],
    pts: models.map(m => ({ m, c: cellOf(m, POOLED, f.id, "use") })).filter(({ c }) => judged(c))
      .map(({ m, c }) => ({ id: m.id, model: m.name, short: SHORT[m.id], x: c.recall * 100, y: c.precision * 100, verdict: c.verdict })),
  }));
  const noFeats = FEATURES.filter(f => !useFeats.includes(f)).map(f => f.name).join(", ");

  return (
    <div className="page tmap">
      <PageHead title={title} sub={pageSub} />
      {err && <p className="err">{err}</p>}
      {models && (
        <>
          <section className="tsec">
            <header><h2>대학생 {Math.round(HUMAN_NONUSE.pct)}%가 안 쓴다는데, AI는 {Math.round(aiMax)}%만 그렇게 말했어요</h2><span>안 쓸 이유 · 본 판정</span></header>
            <div className="lc-card">
              <DotGrid groups={dots} label={`'안 쓸 것 같다' 비율: ${dots.map(g => `${g.name} ${g.pct.toFixed(1)}%`).join(", ")}`} />
            </div>
            <p className="mnote">그래서 안 쓸 이유는 대부분 견줄 수 없었어요.</p>
          </section>

          <section className="tsec">
            <header><h2>페르소나를 줘도 믿을 칸은 늘지 않았어요</h2><span>쓸 이유 · 참고</span></header>
            <div className="lc-card">
              <ZoneScatter feats={feats} onPoint={(f, p) => open(f.id, "use", p.id)}
                           label={`쓸 이유 맞음·찾음: ${feats.map(f => `${f.name} ${f.pts.map(p => `${p.short} 맞음 ${Math.round(p.y)}% 찾음 ${Math.round(p.x)}%`).join(", ")}`).join("; ")}`} />
            </div>
            <p className="mnote">점을 누르면 그 칸의 거름망을 봐요. {noFeats && `${noFeats}은 판정이 안 나서 뺐어요. `}판정자 일치도가 낮아(kappa 0.545) 참고로만 봐요.</p>
          </section>

          <p className="mnote mclose">판정 없이 AI 답만 봤다면 몰랐을 거예요. 그래서 AI 답을 쓰기 전에 진짜 사용자 답과 견줘 봐야 해요.</p>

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
