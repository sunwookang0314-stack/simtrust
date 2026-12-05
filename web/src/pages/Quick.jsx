// 발표용 한눈에 보기 (#/quick, 11/25). 과정은 건너뛰고 "질문 → 결과"만. 누가 봐도 알게 신호등과 겹치는 원 그림.
// 12/2 두 번째 팀 피드백: 제품의 모습(내 서비스 캡처를 올리면 AI 평가와 그 신뢰도)에 맞춘다. 첫 화면의 주인공은 + 캡처 올리기,
//   조사한 화면은 작은 "예시로 해 보기" 썸네일로만. 직접 올린 캡처는 실제 분석을 못 해서 파일 이름으로 가까운 기능을 정하고(guessFeature),
//   결과에 "올린 화면은 ○○ 기능으로 보고 이 기능의 검증 결과를 보여 준다"고 적는다. (WebMock은 앞 시안으로 남겨 둠)
// (앞 시안) 첫 화면은 공고 사이트 화면 하나(WebMock, 맥 브라우저 창 모양)에서 조사한 기능 자리를
//   누르면 그 화면을 훑는 장면 → 결과. 기능 목록·개수는 앞에 내세우지 않는다(검증 범위는 발표 한계 슬라이드에 적는다).
//   결과에 신호등·겹치는 원과 함께 실제 문장 대비(맞힘·지어냄·놓침)를 둔다.
// 판정은 본 판정 칸(안 쓸 이유, 사전등록 11/24: 쓸 이유는 참고로만)을 동결 규칙(rules.v1.json, fixed_70)으로 낸다 (verdictV1).
// 자세한 과정은 시연(#/demo), 전체 표는 결과 지도(#/map).
// 12/4 데이터를 본실험 판정 결과(public/data/main/, lib/results.js)로 바꿈. AI는 gpt-5-mini 조건 0·1·2.
//   시연·결과 지도는 아직 가짜 견본을 읽는다
// 12/4 기능을 짚은 뒤 결과 전에 평가 과정 장면(EvalScene: AI 동그라미 → 거름망)을 넣음
// 12/4 처음 보여 주는 칸을 쓸 이유(참고 칸)로. 안 쓸 이유(본 판정)는 AI가 거의 답을 안 해서 결과에서 "반대로" 버튼으로 이어 본다.
//   쓸 이유는 사전등록상 참고 칸이라 화면에 '참고' 딱지를 붙인다 (결과 v1 3·4장: AI 쓸 이유 kappa 0.545)
// 12/4 화면이 끊겨 보인다는 피드백: 화면이 바뀔 때 캡처·제목이 다음 자리로 미끄러지게 함 (View Transitions, 크롬·사파리).
//   '한 무대' 안과 비교한 뒤 이 방식으로 정함. 지원 안 하는 브라우저는 전처럼 그냥 넘어간다
// 12/4 결과 화면을 처음 보는 사람용으로 다시: 큰 문장 하나 + 이유 세 칸(둘 다 말함 · AI만 말함 · AI가 놓침).
//   신호등 카드·점수·겹치는 원·말풍선·다른 AI는 '자세히' 안으로. 안 쓸 이유 결과 다음에 '알게 된 것' 장면(FindScene)
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import EvalScene from "../components/EvalScene.jsx";
import FindScene from "../components/FindScene.jsx";
import { EVAL_LAST, KIND_SAY, evalText } from "../lib/evalText.js";
import Shot from "../components/Shot.jsx";
import { FEATURES, POOLED, cellOf, parseCsv, reasonsOf } from "../lib/data.js";
import { CONDITIONS, NOUSE_TOTAL, SCALE, USED6M, loadMain } from "../lib/results.js";
import { AI_SAY } from "../lib/voices.js";
import { reduceMotion, useFit } from "../lib/motion.js";
import { pct, verdictV1 } from "../lib/verdict.js";

