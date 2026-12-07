// 확장하기 (#/extend, 옛 #/build, 12/6). 결과 화면(쓰는 사람용)과 달리, 자기 분야의 사람·AI 데이터를 채울 사람(생성자)용.
// 김승하 '내 분야에 적용하기'에 김민우 #/extend의 3사 비교(ModelBench)와 결과 파일 뷰어(CellsViewer)를 합쳤다.
// 김민우 방법 A(설문 없이 새 모델 검증)는 뺐다: 사람 코드·캡처를 레포에 안 넣어서 남이 따라 할 수 없다. 3사 비교 설명 한 줄로 대신한다
// 단계 내용은 lib/guide.js (= docs/새분야_적용가이드.md). 도구는 브라우저 안에서만 돈다(서버·업로드 없음)
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageHead } from "../components/ui.jsx";
import { GROUPS, GUIDE_URL, REPO, RULES, STEPS, SUBMIT } from "../lib/guide.js";
import { SCALE } from "../lib/results.js";
import ModelBench from "../components/ModelBench.jsx";
import CellsViewer from "../components/CellsViewer.jsx";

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

export default function Build() {
  const [params, setParams] = useSearchParams();
  const no = Math.min(Math.max(Number(params.get("step") ?? 1) || 0, 0), STEPS.length - 1);
  const step = STEPS[no];
  const go = n => setParams({ step: String(n) }, { replace: true });
  // 1단계에서 적은 서비스 이름을 위 '내 분야' 카드에 쓴다
  const [service, setService] = useState("");
  const [text, setText] = useState(DEFAULT_FEATURES);

  return (
    <div className="page build ext tmap">
      <PageHead title="내 분야에도 써 볼 수 있어요"
                sub="사람 답은 분야마다 한 번만 모으면 돼요. AI를 믿어도 된다고 나온 분야는 다음부터 AI로 먼저 점검해요." />

      <ModelBench />

      <section className="bfields" aria-label="채워진 분야">
        <Link className="bfield" to="/demo">
          <b>공고 서비스</b>
          <span>기능 4개 · 대학생 {SCALE.humans}명</span>
          <em>판정 과정 →</em>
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
              <CellsViewer />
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
