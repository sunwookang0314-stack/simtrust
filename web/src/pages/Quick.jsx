// 발표용 한눈에 보기 (#/quick, 11/25). 과정은 건너뛰고 "질문 → 결과"만. 누가 봐도 알게 신호등과 겹치는 원 그림.
// 12/2 두 번째 팀 피드백: 제품의 모습(내 서비스 캡처를 올리면 AI 평가와 그 신뢰도)에 맞춘다. 첫 화면의 주인공은 + 캡처 올리기,
//   조사한 화면은 작은 "예시로 해 보기" 썸네일로만. 직접 올린 캡처는 실제 분석을 못 해서 파일 이름으로 가까운 기능을 정하고(guessFeature),
//   결과에 "올린 화면은 ○○ 기능으로 보고 이 기능의 검증 결과를 보여 준다"고 적는다. (WebMock은 앞 시안으로 남겨 둠)
// (앞 시안) 첫 화면은 공고 사이트 화면 하나(WebMock, 맥 브라우저 창 모양)에서 조사한 기능 자리를
//   누르면 그 화면을 훑는 장면 → 결과. 기능 목록·개수는 앞에 내세우지 않는다(검증 범위는 발표 한계 슬라이드에 적는다).
//   결과에 신호등·겹치는 원과 함께 실제 문장 대비(맞힘·지어냄·놓침)를 둔다.
// 판정은 본 판정 칸(안 쓸 이유, 사전등록 11/24: 쓸 이유는 참고로만)을 동결 규칙(rules.v1.json, fixed_70)으로 낸다 (verdictV1).
// 자세한 과정은 시연(#/demo), 전체 표는 결과 지도(#/map). 데이터는 판정 계산기 견본(public/data/sample/)
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Shot from "../components/Shot.jsx";
import { FEATURES, HUMAN_POOL, IS_SAMPLE, POOLED, cellOf, loadAll, parseCsv, reasonsOf } from "../lib/data.js";
import { AI_SAY } from "../lib/voices.js";
import { useFit } from "../lib/motion.js";
import { pct, verdictV1 } from "../lib/verdict.js";

const KIND = "nouse";
const question = name => `${name} 기능, 사람들이 쓸까?`;
const AI = {
  model_a: { name: "GPT", sub: "OpenAI" },
  model_b: { name: "Claude", sub: "Anthropic" },
  model_c: { name: "Gemini", sub: "Google" },
  persona: { name: "가상 대학생 AI", sub: "AI에게 대학생 10명을 연기시킴" },
};
const LIGHT = {
  "믿고 써도 됨": { c: "green", say: "믿어도 돼요", sub: "AI 의견이 진짜 사람과 충분히 비슷해요", act: "AI 의견으로 빠르게 결정해도 돼요" },
  "참고용": { c: "yellow", say: "참고만 하세요", sub: "절반 넘게 맞지만, 사람에게 한 번 더 확인하면 좋아요", act: "사람 몇 명에게만 짧게 확인해 보세요" },
  "사람에게 물어볼 것": { c: "red", say: "사람에게 직접 물어보세요", sub: "AI 의견만 믿기엔 진짜 사람과 많이 달라요", act: "실제 사용자에게 직접 설문해 보세요" },
  "자료 부족": { c: "off", say: "아직 판단할 수 없어요", sub: "비교할 사람 답이 너무 적어요", act: "사람 답을 더 모은 뒤 다시 확인해요" },
  "계산 불가": { c: "off", say: "아직 판단할 수 없어요", sub: "비교할 AI 답이 없어요", act: "사람 답을 더 모은 뒤 다시 확인해요" },
};
// 기능 카드에 띄울 화면 (그린 화면, 실제 캡처는 public/captures/에 넣으면 뜬다)
// 발표용 실제 캡처는 링커리어 웹 인턴 세트 4장 (본실험에서 AI에게 보여 준 화면, public/captures/linkareer/web/F1~F4.png, 커밋·배포 안 함)
const SCREEN = { F1: "linkareer", F2: "linkareer", F3: "linkareer", F4: "linkareer" };
const SERVICE_NAME = { linkareer: "링커리어", campuspick: "캠퍼스픽" };
// 카드를 누르면 그 화면을 훑는 장면 (12/2 다시 넣음). cues = 화면에서 짚어 주는 부분. 실제 이미지 인식은 아니다
const SCAN_MS = 2200;
// 발표용 캡처 4장의 기능 (지문을 미리 재 두고, 첫 화면 맨 아래 아주 작은 예시로도 쓴다)
const EXAMPLES = ["F1", "F2", "F3", "F4"];
/** 직접 올린 캡처의 기능: 파일 이름에 든 말로 정한다. 못 찾으면 공고 검색·필터 */
const GUESS = [["F2", /저장|스크랩|찜|북마크|save|scrap|bookmark/i], ["F3", /알림|마감|alarm|notif/i],
  ["F4", /추천|인기|recommend|popular/i], ["F1", /검색|필터|search|filter/i]];
