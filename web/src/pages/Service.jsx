// 서비스 화면 (11/25, 강선우 intent: 오픈소스/simtrust-service-intent.md). 실제 서비스 모습을 보여 준다.
// 캡처를 올리면 화면 글자를 읽어 어떤 기능인지 알아보고(lib/detect.js), 짧은 과정(QuickProcess)을 거쳐 결과
// (AI 예상 반응 → 실제 대학생과 비교 → 믿을 정도 → 고칠 점)를 쉬운 말로. 과정을 자세히 보여 주는 건 발표 시연(/demo) 몫이다.
// 단계: upload(예시 캡처 + 올리기 버튼) → process(짧은 과정, 건너뛰기) → result
// 올린 사진은 기능을 알아보는 데만 쓴다. 결과는 같은 종류 기능(링커리어·캠퍼스픽)의 견본 데이터다
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import QuickProcess from "../components/QuickProcess.jsx";
import Shot from "../components/Shot.jsx";
import { More, PageHead } from "../components/ui.jsx";
import { FEATURES, loadAll, parseCsv } from "../lib/data.js";
import { detectFeature, warmup } from "../lib/detect.js";
import { baseCode, reasonName, showExample, splitSide } from "../lib/svc.js";
import { SAY_EASY, verdictKey } from "../lib/verdict.js";

const SIDES = [
  { kind: "use", title: "왜 쓸까요?", who: "쓴다" },
  { kind: "nouse", title: "왜 안 쓸까요?", who: "안 쓴다" },
];
const fnameOf = id => FEATURES.find(f => f.id === id).name;
const quote = ws => ws.map(w => `‘${w}’`).join("·");

/** n개 중 k개를 점으로 */
const Dots = ({ n, k }) => <span className="dots" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i < k ? "on" : ""} />)}</span>;

/** 쓰는 이유 / 안 쓰는 이유 카드 하나: 판정 → AI가 말한 이유를 대학생 답과 맞춰 본 칩 세 줄 → 믿을 정도 → [자세히] 실제 대학생 답.
 *  AI 이유는 전부 보여 준다(상위 몇 개만 보이면 다 맞은 것처럼 보여 판정과 어긋난다). 칩 수 = 아래 점 수 */
function SideCard({ side, model, feature, book }) {
  const s = splitSide(model, feature, side.kind);
  if (!s) return <section className="svc-card"><h3>{side.title}</h3><p className="svc-none">이 기능은 결과가 없어요</p></section>;
  const hit = s.both.length;
  const rows = [
    { cls: "ok", label: "대학생도 말했어요", list: s.both },
    { cls: "no", label: "대학생은 말 안 했어요", list: s.aiOnly },
    { cls: "miss", label: "AI가 놓쳤어요", list: s.missed },
  ].filter(x => x.list.length);
  return (
    <section className="svc-card">
      <h3>{side.title}</h3>
      <p className={`svc-verd v-${verdictKey(s.verdict)}`}>{SAY_EASY[s.verdict]}</p>

      <p className="svc-sub">AI가 말한 이유를 대학생 답과 맞춰 봤어요</p>
      <dl className="svc-rs">
        {rows.map(x => (
          <div key={x.cls} className={x.cls}>
            <dt>{x.label}</dt>
            <dd>{x.list.map(r => <span key={r.code}>{reasonName(r)}</span>)}</dd>
          </div>
        ))}
      </dl>

      <p className="svc-sub">얼마나 믿을 만한가요?</p>
      <div className="svc-trust">
        <p><span>AI가 말한 이유 {s.ai.length}개 중 <b>{hit}개</b>는 대학생도 말했어요</span><Dots n={s.ai.length} k={hit} /></p>
        <p><span>대학생이 말한 이유 {s.humans.length}개 중 <b>{hit}개</b>를 AI도 찾았어요</span><Dots n={s.humans.length} k={hit} /></p>
      </div>

      <More label="대학생은 이렇게 답했어요">
        <p>이 기능을 {side.who}는 대학생 {s.cell.n_humans}명에게 물었더니</p>
        <ul className="svc-hum">
          {s.humans.map(r => {
            const ex = showExample(r.code) && book[baseCode(r.code)]?.예시;
            return (
              <li key={r.code}>
                <b>{reasonName(r)}</b><span>{s.cell.n_humans}명 중 {r.human_count}명</span>
                {ex && <p className="ex"><small>이런 식의 말 (예)</small><q>{ex}</q></p>}
              </li>
            );
          })}
        </ul>
      </More>
    </section>
  );
}

/** 결과 머리의 한 줄: 어떤 근거로 이 기능이라고 봤는지. 낱말 뒤에 조사를 붙이지 않는 꼴로 쓴다(받침 따라 틀리기 쉬워서) */
function foundLine(found, feature, picked) {
  const name = `‘${fnameOf(feature)}’ 기능`;
  if (picked || !found) return `직접 고른 기능: ‘${fnameOf(feature)}’`;
  if (found.how === "screen") return `화면에 ${quote(found.words)} 글자가 있어서 ${name}으로 봤어요.`;
  if (found.how === "name") return `파일 이름에 ${quote(found.words)} 글자가 있어서 ${name}으로 짐작했어요.`;
  return `어떤 기능인지 확실하지 않아 일단 ${name}으로 두었어요. 오른쪽에서 맞는 기능을 골라 주세요.`;
}

