// 결과 지도: 기능 4개 × AI 셋(gpt-5-mini 조건 0·1·2). 12/7 표 → 막대그래프. 판정 과정(#/demo) 마지막 버튼으로만 온다. 줄을 누르면 판정 과정 3장 거름망에서 그 칸을 본다.
// 12/5 가짜 견본(AI 넷, data/sample) → 실제 결과(public/data/main/, results.js). 판정은 계산기 verdict 그대로 (동결 규칙 v1과 같음).
// 두 표를 위아래로: 안 쓸 이유(본 판정, 사전등록 11/24) 먼저, 쓸 이유(참고 칸, AI 쓰는 이유 kappa 0.6 미만)는 아래.
// 판정이 안 난 칸은 왜 안 났는지(대학생 수, AI 답 수)를 칸 안에 같이 적는다. 결과 v1 4·5장
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHead } from "../components/ui.jsx";
import { FEATURES, POOLED, cellOf } from "../lib/data.js";
import { NOUSE_TOTAL, SCALE, USED6M, loadMain } from "../lib/results.js";
import { VERDICT_STYLE, pct, verdictKey } from "../lib/verdict.js";

const judged = c => (VERDICT_STYLE[c?.verdict]?.rank ?? 9) < 3;
const rank = c => VERDICT_STYLE[c?.verdict]?.rank ?? 9;

/** 판정이 안 난 칸의 까닭 한 줄 */
function whyNot(c, kind) {
  if (!c) return "";
  if (c.verdict === "자료 부족") return `대학생 ${c.n_humans}명뿐${c.ai_episodes ? ` · AI 답 ${c.ai_episodes}개` : ""}`;
  if (c.verdict === "계산 불가") {
    if (!c.ai_episodes) return kind === "nouse" ? "AI가 안 쓸 거라고 한 답이 없음" : "AI 답이 없음";
    if (Number(c.human_codes) === 0) return `대학생 ${c.n_humans}명 답에서 뽑힌 이유가 없음`;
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
            {models.map(m => {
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
      <span><b>맞음</b> AI가 말한 이유 중 대학생도 말한 비율</span>
      <span><b>찾음</b> 대학생이 말한 이유 중 AI도 말한 비율</span>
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
  const countUse = v => cells("use").filter(c => c?.verdict === v).length;
  // 가상 대학생 AI(조건 2)가 그냥 AI(조건 0)보다 나은 칸·못한 칸 (둘 다 판정이 난 쓸 이유 칸만)
  const c0 = models?.find(m => m.condition === "0"), c2 = models?.find(m => m.condition === "2");
  const pairs = c0 && c2 ? FEATURES.map(f => [cellOf(c0, POOLED, f.id, "use"), cellOf(c2, POOLED, f.id, "use")]).filter(([a, b]) => judged(a) && judged(b)) : [];
  const worseF = c0 && c2 ? FEATURES.filter(f => { const a = cellOf(c0, POOLED, f.id, "use"), b = cellOf(c2, POOLED, f.id, "use"); return judged(a) && judged(b) && rank(b) > rank(a); }) : [];
  const betterN = pairs.filter(([a, b]) => rank(b) < rank(a)).length;
  // 12/6 본 판정(안 쓸 이유)을 먼저 말한다: 판정까지 간 AI, 안 쓸 답이 많은 순서, 판정 난 칸
  const mainWho = (models ?? []).filter(m => FEATURES.some(f => judged(cellOf(m, POOLED, f.id, "nouse"))));
  const mainCells = (models ?? []).flatMap(m => FEATURES.filter(f => judged(cellOf(m, POOLED, f.id, "nouse"))).map(f => ({ m, f, c: cellOf(m, POOLED, f.id, "nouse") })));
  const byNouse = [...(models ?? [])].sort((a, b) => NOUSE_TOTAL[b.id] - NOUSE_TOTAL[a.id]);
  const title = !models ? "불러오는 중"
    : mainWho.length === 1 ? `본 판정까지 간 AI는 ${mainWho[0].name}뿐이에요`
    : `본 판정 ${cells("nouse").length}칸 중 판정이 난 칸은 ${mainJudged}칸이에요`;
  const others = (models ?? []).filter(m => !mainWho.includes(m)).map(m => m.name).join("와 ");

  return (
    <div className="page tmap">
      <PageHead title={title}
                sub={mainWho.length === 1
                  ? `${others}는 '안 쓸 것 같다'는 답이 거의 없어서 견줄 수 없었어요. 줄을 누르면 그 칸의 거름망을 봐요.`
                  : "AI 셋이 거의 모든 기능을 쓰겠다고 해서, 안 쓸 이유는 견줄 AI 답이 거의 없었어요. 줄을 누르면 그 칸의 거름망을 봐요."} />
      {err && <p className="err">{err}</p>}
      {models && (
        <>
          <section className="tsec">
            <header><h2>안 쓸 이유</h2><span>본 판정</span></header>
            <Legend />
            <Bars models={models} kind="nouse" open={open} />
            <p className="mnote">
              ‘안 쓸 것 같다’는 답은 {SCALE.allFeatures}개 중 {byNouse.map(m => `${m.name} ${NOUSE_TOTAL[m.id]}개`).join(", ")}로 {byNouse[0].name}가 가장 많았어요.
              그래도 사람보다는 한참 적어요. ‘최근 6개월 동안 공고 서비스를 써 본 적이 없다’는 대학생은 {USED6M.human.pct}%, 가상 대학생 AI는 {USED6M.c2.pct}%였어요.
              {mainCells.length === 1 && ` 판정이 난 ${mainCells[0].f.name} 칸도 AI 답이 ${mainCells[0].c.ai_episodes}개뿐이라 단정하긴 일러요.`}
            </p>
          </section>

          <section className="tsec">
            <header><h2>쓸 이유</h2><span>참고</span></header>
            <Bars models={models} kind="use" open={open} />
            <p className="mnote">
              쓸 이유는 두 사람 판정 일치도(kappa 0.545)가 기준 0.6에 못 미쳐서 참고로만 봐요.
              {betterN === 0 && worseF.length === 1
                ? ` 이 참고 칸에서는 AI 셋이 거의 같았고, ${worseF[0].name} 한 칸만 ${c0.name}가 더 높았어요.`
                : ` 믿고 써도 됨 ${countUse("믿고 써도 됨")}칸 · 참고용 ${countUse("참고용")}칸 · 사람에게 물어볼 것 ${countUse("사람에게 물어볼 것")}칸.`}
            </p>
          </section>

          <p className="mnote mclose">페르소나를 공들여 줘도 결과가 좋아진다는 보장은 없어요. 그래서 AI 답을 쓰기 전에 진짜 사용자 답과 견줘 봐야 해요.</p>
          <p className="mnote"><b>맞음</b> = AI가 말한 이유 중 대학생도 말한 비율 · <b>찾음</b> = 대학생이 말한 이유 중 AI도 말한 비율.
            둘 다 70% 이상이면 믿고 써도 됨, 둘 다 50% 이상이면 참고용이에요. 대학생이 {SCALE.minHumans}명보다 적으면 자료 부족이에요.</p>
        </>
      )}
    </div>
  );
}