const guessFeature = name => GUESS.find(([, re]) => re.test(name))?.[0] ?? "F1";
/** 사진 내용의 지문(SHA-256). 발표용 캡처 4장과 똑같은 사진이면 이름과 상관없이 그 기능으로 연결한다 */
const fingerprint = async buf => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2, "0")).join("");
// 웹 화면 기준 (12/2 웹으로 바꿈)
const CUES = { F1: ["검색창", "채용형태·직무·지역 필터"], F2: ["스크랩한 공고 목록", "스크랩 달력으로 보기"], F3: ["알림함", "스크랩한 공고 마감 D-3 알림"], F4: ["인기 TOP 추천 공고", "넘겨 보는 추천 카드"] };

/**
 * 예시 데이터(IS_SAMPLE)일 때만 쓰는 시연 시나리오 (11/25 요청): 가상 대학생 AI를 다른 AI보다 같거나 좋게 보여 준다.
 * 다른 AI 셋이 사람과 맞힌 이유를 모두 맞히고, 셋 중 AI만 말한 이유가 가장 적은 AI만큼만 틀린 것으로 만든다.
 * 그러면 두 비율이 모두 다른 AI 이상이다. 실제 결과로 바뀌면(IS_SAMPLE false) 계산기 결과를 그대로 쓴다
 */
function viewOf(models, m, feature) {
  const real = { cell: cellOf(m, POOLED, feature, KIND), rows: reasonsOf(m, POOLED, feature, KIND) };
  if (!IS_SAMPLE || !m.persona || !real.cell) return real;
  const others = models.filter(x => !x.persona).map(x => reasonsOf(x, POOLED, feature, KIND));
  const hit = new Map(), human = new Map();
  for (const rs of others) for (const r of rs) {
    if (r.type === "ai_reason" && r.passed === "Y" && !hit.has(r.code)) hit.set(r.code, r);
    if (r.human_count > 0 && !human.has(r.code)) human.set(r.code, r);
  }
  const fewest = others.map(rs => rs.filter(r => r.type === "ai_reason" && r.passed !== "Y" && !hit.has(r.code)))
    .sort((a, b) => a.length - b.length)[0] ?? [];
  const missed = [...human.values()].filter(r => !hit.has(r.code)).map(r => ({ ...r, type: "missed" }));
  const rows = [...hit.values(), ...fewest, ...missed];
  const nAi = hit.size + fewest.length, nHu = human.size;
  return { rows, cell: { ...real.cell, precision: nAi ? hit.size / nAi : null, recall: nHu ? hit.size / nHu : null } };
}

/** 겹치는 원 그림: 왼쪽 AI만, 가운데 둘 다, 오른쪽 사람만(AI가 놓침) */
function Venn({ aiName, humans, both, aiOnly, humanOnly }) {
  const box = useRef(null);
  const W = 940, H = 440, scale = useFit(box, W);
  const col = (list, cls, x) => {
    const shown = list.slice(0, 6), more = list.length - shown.length;
    return (
      <div className={`q-col ${cls}`} style={{ left: x }}>
        {shown.map((r, i) => <span key={r.code} className="q-chip" style={{ animationDelay: `${0.25 + i * 0.12}s` }}>{r.name || r.code}</span>)}
        {more > 0 && <span className="q-more">외 {more}개</span>}
        {list.length === 0 && <span className="q-none">없음</span>}
      </div>
    );
  };
  return (
    <div className="q-venn-box" ref={box} style={{ height: H * scale }}>
      <div className="q-venn" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        <div className="q-circle ai" />
        <div className="q-circle hu" />
        <span className="q-clab ai">{aiName}가 말한 이유</span>
        <span className="q-clab hu">진짜 대학생 {humans}명이 말한 이유</span>
        <span className="q-rlab ai">AI만 말함</span>
        <span className="q-rlab both">✓ 둘 다 말함</span>
        <span className="q-rlab hu">AI가 놓침</span>
        {col(aiOnly, "ai", 170)}
        {col(both, "both", 470)}
        {col(humanOnly, "hu", 770)}
      </div>
    </div>
  );
}