export default function Service() {
  const [feature, setFeature] = useState("F3");
  const [found, setFound] = useState(null);          // 기능 알아보기 결과 (lib/detect.js), 읽는 중이면 null
  const [picked, setPicked] = useState(false);       // 결과 화면에서 사용자가 기능을 직접 골랐나
  const [img, setImg] = useState(null);              // 올린 캡처 미리보기 주소 (object URL)
  const [stage, setStage] = useState("upload");
  const [err, setErr] = useState("");
  const [model, setModel] = useState(null);          // 서비스 화면은 페르소나 AI 하나만 보여 준다 (AI 넷 비교는 발표 시연)
  const [book, setBook] = useState({});              // 코드북: 이유마다 예시 문장
  const [loadErr, setLoadErr] = useState(null);
  const fileRef = useRef(null);
  const job = useRef(0);                             // 다시 올리면 앞서 읽던 결과는 버린다
  const fname = fnameOf(feature);
  const unsure = found?.how === "unsure" && !picked;
  const toResult = useCallback(() => setStage("result"), []);

  useEffect(() => {
    warmup().catch(() => {});                        // 글자 읽기 엔진을 미리 받아 둔다 (못 받으면 파일 이름으로)
    loadAll().then(ms => setModel(ms.find(m => m.persona)), e => setLoadErr(e.message));
    fetch(`${import.meta.env.BASE_URL}data/codebook.csv`)
      .then(r => (r.ok ? r.text() : ""))
      .then(t => setBook(Object.fromEntries(parseCsv(t).map(r => [r.code, r]))))
      .catch(() => {});                              // 예시 문장은 없어도 화면은 돈다
  }, []);

  // 미리보기 주소는 바뀌거나 화면을 떠날 때 돌려준다
  useEffect(() => () => { if (img) URL.revokeObjectURL(img); }, [img]);

  const onFile = e => {
    const file = e.target.files?.[0];
    e.target.value = "";   // 같은 파일을 다시 골라도 다시 올린 걸로 친다
    if (!file) return;
    if (!file.type.startsWith("image/")) { setErr("사진 파일(PNG, JPG)만 올릴 수 있어요"); return; }
    setErr("");
    setFound(null);
    setPicked(false);
    setImg(URL.createObjectURL(file));
    setStage("process");
    const my = ++job.current;
    detectFeature(file).then(r => {
      if (job.current !== my) return;
      setFeature(r.feature);
      setFound(r);
    });
  };
  const restart = () => { job.current++; setFound(null); setImg(null); setStage("upload"); };

  if (stage === "process") return (
    <div className="page svc">
      {loadErr && <p className="err">{loadErr}</p>}
      <QuickProcess img={img} fname={fname} feature={feature} found={found} model={model} onDone={toResult} />
    </div>
  );

  if (stage === "result") return (
    <div className="page svc">
      <header className="svc-rhead">
        <img src={img} alt="올린 캡처" />
        <div>
          <h2>{fname} 결과</h2>
          <p className="svc-found">{foundLine(found, feature, picked)}</p>
          <p className="svc-note">이 결과는 링커리어·캠퍼스픽에 있는 비슷한 기능을 두고 AI와 대학생에게 물어본 거예요. 올린 사진은 어떤 기능인지 알아보는 데만 썼어요. 숫자는 연습용 예시예요.</p>
        </div>
        <label className="svc-fix">{unsure ? "어떤 기능이에요?" : "다른 기능이에요?"}
          {/* 확실하지 않을 땐 빈 칸에서 시작해야 기본값(마감 알림)을 골라도 '직접 골랐다'로 바뀐다 */}
          <select value={unsure ? "" : feature} onChange={e => { setFeature(e.target.value); setPicked(true); }}>
            {unsure && <option value="" disabled>골라 주세요</option>}
            {FEATURES.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <button className="btn" onClick={restart}>다시 올리기</button>
      </header>
      {loadErr && <p className="err">{loadErr}</p>}
      {model && (
        <div className="svc-cards">
          {SIDES.map(s => <SideCard key={s.kind} side={s} model={model} feature={feature} book={book} />)}
        </div>
      )}
      <p className="svc-foot"><Link to={`/demo?feature=${feature}&ai=persona&go=sieve`}>어떻게 비교했는지 과정 자세히 보기 →</Link></p>
    </div>
  );

  return (
    <div className="page svc">
      <PageHead title="새 기능, 대학생이 쓸까요?"
                sub="기능 화면을 캡처해서 올리면, 대학생이라면 어떻게 생각할지 AI가 대신 답하고 그 답을 얼마나 믿어도 되는지 알려 드려요." />
      <div className="svc-up">
        {/* 예시 캡처는 보기만 하는 그림이다. 누르는 건 아래 올리기 버튼뿐 */}
        <div className="svc-ex">
          <Shot service="linkareer" platform="app" feature="F3" />
          <p><b>예시</b>이런 화면을 올리면 돼요<span>어떤 기능인지는 화면 글자를 읽어서 저절로 알아내요. 글자가 잘 보이는 캡처일수록 정확해요.</span></p>
        </div>
        <div>
          <button className="btn pri lg" onClick={() => fileRef.current.click()}>캡처 올리기</button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
          {err && <p className="err">{err}</p>}
        </div>
      </div>
    </div>
  );
}