const AI = Object.fromEntries(CONDITIONS.map(c => [c.id, c]));
const LIGHT = {
  "믿고 써도 됨": { c: "green", say: "믿어도 돼요", sub: "AI 의견이 진짜 사람과 충분히 비슷해요", act: "AI 의견으로 빠르게 결정해도 돼요" },
  "참고용": { c: "yellow", say: "참고할 만해요", sub: "절반 넘게 맞지만, 사람에게 한 번 더 확인하면 좋아요", act: "사람 몇 명에게만 짧게 확인해 보세요" },
  "사람에게 물어볼 것": { c: "red", say: "사람에게 직접 물어보세요", sub: "AI 의견만 믿기엔 진짜 사람과 많이 달라요", act: "실제 사용자에게 직접 설문해 보세요" },
  "자료 부족": { c: "off", say: "아직 판단할 수 없어요", sub: "비교할 사람 답이 너무 적어요", act: "사람 답을 더 모은 뒤 다시 확인해요" },
  "계산 불가": { c: "off", say: "아직 판단할 수 없어요", sub: "AI가 ‘안 쓸 것 같다’고 한 적이 없어서 비교할 이유가 없어요", act: "이 기능은 실제 사용자에게 물어보세요" },
};
// 결과 한 문장 (12/4): 신호등은 '기능이 좋은가'가 아니라 'AI가 말한 이유가 진짜 대학생과 맞는가'
//   빨강은 어느 쪽이 모자란지로 말을 나눈다 (통과율이 낮으면 사람은 안 한 말이 많음, 재현율이 낮으면 사람 말을 많이 놓침)
const BIG = { "믿고 써도 됨": "거의 다 맞아요", "참고용": "절반 넘게 맞아요" };
// 알게 된 것 장면 박자 수 (FindScene)
const FIND_LAST = 2;
// 기능 카드에 띄울 화면 (그린 화면, 실제 캡처는 public/captures/에 넣으면 뜬다)
// 발표용 실제 캡처는 링커리어 웹 인턴 세트 4장 (본실험에서 AI에게 보여 준 화면, public/captures/linkareer/web/F1~F4.png, 커밋·배포 안 함)
const SCREEN = { F1: "linkareer", F2: "linkareer", F3: "linkareer", F4: "linkareer" };
const SERVICE_NAME = { linkareer: "링커리어", campuspick: "캠퍼스픽" };
// 카드를 누르면 그 화면을 훑는 장면 (12/2 다시 넣음). cues = 화면에서 짚어 주는 부분. 실제 이미지 인식은 아니다
const SCAN_MS = 2200;
// 평가 과정 박자마다 머무는 시간 (ms). 마지막 박자에서는 멈추고 결과 보기 버튼
const EVAL_MS = [1400, 2300, 2100, 1900];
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

/** 칸과 이유: 판정 계산기 결과 그대로 (12/4 실제 결과로 바꾸며 예시 데이터용 시연 시나리오는 뺌) */
const viewOf = (m, feature, kind) => ({ cell: cellOf(m, POOLED, feature, kind), rows: reasonsOf(m, POOLED, feature, kind) });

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

