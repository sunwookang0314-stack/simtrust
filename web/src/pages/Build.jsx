// 내 분야에 적용하기 (#/build, 12/6). 결과 화면(쓰는 사람용)과 달리, 자기 분야의 사람·AI 데이터를 채울 사람(생성자)용.
// 단계 내용은 lib/guide.js (= docs/새분야_적용가이드.md). 도구 둘은 브라우저 안에서만 돈다(서버·업로드 없음):
//   1단계 기능 적어 보기 → features.txt와 AI 질문 미리 보기, 11단계 결과 파일 넣어 보기 → cells CSV를 결과 지도처럼 그림
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageHead } from "../components/ui.jsx";
import { FEATURES, parseCsv } from "../lib/data.js";
import { GROUPS, GUIDE_URL, REPO, RULES, STEPS, SUBMIT } from "../lib/guide.js";
import { CONDITIONS, SCALE } from "../lib/results.js";
import { verdictKey } from "../lib/verdict.js";

const DEFAULT_FEATURES = "메뉴 검색\n찜한 가게\n";

const toFeatures = text => text.split("\n").map(s => s.trim()).filter(Boolean).map((name, i) => ({ id: `F${i + 1}`, name }));

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

function Cmd({ lines }) {
  const [done, setDone] = useState(false);
  const copy = () => navigator.clipboard?.writeText(lines.join("\n")).then(() => { setDone(true); setTimeout(() => setDone(false), 1200); });
  return (
    <div className="bcmd">
      <pre>{lines.join("\n")}</pre>
      <button type="button" onClick={copy}>{done ? "복사함" : "복사"}</button>
    </div>
  );
}

/** 1단계 도구: 서비스·기능 이름을 적으면 features.txt와 AI 첫 질문을 바로 보여 준다 */
function FeatureTool({ service, setService, text, setText }) {
  const feats = toFeatures(text);
  const file = feats.map(f => `${f.id}|${f.name}`).join("\n");
  const question = `아래 기능 각각에 대해 "쓸 것 같다" 또는 "안 쓸 것 같다" 중 하나로 답해주세요.\n${feats.map(f => f.name).join("\n")}`;
  return (
    <div className="btool">
      <h3>기능 적어 보기</h3>
      <div className="bform">
        <label>서비스 이름<input value={service} onChange={e => setService(e.target.value)} placeholder="예: 배달앱" /></label>
        <label>기능 (한 줄에 하나)<textarea rows={4} value={text} onChange={e => setText(e.target.value)} /></label>
      </div>
      <div className="bout">
        <div>
          <span className="blab">features.txt</span>
          <pre>{file || "기능을 적어 주세요"}</pre>
          <button type="button" className="btn" disabled={!feats.length} onClick={() => download("features.txt", file + "\n")}>파일로 받기</button>
        </div>
        <div>
          <span className="blab">AI가 받는 질문</span>
          <pre>{question}</pre>
        </div>
      </div>
      <p className="bnote">판정 칸 {feats.length * 2}개 · 칸마다 사람 {SCALE.minHumans}명 이상 필요</p>
    </div>
  );
}

/** cells CSV 줄 → { feature × condition × kind } 표. 서비스를 합친 칸(*)이 있으면 그걸 쓴다 */
function tableOf(rows) {
  const need = ["feature_id", "kind", "condition", "verdict"];
  const miss = need.filter(k => !(k in (rows[0] ?? {})));
  if (!rows.length || miss.length) throw new Error(`계산기 cells 파일이 아니에요${miss.length ? ` (없는 칸: ${miss.join(", ")})` : ""}`);
  const use = rows.filter(r => (r.scope ?? "main") === "main" || !r.scope);
  const pooled = use.some(r => r.service === "*") ? use.filter(r => r.service === "*") : use;
  const map = new Map();
  for (const r of pooled) {
    const k = `${r.feature_id}|${r.condition}|${r.kind}`;
    if (!map.has(k)) map.set(k, r);
  }
  const feats = [...new Set(pooled.map(r => r.feature_id))].sort();
  const conds = [...new Set(pooled.map(r => r.condition))].sort();
  return { map, feats, conds, n: pooled.length };
}