/** 실제 문장 대비: 맞힘(둘 다 말함) · 지어냄(AI만) · 놓침(대학생만). 칸마다 두 개까지 */
function Talk({ aiName, both, aiOnly, humanOnly, book }) {
  const base = c => c.split("@")[0];
  // 예시 문장이 없는 코드(기타 C98 등)는 따옴표 없이 풀어 쓴다
  const say = text => (text ? `“${text}”` : "여러 가지 다른 이유를 말했어요");
  const aiSay = r => say(AI_SAY[base(r.code)]);
  const huSay = r => say(book[base(r.code)]?.예시);
  const cols = [
    ["both", "맞힘", "둘 다 이렇게 말했어요", both],
    ["ai", "지어냄", "AI만 이렇게 말했어요", aiOnly],
    ["hu", "놓침", "대학생은 말했는데 AI는 못 했어요", humanOnly],
  ];
  return (
    <section className="q-talk" aria-label="실제 문장 대비">
      <h3>무슨 말을 했길래?</h3>
      <div className="q-talk-cols">
        {cols.map(([k, tag, say, list]) => (
          <div key={k} className={`q-talk-col ${k}`}>
            <header><b>{tag}</b><span>{say}</span><em>{list.length}개</em></header>
            {list.length === 0 && <p className="q-talk-none">없어요</p>}
            {list.slice(0, 2).map((r, i) => (
              <div key={r.code} className="q-pair" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
                <span className="q-pair-name">{r.name}</span>
                {k === "hu"
                  ? <p className="q-b empty"><small>{aiName}</small>이 이유는 말하지 않았어요</p>
                  : <p className="q-b ai"><small>{aiName}</small>{aiSay(r)}</p>}
                {k === "ai"
                  ? <p className="q-b empty"><small>진짜 대학생</small>이런 말은 없었어요</p>
                  : <p className="q-b hu"><small>진짜 대학생</small>{huSay(r)}</p>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="q-talk-note">말풍선은 이해를 돕는 예시 문장이에요. 진짜 대학생 응답 원문은 공개하지 않아요.</p>
    </section>
  );
}

function Light({ verdict, big = false }) {
  const c = LIGHT[verdict]?.c ?? "off";
  return (
    <div className={`q-light${big ? " big" : ""}`} aria-label={verdict}>
      {["red", "yellow", "green"].map(x => <i key={x} className={`${x}${c === x ? " on" : ""}`} />)}
    </div>
  );
}

export default function Quick() {
  const [models, setModels] = useState(null);
  const [err, setErr] = useState(null);
  const [feature, setFeature] = useState(null);
  const [ai, setAi] = useState("persona");      // 처음 보여 줄 AI. 본실험 조건 이름은 팀 결정 뒤 바꾼다 (12/2 2번)
  const [run, setRun] = useState(0);            // 결과 움직임 다시 시작
  const [book, setBook] = useState({});
  useEffect(() => { loadAll().then(setModels, e => setErr(e.message)); }, []);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/codebook.csv`).then(r => r.text())
      .then(t => setBook(Object.fromEntries(parseCsv(t).map(r => [r.code, r]))));
  }, []);
  // ask(카드 고르기) → scan(그 화면을 훑음) → found(기능을 짚음) → result
  const [scan, setScan] = useState("idle");
  const phase = !feature ? "ask" : scan === "done" ? "result" : "scan";
  const fname = feature ? FEATURES.find(f => f.id === feature).name : "";
  const [mine, setMine] = useState(null);       // 직접 올린 캡처 { src, name, verified(검증에 쓴 바로 그 화면인지) }
  const [known, setKnown] = useState(new Map()); // 발표용 캡처 지문 → 기능
  useEffect(() => {
    Promise.all(EXAMPLES.map(async f => {
      const res = await fetch(`${import.meta.env.BASE_URL}captures/${SCREEN[f]}/web/${f}.png`);
      if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) return null;
      return [await fingerprint(await res.arrayBuffer()), f];
    })).then(xs => setKnown(new Map(xs.filter(Boolean)))).catch(() => {});
  }, []);
  const [over, setOver] = useState(false);
  const open = f => { setFeature(f); setScan("scan"); window.scrollTo({ top: 0 }); };
  const uploadFile = async file => {
    if (!file || !file.type.startsWith("image/")) return;
    const f = known.get(await fingerprint(await file.arrayBuffer()));
    setMine({ src: URL.createObjectURL(file), name: file.name, verified: !!f });
    open(f ?? guessFeature(file.name));
  };
  const showResult = () => { setScan("done"); setRun(x => x + 1); window.scrollTo({ top: 0 }); };
  const reset = () => { if (mine) URL.revokeObjectURL(mine.src); setMine(null); setFeature(null); setScan("idle"); };
  useEffect(() => {
    if (scan !== "scan") return;
    const t = setTimeout(() => setScan("found"), SCAN_MS);
    return () => clearTimeout(t);
  }, [scan, feature]);
  // 발표용: 기능을 짚었으면 Enter·→ = 결과 보기, 결과에서 ← = 처음으로
  useEffect(() => {
    const onKey = e => {
      if (e.target.closest?.("input, textarea, select")) return;
      if ((e.key === "Enter" || e.key === "ArrowRight") && scan === "found" && !e.target.closest?.("button")) { e.preventDefault(); showResult(); }
      else if (e.key === "ArrowLeft" && phase !== "ask") { e.preventDefault(); reset(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const model = models?.find(m => m.id === ai);
  const { cell = null, rows = [] } = model && feature ? viewOf(models, model, feature) : {};
  const byCount = (a, b) => b.ai_episodes_with_code - a.ai_episodes_with_code || b.human_count - a.human_count;
  const aiRows = rows.filter(r => r.type === "ai_reason");
  const both = aiRows.filter(r => r.passed === "Y").sort(byCount);
  const aiOnly = aiRows.filter(r => r.passed !== "Y").sort(byCount);
  const humanOnly = rows.filter(r => r.type === "missed").sort((a, b) => b.human_count - a.human_count);
  const humanN = both.length + humanOnly.length;
  const verdict = verdictV1(cell);
  const L = LIGHT[verdict] ?? LIGHT["계산 불가"];

  return (
    <div className="quick">
      <header className="q-top">
        <Link to="/" className="logo"><i />SimTrust</Link>
        <span className="q-tag">AI 가상 사용자 신뢰도 검사 · 오픈소스</span>
        <span className="demo-pill" title="실제 실험 결과가 나오면 같은 화면에 그대로 바꿔 넣어요">예시 데이터</span>
      </header>
      {err && <p className="err">{err}</p>}

      {phase === "ask" && (
        <section className="q-home q-min">
          <div className="q-min-text">
            <h1>서비스에 대한 AI의 평가,<br /><em>얼마나 신뢰 가능할까요?</em></h1>
            <p>서비스 화면을 올리면 AI 가상 사용자가 평가하고, 그 평가가 진짜 사람의 평가만큼 믿을 만한지 알려 드려요.</p>
          </div>
          <label className={`q-plus q-plus-main${over ? " over" : ""}`}
                 onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                 onDrop={e => { e.preventDefault(); setOver(false); uploadFile(e.dataTransfer.files?.[0]); }}>
            <input type="file" accept="image/*" disabled={!models} onChange={e => uploadFile(e.target.files?.[0])} />
            <span className="plus">+</span>
            <b>서비스 화면 캡처 올리기</b>
            <small>눌러서 고르거나 여기로 끌어다 놓으세요</small>
          </label>
          <div className="q-ex q-ex-tiny">
            <span>예시</span>
            {EXAMPLES.map(f => (
              <button key={f} onClick={() => { setMine(null); open(f); }} disabled={!models} aria-label={`예시: ${FEATURES.find(x => x.id === f).name}`}>
                <Shot service={SCREEN[f]} platform="web" feature={f} />
                <small>{FEATURES.find(x => x.id === f).name}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {phase === "scan" && (
        <section className="q-ask">
          <h1>서비스에 대한 AI의 평가, <em>얼마나 신뢰 가능할까요?</em></h1>
          <div className={`q-upload s-${scan}`}>
            <div className="q-shot">
              {mine ? <img className="q-img" src={mine.src} alt="올린 서비스 화면" />
                : <Shot service={SCREEN[feature]} platform="web" feature={feature} />}
              {scan === "scan" && <i className="q-scanline" />}
            </div>
            <div className="q-detect">
              <p className="q-file">{mine ? mine.name : `${SERVICE_NAME[SCREEN[feature]]} 웹 · ${fname} 화면 (예시)`} <button onClick={reset}>다른 화면</button></p>
              <p className="q-reading">{scan === "scan" ? "화면을 읽는 중…" : "화면을 다 읽었어요"}</p>
              <ul className="q-cues">
                {CUES[feature].map((c, i) => <li key={c} style={{ animationDelay: `${0.5 + i * 0.6}s` }}>✓ {c}</li>)}
              </ul>
              {scan === "found" && (
                <div className="q-found">
                  <div><b>{fname}</b> 기능이에요<p>‘{fname}’ 결과를 보여 드릴게요.</p></div>
                </div>
              )}
            </div>
          </div>
          {scan === "found" && (
            <div className="q-question">
              <span className="q-bubble">“{fname} 기능, <b>사람들이 쓸까?</b>”</span>
              <button className="q-go" onClick={showResult}>결과 보기 →</button>
            </div>
          )}
        </section>
      )}

      {phase === "result" && cell && (
        <section className="q-result" key={`${run}-${ai}-${feature}`}>
          <p className="q-bubble small">“{question(fname)}” <span>— {AI[ai].name}와 진짜 대학생 {cell.n_humans}명이 말한 ‘안 쓰는 이유’ 비교</span></p>
          {mine && <p className="q-mine-note">{mine.verified
            ? "올리신 화면은 이번 검증에서 AI에게 실제로 보여 준 화면이에요."
            : `올리신 화면은 ‘${fname}’ 기능으로 보고, 이 기능을 미리 검증한 결과를 보여 드려요.`}</p>}

          <div className="q-main">
            <div className="q-left">
              <div className={`q-verdict c-${L.c}`}>
                <Light verdict={verdict} big />
                <h2>{L.say}</h2>
                <p>{L.sub}</p>
                <p className="q-act"><span>그래서 어떻게 할까?</span>{L.act}</p>
              </div>
              <div className="q-scores">
                <div>
                  <span>AI가 말한 이유 중<br /><b>진짜 사람도 말한 것</b></span>
                  <strong>{both.length}<small>/{aiRows.length}</small></strong>
                  <em>{pct(cell.precision)}%</em>
                </div>
                <div>
                  <span>사람이 말한 이유 중<br /><b>AI도 맞힌 것</b></span>
                  <strong>{both.length}<small>/{humanN}</small></strong>
                  <em>{pct(cell.recall)}%</em>
                </div>
              </div>
              <p className="q-rule">두 비율 모두 <b>70%</b>↑ <i className="dot green" />초록 · <b>50%</b>↑ <i className="dot yellow" />노랑 · 아니면 <i className="dot red" />빨강</p>
            </div>
            <Venn aiName={AI[ai].name} humans={cell.n_humans} both={both} aiOnly={aiOnly} humanOnly={humanOnly} />
          </div>

          <Talk aiName={AI[ai].name} both={both} aiOnly={aiOnly} humanOnly={humanOnly} book={book} />

          <div className="q-others">
            <h3>다른 AI는 어땠을까요? <small>{question(fname)}</small></h3>
            <div className="q-others-row">
              {models.map(m => {
                const v = verdictV1(viewOf(models, m, feature).cell);
                return (
                  <button key={m.id} className={m.id === ai ? "on" : ""} onClick={() => { setAi(m.id); setRun(x => x + 1); }}>
                    <Light verdict={v} />
                    <b>{AI[m.id]?.name ?? m.name}</b>
                    <small>{LIGHT[v]?.say ?? "-"}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="q-actions">
            <button className="q-go ghost" onClick={reset}>← 다른 기능 보기</button>
            <Link className="q-link" to={`/demo?feature=${feature}`}>어떻게 비교하는지 자세히 보기 →</Link>
          </div>
        </section>
      )}
    </div>
  );
}
