// 결과 지도: 기능 4개 × AI 셋(gpt-5-mini 조건 0·1·2). 점 그림·산점도·칸별 막대 그래프는 공유 컴포넌트 ResultCharts에서 그린다.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ResultCharts from "../components/ResultCharts.jsx";
import { PageHead } from "../components/ui.jsx";
import { FEATURES, POOLED, cellOf } from "../lib/data.js";
import { loadMain } from "../lib/results.js";
import { VERDICT_STYLE } from "../lib/verdict.js";

const judged = c => (VERDICT_STYLE[c?.verdict]?.rank ?? 9) < 3;

export default function TrustMap() {
  const nav = useNavigate();
  const [models, setModels] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { loadMain().then(setModels, e => setErr(e.message)); }, []);
  const open = (f, kind, m) => nav(`/demo?feature=${f}&kind=${kind}&ai=${m}&go=sieve`);

  const cells = kind => (models ?? []).flatMap(m => FEATURES.map(f => cellOf(m, POOLED, f.id, kind)));
  const mainJudged = cells("nouse").filter(judged).length;
  const mainWho = (models ?? []).filter(m => FEATURES.some(f => judged(cellOf(m, POOLED, f.id, "nouse"))));
  const title = !models ? "불러오는 중" : "AI 답, 사람 답과 견줘 보니 이랬어요";
  const pageSub = mainWho.length === 1 ? `본 판정까지 간 AI는 ${mainWho[0].name}뿐이에요.`
    : `본 판정 ${cells("nouse").length}칸 중 판정이 난 칸은 ${mainJudged}칸이에요.`;

  return (
    <div className="page tmap">
      <PageHead title={title} sub={pageSub} />
      {err && <p className="err">{err}</p>}
      {models && (
        <>
          <ResultCharts models={models} onOpenCell={open} />
          <p className="mnote mclose">판정 없이 AI 답만 봤다면 몰랐을 거예요. 그래서 AI 답을 쓰기 전에 진짜 사용자 답과 견줘 봐야 해요.</p>
          <div className="tmap-foot">
            <Link className="btn" to="/">← 직접 해 보기</Link>
            <Link className="btn pri" to="/demo">판정 과정 다시 보기 →</Link>
          </div>
        </>
      )}
    </div>
  );
}