/** 11단계 도구: 계산기가 만든 cells 파일을 브라우저에서 읽어 결과 지도처럼 그린다 */
function ResultTool({ names }) {
  const [state, setState] = useState(null); // { table, label, ours }
  const [err, setErr] = useState(null);
  const show = (text, label, ours) => {
    try { setState({ table: tableOf(parseCsv(text)), label, ours }); setErr(null); }
    catch (e) { setErr(e.message); setState(null); }
  };
  const pick = e => {
    const f = e.target.files?.[0];
    if (f) f.text().then(t => show(t, f.name, false));
    e.target.value = "";
  };
  const ours = () => fetch(`${import.meta.env.BASE_URL}data/main/cells.csv`).then(r => r.text()).then(t => show(t, "공고 서비스 (우리 결과)", true), e => setErr(e.message));
  const fname = id => (state?.ours ? FEATURES.find(f => f.id === id)?.name : names[id]) ?? id;
  const cname = c => CONDITIONS.find(x => x.condition === c)?.name ?? `조건 ${c}`;

  return (
    <div className="btool">
      <h3>결과 파일 넣어 보기</h3>
      <div className="bpick">
        <label className="btn pri">cells 파일 고르기<input type="file" accept=".csv,text/csv" onChange={pick} hidden /></label>
        <button type="button" className="btn" onClick={ours}>우리 결과로 해 보기</button>
        <span>브라우저 안에서만 읽어요</span>
      </div>
      {err && <p className="err">{err}</p>}
      {state && (
        <>
          <p className="bnote"><b>{state.label}</b></p>
          {[["nouse", "안 쓸 이유"], ["use", "쓸 이유"]].map(([kind, title]) => (
            <div key={kind} className="bmapwrap">
              <span className="blab">{title}</span>
              <div className="map bmap" style={{ gridTemplateColumns: `160px repeat(${state.table.conds.length}, minmax(0,1fr))` }}>
                <div className="mh" />
                {state.table.conds.map(c => <div className="mh" key={c}>{cname(c)}</div>)}
                {state.table.feats.map(f => [
                  <div className="fc" key={f}>{fname(f)}</div>,
                  ...state.table.conds.map(c => {
                    const cell = state.table.map.get(`${f}|${c}|${kind}`);
                    return <div key={f + c} className={`vc v-${verdictKey(cell?.verdict)}`}><span className="vn">{cell?.verdict || "-"}</span></div>;
                  }),
                ])}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export default function Build() {
  const [params, setParams] = useSearchParams();
  const no = Math.min(Math.max(Number(params.get("step") ?? 1) || 0, 0), STEPS.length - 1);
  const step = STEPS[no];
  const go = n => setParams({ step: String(n) }, { replace: true });
  // 1단계에서 적은 기능 이름을 11단계 결과 표에서 쓴다 (F1, F2 ...)
  const [service, setService] = useState("");
  const [text, setText] = useState(DEFAULT_FEATURES);
  const names = Object.fromEntries(toFeatures(text).map(f => [f.id, f.name]));

  return (
    <div className="page build">
      <PageHead title="내 분야에도 써 볼 수 있어요"
                sub="사람 답은 분야마다 한 번만 모으면 돼요. AI를 믿어도 된다고 나온 분야는 다음부터 AI로 먼저 점검해요." />

      <section className="bfields" aria-label="채워진 분야">
        <Link className="bfield" to="/map">
          <b>공고 서비스</b>
          <span>기능 4개 · 대학생 {SCALE.humans}명</span>
          <em>결과 지도 →</em>
        </Link>
        <button type="button" className="bfield empty" onClick={() => go(1)}>
          <b>{service || "내 분야"}</b>
          <span>비어 있어요</span>
          <em>채워 보기 →</em>
        </button>
      </section>

      <ul className="brules">
        {RULES.map(r => <li key={r.title}><b>{r.title}</b>{r.text}</li>)}
      </ul>

      <section className="bsteps">
        <nav aria-label="단계">
          {GROUPS.map(g => (
            <div key={g.id} className="bgroup">
              <span className="blab">{g.name}</span>
              {STEPS.filter(s => s.group === g.id).map(s => (
                <button key={s.no} type="button" className={s.no === no ? "on" : ""} onClick={() => go(s.no)} aria-current={s.no === no ? "step" : undefined}>
                  <i>{s.no}</i>{s.title}{s.key && <em>중요</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <article className="bdetail" key={no}>
          <h2><i>{step.no}</i>{step.title}</h2>
          <p className="btodo">{step.todo}</p>

          <div className="bfiles">
            {step.files.map(f => <a key={f.href} href={f.href} target="_blank" rel="noreferrer">{f.name} ↗</a>)}
          </div>

          {step.cmd && <Cmd lines={step.cmd} />}

          {step.ours && <p className="bours">우리는 <b>{step.ours}</b></p>}

          {step.tool === "features" && <FeatureTool service={service} setService={setService} text={text} setText={setText} />}
          {step.tool === "results" && (
            <>
              <ResultTool names={names} />
              <div className="bsubmit">
                <p><b>PR로 낼 것</b>{SUBMIT.yes.join(" · ")}</p>
                <p className="no"><b>내면 안 되는 것</b>{SUBMIT.no.join(" · ")}</p>
              </div>
            </>
          )}

          <div className="bnav">
            <button type="button" className="btn" disabled={no === 0} onClick={() => go(no - 1)}>← 이전</button>
            {no < STEPS.length - 1
              ? <button type="button" className="btn pri" onClick={() => go(no + 1)}>다음: {STEPS[no + 1].title} →</button>
              : <a className="btn pri" href={`${REPO}/pulls`} target="_blank" rel="noreferrer">깃허브에서 PR 내기 ↗</a>}
          </div>
        </article>
      </section>

      <p className="mnote">자세한 설명은 <a href={GUIDE_URL} target="_blank" rel="noreferrer"><b>가이드 문서 ↗</b></a></p>
    </div>
  );
}