/** 판단 불가(계산 불가·자료 부족) 칸의 오른쪽 영역: 글은 줄이고 핵심 막대 2개 + 놓친 이유 칩만 크게 보여 준다 */
function EmptyPanel({ mode, aiId, aiName, fname, cell, aiOnly, humanOnly }) {
  const nouseTotal = NOUSE_TOTAL[aiId] ?? 0;
  const nouseTotalPct = ((nouseTotal / SCALE.allFeatures) * 100).toFixed(1);
  const aiUsedPct = Math.round(((SCALE.perFeature - (cell.ai_episodes ?? 0)) / SCALE.perFeature) * 100);
  const aiUsed6m = aiId === "c1" ? USED6M.c1 : USED6M.c2;

  if (mode === "no-human") {
    return (
      <div className="q-empty-panel">
        <div className="q-ep-box">
          <div className="q-ep-head">
            <span className="q-ep-badge">사람 서술 0건</span>
            <h4>대학생 {cell.n_humans}명이 ‘{fname}’ 이유를 따로 적지 않았어요</h4>
          </div>
          <div className="q-ep-split">
            <div className="q-ep-col ai">
              <b>{aiName} <em>{cell.ai_episodes}/{SCALE.perFeature}</em></b>
              <div className="q-ep-chips">
                {aiOnly.map(r => <span key={r.code} className="q-ep-chip ai">{r.name || r.code}</span>)}
              </div>
            </div>
            <div className="q-ep-col hu empty">
              <b>대학생 {cell.n_humans}명 <em>서술 0건</em></b>
              <p>비교할 이유 없음</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="q-empty-panel">
      <div className="q-ep-box">
        <div className="q-ep-head">
          <span className="q-ep-badge bias">긍정 편향</span>
          <h4>{aiName}는 ‘안 쓴다’고 말하지 않았어요</h4>
        </div>

        <div className="q-bias-bars" aria-label="AI 긍정 편향 비교">
          <div className="q-bbar">
            <div className="q-bbar-top">
              <span>{fname} · {aiName}</span>
              <b>안 씀 0% <em>(전체 4기능 {nouseTotal}/{SCALE.allFeatures} · {nouseTotalPct}%)</em></b>
            </div>
            <div className="q-track">
              <i className="fill-use" style={{ width: `${aiUsedPct}%` }} />
            </div>
          </div>

          <div className="q-bbar">
            <div className="q-bbar-top">
              <span>최근 6개월 미사용 · 같은 질문</span>
              <b>사람 {USED6M.human.pct}% <em>vs AI {aiUsed6m.pct}%</em></b>
            </div>
            <div className="q-track dual">
              <div className="q-subbar"><small>AI</small><span><i className="fill-ai" style={{ width: `${Math.max(2, aiUsed6m.pct)}%` }} /></span><b>{aiUsed6m.pct}%</b></div>
              <div className="q-subbar"><small>대학생</small><span><i className="fill-hu" style={{ width: `${USED6M.human.pct}%` }} /></span><b>{USED6M.human.pct}%</b></div>
            </div>
          </div>
        </div>

        <div className="q-ep-missed">
          <div className="q-ep-mhead">
            <b>AI가 놓친 대학생 이유</b>
            <span>{cell.n_humans}명 · {humanOnly.length}가지</span>
          </div>
          <div className="q-ep-chips">
            {humanOnly.length
              ? humanOnly.map((r, i) => (
                <span key={r.code} className="q-ep-chip hu" style={{ animationDelay: `${0.15 + i * 0.08}s` }}>
                  {r.name || r.code}
                  {r.human_count > 0 && <small>{r.human_count}명</small>}
                </span>
              ))
              : <span className="q-none">없음</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 실제 문장 대비: 평소엔 접어 두고 필요할 때 펼쳐 본다 */
function Talk({ aiName, both, aiOnly, humanOnly, book }) {
  const [open, setOpen] = useState(false);
  const base = c => c.split("@")[0];
  const say = text => (text ? `“${text}”` : "여러 가지 다른 이유를 말했어요");
  const aiSay = r => say(AI_SAY[base(r.code)]);
  const huSay = r => say(book[base(r.code)]?.예시);
  const total = both.length + aiOnly.length + humanOnly.length;
  if (total === 0) return null;
  const onlyMissed = both.length === 0 && aiOnly.length === 0 && humanOnly.length > 0;
  const onlyAi = both.length === 0 && humanOnly.length === 0 && aiOnly.length > 0;
  const cols = onlyMissed
    ? [["hu", "놓침", "AI가 못 말한 대학생 이유", humanOnly]]
    : onlyAi
      ? [["ai", "AI만 말함", "대학생 서술 없음", aiOnly]]
      : [
        ["both", "맞힘", "둘 다 말함", both],
        ["ai", "지어냄", "AI만 말함", aiOnly],
        ["hu", "놓침", "대학생만 말함", humanOnly],
      ];
  const limit = onlyMissed || onlyAi ? 4 : 2;
  return (
    <section className="q-talk" aria-label="예시 말풍선">
      <button type="button" className={`q-talk-toggle${open ? " on" : ""}`} onClick={() => setOpen(x => !x)} aria-expanded={open}>
        <span>예시 말풍선 보기</span>
        <small>맞힘 {both.length} · AI만 {aiOnly.length} · 놓침 {humanOnly.length}</small>
        <b>{open ? "접기 ▴" : "펼치기 ▾"}</b>
      </button>
      {open && (
        <>
          <div className={`q-talk-cols${cols.length === 1 ? " single" : ""}`}>
            {cols.map(([k, tag, desc, list]) => (
              <div key={k} className={`q-talk-col ${k}`}>
                <header><b>{tag}</b><span>{desc}</span><em>{list.length}</em></header>
                {list.length === 0 && <p className="q-talk-none">없어요</p>}
                <div className={cols.length === 1 ? "q-talk-grid" : "q-talk-stack"}>
                  {list.slice(0, limit).map((r, i) => (
                    <div key={r.code} className="q-pair" style={{ animationDelay: `${0.15 + i * 0.08}s` }}>
                      <span className="q-pair-name">{r.name}{r.human_count > 0 && k === "hu" ? ` · ${r.human_count}명` : ""}</span>
                      {k === "hu"
                        ? <p className="q-b empty"><small>{aiName}</small>말하지 않음</p>
                        : <p className="q-b ai"><small>{aiName}</small>{aiSay(r)}</p>}
                      {k === "ai"
                        ? <p className="q-b empty"><small>대학생</small>{onlyAi ? "서술 없음" : "이런 말 없음"}</p>
                        : <p className="q-b hu"><small>대학생</small>{huSay(r)}</p>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="q-talk-note">이해를 돕는 코드북 예시 문장이에요 (응답 원문 비공개).</p>
        </>
      )}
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
  // 화면이 바뀌는 순간을 브라우저 화면 전환으로 감싼다 (같은 이름표(viewTransitionName)의 캡처·제목이 미끄러진다)
  const vt = fn => {
    if (!document.startViewTransition || reduceMotion()) return fn();
    document.startViewTransition(() => flushSync(fn));
  };
  const [models, setModels] = useState(null);
  const [err, setErr] = useState(null);
  const [feature, setFeature] = useState(null);
  const [ai, setAi] = useState("c2");           // 처음 보여 줄 AI: 조건 2(가상 대학생 AI)
  const [run, setRun] = useState(0);            // 결과 움직임 다시 시작
  const [book, setBook] = useState({});
  useEffect(() => { loadMain().then(setModels, e => setErr(e.message)); }, []);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/codebook.csv`).then(r => r.text())
      .then(t => setBook(Object.fromEntries(parseCsv(t).map(r => [r.code, r]))));
  }, []);
  // ask(카드 고르기) → scan(그 화면을 훑음) → found(기능을 짚음) → eval(평가 과정) → result
  const [scan, setScan] = useState("idle");
  const [evBeat, setEvBeat] = useState(0);
  const [kind, setKind] = useState("use");     // use(쓸 이유 · 참고)로 먼저, 결과에서 nouse(안 쓸 이유)로 이어 본다
  const [findBeat, setFindBeat] = useState(0);  // 알게 된 것 장면 박자
  const [more, setMore] = useState(false);      // 결과 '자세히' 펼침
  const phase = !feature ? "ask" : scan === "done" ? "result" : scan === "eval" ? "eval" : scan === "find" ? "find" : "scan";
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
  const open = f => vt(() => { setFeature(f); setScan("scan"); window.scrollTo({ top: 0 }); });
  const uploadFile = async file => {
    if (!file || !file.type.startsWith("image/")) return;
    const f = known.get(await fingerprint(await file.arrayBuffer()));
    setMine({ src: URL.createObjectURL(file), name: file.name, verified: !!f });
    open(f ?? guessFeature(file.name));
  };
  const showResult = () => vt(() => { setScan("done"); setRun(x => x + 1); window.scrollTo({ top: 0 }); });
  const startEval = (k = kind) => vt(() => { setKind(k); setEvBeat(0); setScan("eval"); window.scrollTo({ top: 0 }); });
  const nextBeat = () => (evBeat >= EVAL_LAST ? showResult() : setEvBeat(b => Math.min(b + 1, EVAL_LAST)));
  const reset = () => vt(() => { if (mine) URL.revokeObjectURL(mine.src); setMine(null); setFeature(null); setScan("idle"); setKind("use"); setMore(false); });
  const startFind = () => vt(() => { setFindBeat(0); setScan("find"); window.scrollTo({ top: 0 }); });
  const findStep = d => vt(() => {
    if (findBeat + d < 0) { setScan("done"); setRun(x => x + 1); }
    else setFindBeat(Math.min(findBeat + d, FIND_LAST));
  });
  useEffect(() => {
    if (scan !== "scan") return;
    const t = setTimeout(() => setScan("found"), SCAN_MS);
    return () => clearTimeout(t);
  }, [scan, feature]);
  // 평가 과정은 마지막 박자까지 저절로 넘어간다 (→ 키로 앞당김)
  useEffect(() => {
    if (scan !== "eval" || evBeat >= EVAL_LAST) return;
    const t = setTimeout(() => setEvBeat(b => b + 1), EVAL_MS[evBeat]);
    return () => clearTimeout(t);
  }, [scan, evBeat]);
  // 발표용: 기능을 짚었으면 Enter·→ = 평가 과정, 과정에서 Enter·→ = 다음 박자(마지막이면 결과), ← = 처음으로
  useEffect(() => {
    const onKey = e => {
      if (e.target.closest?.("input, textarea, select")) return;
      // → 는 버튼에 초점이 있어도 넘긴다 (발표 중 버튼을 누른 뒤에도 키로 이어 가게). Enter는 버튼 누르기와 겹쳐서 버튼 밖에서만
      const go = e.key === "ArrowRight" || (e.key === "Enter" && !e.target.closest?.("button"));
      if (go && scan === "found") { e.preventDefault(); startEval("use"); }
      else if (go && scan === "eval") { e.preventDefault(); nextBeat(); }
      else if (go && scan === "done") { e.preventDefault(); if (kind === "use") startEval("nouse"); else startFind(); }
      else if (go && scan === "find" && findBeat < FIND_LAST) { e.preventDefault(); findStep(1); }
      else if (e.key === "ArrowLeft" && scan === "find") { e.preventDefault(); findStep(-1); }
      else if (e.key === "ArrowLeft" && phase !== "ask") { e.preventDefault(); reset(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const model = models?.find(m => m.id === ai);
  const { cell = null, rows = [] } = model && feature ? viewOf(model, feature, kind) : {};
  const byCount = (a, b) => b.ai_episodes_with_code - a.ai_episodes_with_code || b.human_count - a.human_count;
  const aiRows = rows.filter(r => r.type === "ai_reason");
  const both = aiRows.filter(r => r.passed === "Y").sort(byCount);
  const aiOnly = aiRows.filter(r => r.passed !== "Y").sort(byCount);
  const humanOnly = rows.filter(r => r.type === "missed").sort((a, b) => b.human_count - a.human_count);
  const humanN = both.length + humanOnly.length;
  const verdict = verdictV1(cell);
  const say = KIND_SAY[kind];
  // 판단 불가(계산 불가·자료 부족) 칸을 빈 화면 대신 '왜 판정이 안 났는지' 유형별로 나눈다
  const emptyMode = !cell ? null
    : verdict === "계산 불가" ? (aiRows.length === 0 ? "no-ai" : "no-human")
      : verdict === "자료 부족" ? (aiRows.length === 0 ? "low-human-no-ai" : "low-human-preview")
        : null;
  const L0 = LIGHT[verdict] ?? LIGHT["계산 불가"];
  const L = emptyMode === "no-ai"
    ? { c: "bias", tag: "계산 불가 · 긍정 편향", say: "AI가 ‘안 쓴다’고 안 했어요", sub: `160번 중 0번만 ‘${say.answer}’` }
    : emptyMode === "no-human"
      ? { c: "off", tag: "계산 불가 · 사람 서술 없음", say: "대학생 서술이 없어요", sub: `계속 씀 ${cell.n_humans}명 · 이 기능 서술 0건` }
      : emptyMode === "low-human-no-ai"
        ? { c: "bias", tag: `자료 부족 · ${cell.n_humans}/${SCALE.minHumans}명 + AI 0번`, say: "사람도 적고, AI도 안 썼어요", sub: `최소 ${SCALE.minHumans}명 필요 · AI 답 0개` }
        : emptyMode === "low-human-preview"
          ? { c: "off", tag: `자료 부족 · ${cell.n_humans}/${SCALE.minHumans}명`, say: "대학생이 아직 적어요", sub: `정식 판정엔 최소 ${SCALE.minHumans}명 필요` }
          : L0;
  // 다른 AI 버튼 아래 짧은 이유 표시
  const otherLabel = m => {
    const mc = viewOf(m, feature, kind).cell;
    const mrows = viewOf(m, feature, kind).rows;
    const mv = verdictV1(mc);
    if (mv === "계산 불가") {
      const hasAi = mrows.some(r => r.type === "ai_reason");
      return hasAi ? "사람 서술 0건" : `AI 답 ${mc?.ai_episodes ?? 0}/${SCALE.perFeature}`;
    }
    if (mv === "자료 부족") return `사람 ${mc?.n_humans ?? 0}/${SCALE.minHumans}명`;
    return LIGHT[mv]?.say ?? "-";
  };
  // "반대로" 버튼에 미리 보여 줄 숫자: 안 쓸 이유 칸에서 AI가 '안 쓸 것 같다'고 한 답 수
  const nouseCell = model && feature ? cellOf(model, POOLED, feature, "nouse") : null;
  const shotName = mine ? "shot-mine" : `shot-${feature}`;
  const shotEl = feature && (mine ? <img className="q-img" src={mine.src} alt="올린 서비스 화면" />
    : <Shot service={SCREEN[feature]} platform="web" feature={feature} />);
  const nSaid = cell?.ai_episodes ?? 0;
  const reasonWord = kind === "use" ? "쓰는 이유" : "안 쓰는 이유";
  const head = BIG[verdict] ? { top: `AI가 말한 ${reasonWord},`, big: BIG[verdict] }
    : verdict === "사람에게 물어볼 것" ? { top: `AI가 말한 ${reasonWord},`, big: (cell?.precision ?? 0) < 0.5 ? "사람은 안 한 말이 많아요" : "사람 말을 많이 놓쳐요" }
      : verdict === "자료 부족" ? { top: "견줄 진짜 대학생이", big: `${cell?.n_humans ?? 0}명뿐이에요` }
        : aiRows.length === 0 ? { top: `AI에게 ${SCALE.perFeature}번 물었는데`, big: `‘${say.answer}’ ${nSaid}번` }
          : { top: `AI가 말한 ${reasonWord}와`, big: "견줄 대학생 답이 없어요" };
  // 알게 된 것 장면: 가상 대학생 AI가 기능 4개에 '안 쓸 것 같다'고 한 답 수 (결과 v1 5장 9 / 640)
  const c2 = models?.find(m => m.id === "c2");
  const nNo = c2 ? FEATURES.reduce((n, f) => n + (cellOf(c2, POOLED, f.id, "nouse")?.ai_episodes ?? 0), 0) : 0;
  // 판정이 났어도 AI 답이 아주 적으면 밝힌다 (결과 v1 4장: F3 안 쓸 이유 조건 2는 AI 답 2개)
  const thin = L.c !== "off" && nSaid > 0 && nSaid < 10 ? `단, AI 답 ${nSaid}개로 낸 판정이에요` : "";
  // 다른 기능 결과로 바로 넘어가기 (같은 AI · 같은 칸 종류)
  const pickFeature = f => vt(() => {
    if (mine) URL.revokeObjectURL(mine.src);
    setMine(null); setFeature(f); setRun(x => x + 1); window.scrollTo({ top: 0 });
  });
  // 결과 아래쪽(자세히): 말풍선(접힘) · 다른 AI · 반대로 보기 · 처음으로
  const details = cell && model && (
    <>
      <Talk aiName={AI[ai].name} both={both} aiOnly={aiOnly} humanOnly={humanOnly} book={book} />

      <div className="q-others">
        <h3>다른 AI 조건과 비교</h3>
        <div className="q-others-row">
          {models.map(m => {
            const mv = verdictV1(viewOf(m, feature, kind).cell);
            return (
              <button key={m.id} className={m.id === ai ? "on" : ""} onClick={() => { setAi(m.id); setRun(x => x + 1); }}>
                <Light verdict={mv} />
                <b>{AI[m.id]?.name ?? m.name}</b>
                <small>{otherLabel(m)}</small>
              </button>
            );
          })}
        </div>
      </div>

      {kind === "use" ? (
        <div className="q-flip">
          <div>
            <h3>반대로, <em>안 쓸 이유</em>는요?</h3>
            <p>AI가 ‘안 쓸 것 같다’고 한 답: <b>{nouseCell?.ai_episodes ?? 0} / {SCALE.perFeature}개</b></p>
          </div>
          <button className="q-go" onClick={() => startEval("nouse")}>안 쓸 이유 보기 →</button>
        </div>
      ) : (
        <div className="q-flip nouse">
          <div>
            <h3>AI는 <em>안 쓸 이유</em>를 거의 말하지 않았어요</h3>
            <p>최근 6개월 미사용 (같은 질문): 대학생 <b>43.9%</b> vs AI <b>5.1%</b></p>
          </div>
          <button className="q-go ghost" onClick={() => vt(() => { setKind("use"); setRun(x => x + 1); window.scrollTo({ top: 0 }); })}>← 쓸 이유 보기</button>
        </div>
      )}

      <div className="q-actions">
        <button className="q-go ghost" onClick={reset}>← 다른 기능 보기</button>
        <Link className="q-link" to={`/demo?feature=${feature}`}>자세한 비교 과정 →</Link>
      </div>
    </>
  );

  return (
    <div className="quick">
      <header className="q-top">
        <Link to="/" className="logo"><i />SimTrust</Link>
        <span className="q-tag">AI 가상 사용자 검증</span>
        <span className="real-pill" title="본실험 판정 결과 (12/2 계산, 결과 v1)">실제 실험 결과</span>
      </header>
      {err && <p className="err">{err}</p>}

      {phase === "ask" && (
        <section className="q-home q-min">
          <div className="q-min-text">
            <h1 style={{ viewTransitionName: "q-title" }}>AI 가상 사용자,<br /><em>믿어도 될까요?</em></h1>
            <ol className="q-flow-bar" aria-label="검증 흐름">
              <li><b>1</b>화면 입력</li>
              <li><b>2</b>AI {SCALE.personas}명 vs 대학생 {SCALE.humans}명</li>
              <li><b>3</b>신뢰도 신호등</li>
            </ol>
          </div>
          <label className={`q-plus q-plus-main${over ? " over" : ""}`} style={{ viewTransitionName: "shot-mine" }}
                 onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                 onDrop={e => { e.preventDefault(); setOver(false); uploadFile(e.dataTransfer.files?.[0]); }}>
            <input type="file" accept="image/*" disabled={!models} onChange={e => uploadFile(e.target.files?.[0])} />
            <span className="plus">+</span>
            <b>서비스 화면 캡처 올리기</b>
            <small>클릭 또는 드래그</small>
          </label>
          <div className="q-ex q-ex-tiny">
            <span>예시</span>
            {EXAMPLES.map(f => (
              <button key={f} onClick={() => { setMine(null); open(f); }} disabled={!models} aria-label={`예시: ${FEATURES.find(x => x.id === f).name}`}>
                <span className="q-ex-shot" style={{ viewTransitionName: `shot-${f}` }}><Shot service={SCREEN[f]} platform="web" feature={f} /></span>
                <small>{FEATURES.find(x => x.id === f).name}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {phase === "scan" && (
        <section className="q-ask">
          <h1 style={{ viewTransitionName: "q-title" }}>AI 가상 사용자, <em>믿어도 될까요?</em></h1>
          <div className={`q-upload s-${scan}`}>
            <div className="q-shot" style={{ viewTransitionName: shotName }}>
              {shotEl}
              {scan === "scan" && <i className="q-scanline" />}
            </div>
            <div className="q-detect">
              <p className="q-file">{mine ? mine.name : `${SERVICE_NAME[SCREEN[feature]]} 웹 · ${fname}`} <button onClick={reset}>다른 화면</button></p>
              <p className="q-reading">{scan === "scan" ? "화면을 읽는 중…" : "기능 확인 완료"}</p>
              <ul className="q-cues">
                {CUES[feature].map((c, i) => <li key={c} style={{ animationDelay: `${0.5 + i * 0.6}s` }}>✓ {c}</li>)}
              </ul>
              {scan === "found" && (
                <div className="q-found">
                  <div><b>{fname}</b> 기능이에요</div>
                </div>
              )}
            </div>
          </div>
          {scan === "found" && (
            <div className="q-question">
              <span className="q-bubble">“{fname}, <b>사람들이 쓸까?</b>”</span>
              <button className="q-go" onClick={() => startEval("use")}>검증 과정 보기 →</button>
            </div>
          )}
        </section>
      )}

      {phase === "eval" && model && (() => {
        const t = evalText(evBeat, model, feature, kind);
        const last = evBeat >= EVAL_LAST;
        return (
          <section className="q-eval">
            <div className="q-eval-head" key={evBeat}>
              <span className="q-eval-no">{fname} · {AI[ai].name} · {say.tag}</span>
              <h2 style={{ viewTransitionName: "q-title" }}>{t.h}</h2>
              <p>{t.p}</p>
            </div>
            <EvalScene beat={evBeat} model={model} feature={feature} kind={kind} shot={shotEl} shotName={shotName} />
            <div className="q-eval-foot">
              <div className="q-eval-dots" aria-hidden="true">{Array.from({ length: EVAL_LAST + 1 }, (_, i) => <i key={i} className={i <= evBeat ? "on" : ""} />)}</div>
              {last
                ? <button className="q-go" onClick={showResult}>결과 보기 →</button>
                : <button className="q-skip" onClick={nextBeat}>다음 →</button>}
            </div>
          </section>
        );
      })()}

      {phase === "result" && cell && (
        <section className="q-result r-big" key={`${run}-${ai}-${feature}-${kind}`}>
          <p className="r-f" style={{ viewTransitionName: "q-title" }}>
            {fname}
            {/* 칸 딱지와 올린 화면 딱지는 김민우 12/5 결과 머리(q-res-head)에서 가져옴 */}
            <span className={`k-${kind}`}>{kind === "use" ? "쓰는 이유 · 참고" : "안 쓰는 이유 · 본 판정"}</span>
            {mine && <span className="q-rh-mine">{mine.verified ? "검증 화면" : `${fname} 기준`}</span>}
          </p>
          <div className={`r-head c-${L.c}`}>
            <Light verdict={verdict} big />
            <h1><small>{head.top}</small>{head.big}</h1>
          </div>
          {thin && <p className="r-thin">{thin}</p>}
          <div className="r-cols">
            {[["both", "둘 다 말함", both], ["ai", "AI만 말함", aiOnly], ["hu", "AI가 놓침", humanOnly]].map(([k, lab, list], ci) => (
              <div key={k} className={`r-col ${k}`} style={{ animationDelay: `${0.5 + ci * 0.15}s` }}>
                <strong>{list.length}</strong>
                <b>{lab}</b>
                <div className="r-chips">
                  {list.slice(0, 3).map(r => <span key={r.code}>{r.name || r.code}</span>)}
                  {list.length > 3 && <span className="r-more-n">외 {list.length - 3}개</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="r-foot">
            <div className="r-strip" aria-label="다른 기능">
              {FEATURES.map(f => {
                const fv = verdictV1(viewOf(model, f.id, kind).cell);
                return (
                  <button key={f.id} className={f.id === feature ? "on" : ""} aria-pressed={f.id === feature} onClick={() => pickFeature(f.id)}>
                    <Light verdict={fv} /><span>{f.name}</span>
                  </button>
                );
              })}
            </div>
            <button className="q-go ghost" onClick={() => setMore(x => !x)} aria-expanded={more}>{more ? "접기" : "자세히"}</button>
            {kind === "use"
              ? <button className="q-go" onClick={() => startEval("nouse")}>안 쓰는 이유는? →</button>
              : <button className="q-go" onClick={startFind}>그래서 알게 된 것 →</button>}
          </div>

          {more && <div className="r-more">
          <div className="q-main">
            <div className="q-left">
              <div className={`q-verdict c-${L.c}`}>
                <Light verdict={verdict} big />
                {L.tag && <span className="q-vtag">{L.tag}</span>}
                <h2>{L.say}</h2>
                <p>{L.sub}</p>
              </div>
              {emptyMode === "no-ai" ? (
                <div className="q-scores">
                  <div>
                    <span>AI ‘{say.answer}’</span>
                    <strong>{cell.ai_episodes}<small>/{SCALE.perFeature}</small></strong>
                    <em>0%</em>
                  </div>
                  <div>
                    <span>AI가 놓친 대학생 이유</span>
                    <strong>{humanOnly.length}<small>가지</small></strong>
                    <em>{cell.n_humans}명 응답</em>
                  </div>
                </div>
              ) : emptyMode === "no-human" ? (
                <div className="q-scores">
                  <div>
                    <span>AI가 말한 이유</span>
                    <strong>{aiRows.length}<small>가지</small></strong>
                    <em>{cell.ai_episodes}/{SCALE.perFeature}번</em>
                  </div>
                  <div>
                    <span>대학생 자유 서술</span>
                    <strong>0<small>가지</small></strong>
                    <em>계속 씀 {cell.n_humans}명</em>
                  </div>
                </div>
              ) : emptyMode === "low-human-no-ai" || emptyMode === "low-human-preview" ? (
                <div className="q-scores">
                  <div className="q-min-gauge">
                    <span>최소 판정 인원</span>
                    <strong>{cell.n_humans}<small>/{SCALE.minHumans}명</small></strong>
                    <div className="q-dots5" aria-label={`최소 ${SCALE.minHumans}명 중 ${cell.n_humans}명`}>
                      {Array.from({ length: SCALE.minHumans }, (_, i) => <i key={i} className={i < cell.n_humans ? "on" : ""} />)}
                    </div>
                  </div>
                  <div>
                    <span>AI ‘{say.answer}’</span>
                    <strong>{cell.ai_episodes}<small>/{SCALE.perFeature}</small></strong>
                    <em>{((cell.ai_episodes / SCALE.perFeature) * 100).toFixed(1)}%</em>
                  </div>
                </div>
              ) : (
                <>
                  <div className="q-scores">
                    <div>
                      <span>AI 이유 중 맞힘</span>
                      <strong>{both.length}<small>/{aiRows.length}</small></strong>
                      <em>{pct(cell.precision)}%</em>
                    </div>
                    <div>
                      <span>대학생 이유 중 찾음</span>
                      <strong>{both.length}<small>/{humanN}</small></strong>
                      <em>{pct(cell.recall)}%</em>
                    </div>
                  </div>
                  <p className="q-rule">70%↑ <i className="dot green" />초록 · 50%↑ <i className="dot yellow" />노랑 · 미만 <i className="dot red" />빨강</p>
                  {kind === "nouse" && cell.ai_episodes <= 5 && (
                    <p className="q-caveat">AI 답 <b>{cell.ai_episodes}/{SCALE.perFeature}</b> 근거 · 2개 서비스(13명) 기준 <b>사람에게 물어볼 것</b></p>
                  )}
                </>
              )}
            </div>
            {emptyMode === "no-ai" || emptyMode === "no-human" || emptyMode === "low-human-no-ai" ? (
              <EmptyPanel mode={emptyMode} aiId={ai} aiName={AI[ai].name} fname={fname} cell={cell} aiOnly={aiOnly} humanOnly={humanOnly} />
            ) : emptyMode === "low-human-preview" ? (
              <div className="q-preview-wrap">
                <p className="q-preview-bar"><b>참고 미리보기</b> 대학생 {cell.n_humans}명 (최소 {SCALE.minHumans}명 미만 · 정식 판정 제외)</p>
                <Venn aiName={AI[ai].name} humans={cell.n_humans} both={both} aiOnly={aiOnly} humanOnly={humanOnly} />
              </div>
            ) : (
              <Venn aiName={AI[ai].name} humans={cell.n_humans} both={both} aiOnly={aiOnly} humanOnly={humanOnly} />
            )}
          </div>

          {details}
          </div>}
        </section>
      )}

      {phase === "find" && (
        <div className="f-wrap" key={findBeat} style={{ viewTransitionName: "f-scene" }}>
          <FindScene beat={findBeat} nNo={nNo} total={SCALE.perFeature * FEATURES.length} onUse={findBeat === FIND_LAST ? reset : null} />
          <div className="q-eval-foot">
            <button className="q-skip" onClick={() => findStep(-1)}>← 이전</button>
            <div className="q-eval-dots" aria-hidden="true">{Array.from({ length: FIND_LAST + 1 }, (_, i) => <i key={i} className={i <= findBeat ? "on" : ""} />)}</div>
            {findBeat < FIND_LAST ? <button className="q-skip" onClick={() => findStep(1)}>다음 →</button> : <span />}
          </div>
        </div>
      )}
    </div>
  );
}
