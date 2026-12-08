// 트랙 2: 자세히 보기(중간 과정 전용, #/demo)
// 앞뒤 입력/전체 결과는 트랙 1(직접 해 보기, #/)이 담당하므로, 여기서는 1장 묻기 → 2장 칩 만들기 → 3장 거름망만 집중해 보여 준다.
// "다음"(또는 → 키·스페이스) 한 번 = 박자 하나. 장이 바뀌면 그 장으로 스크롤한다.
// 주소: ?beat=N, ?go=ask|chip|sieve, ?feature=&kind= (3장 칸, 기본 공고 저장 · 쓸 이유), ?ai=, ?service=&platform=
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AskScene from "../components/AskScene.jsx";
import AllAnswers from "../components/AllAnswers.jsx";
import ChipStage from "../components/ChipStage.jsx";
import ReasonBook from "../components/ReasonBook.jsx";
import SieveStage from "../components/SieveStage.jsx";
import ModelBench from "../components/ModelBench.jsx";
import { CellPicker, More, PageHead } from "../components/ui.jsx";
import { FEATURES, KINDS, POOLED, cellOf, reasonsOf } from "../lib/data.js";
import { reduceMotion } from "../lib/motion.js";
import { useCellParams } from "../lib/params.js";
import { SCALE, loadMain } from "../lib/results.js";
import { BEATS, CHAPTERS, firstBeat, lastBeat, localOf } from "../lib/steps.js";
import { STORY_FEATURE, STORY_KIND, STORY_MODEL, getStory } from "../lib/story.js";

// 3장 거름망 장면을 어느 단계까지 걸릴지 (장 안 박자 → SieveStage 단계 0~6). 박자 4 = 판정 도장
const SIEVE_UPTO = [0, 2, 5, 6, 6];

// 장마다 박자별 제목과 한 줄 설명
function chapterText(ch, k, x) {
  const T = {
    ask: [
      { title: `${x.story}에게 ${x.name} 화면을 보여 주고 물어봐요`, sub: "진짜 대학생에게 한 설문과 똑같은 질문이에요." },
      { title: `${x.story}가 답했어요`, sub: "답은 이렇게 글로 와요. 여기서 이유만 골라내야 사람 답과 견줄 수 있어요." },
    ],
    chip: [
      { title: "답에서 이유인 부분만 칠해요", sub: "\"왜 쓸 것 같은지\"에 해당하는 말만 골라요." },
      { title: "칠한 부분을 떼어 내면 이유 칩이 돼요", sub: "답 하나에서 이유 칩 두 개가 나왔어요." },
      { title: "말은 달라도 뜻이 같으면 같은 이름표를 붙여요", sub: `두 칩 모두 이름표는 '${x.n1}'. 이름표는 두 사람이 따로 붙여요.` },
      { title: "다른 답도 똑같이 해요", sub: `"${x.p2}" → '${x.n2}'. 다른 이유면 다른 이름표가 붙어요.` },
      { title: `답 ${x.episodes}개를 전부 이렇게 하면, 자주 나온 이유일수록 칩이 커져요`, sub: "이제 이 칩들을 진짜 대학생 답과 견줘요." },
    ],
    sieve: [
      { title: "진짜 대학생 답으로 걸러요", sub: `아래 구멍 = 대학생 ${x.humans}명이 말한 이유예요. 구멍을 지나가면 사람도 한 말이에요.` },
      { title: "대학생도 말한 이유는 구멍을 통과해요", sub: "" },
      { title: "대학생이 안 말한 이유는 걸러져요", sub: "AI만 말한 이유예요. 답 3개 중 1개 넘게 나온 것만 사람에게 확인할 후보로 남겨요." },
      { title: "대학생은 말했는데 AI가 놓친 이유도 있어요", sub: "" },
      { title: `그래서, ${x.model} 말을 믿어도 될까요?`, sub: `위 버튼으로 ${x.others}도 걸러 볼 수 있어요.` },
    ],
    models: [
      {
        title: "같은 40명, 모델만 바꾸니 답이 갈렸어요",
        sub: "본실험 모델(gpt-5-mini)과 같은 가상 대학생 40명으로 Gemini·Claude까지 함께 돌려 본 탐색 비교예요.",
      },
    ],
  };
  return T[ch]?.[Math.max(k, 0)];
}

export default function Demo() {
  const raw = useCellParams();
  const [sp, setSp] = useSearchParams();
  const params = { ...raw, feature: sp.has("feature") ? raw.feature : STORY_FEATURE, kind: sp.has("kind") ? raw.kind : STORY_KIND };
  const [models, setModels] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { loadMain().then(setModels, e => setErr(e.message)); }, []);

  const [beat, setBeat] = useState(() => {
    const n = Number(sp.get("beat")), go = sp.get("go");
    if (Number.isInteger(n) && n > 0) return Math.min(n, BEATS.length - 1);
    if (go === "sieve" || go === "result") return lastBeat("sieve");
    if (CHAPTERS.some(c => c.id === go)) return firstBeat(go);
    return 0;
  });
  const beatParam = sp.get("beat"), goParam = sp.get("go");
  const prevNav = useRef(`${beatParam ?? ""}|${goParam ?? ""}`);
  useEffect(() => {
    const k = `${beatParam ?? ""}|${goParam ?? ""}`;
    if (k === prevNav.current) return undefined;
    prevNav.current = k;
    const n = Number(beatParam);
    let target = 0;
    if (beatParam !== null && Number.isInteger(n) && n >= 0) target = Math.min(n, BEATS.length - 1);
    else if (goParam === "sieve" || goParam === "result") target = lastBeat("sieve");
    else if (CHAPTERS.some(c => c.id === goParam)) target = firstBeat(goParam);
    const id = requestAnimationFrame(() => setBeat(target));
    return () => cancelAnimationFrame(id);
  }, [beatParam, goParam]);
  const ch = BEATS[beat].ch;
  const chIdx = CHAPTERS.findIndex(c => c.id === ch);
  const secs = useRef({});

  const prevCh = useRef(beat > 0 ? null : ch);
  useEffect(() => {
    if (prevCh.current === ch) return;
    prevCh.current = ch;
    secs.current[ch]?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
  }, [ch]);

  const next = () => setBeat(b => Math.min(b + 1, BEATS.length - 1));
  const prev = () => setBeat(b => Math.max(b - 1, 0));
  useEffect(() => {
    const onKey = e => {
      if (e.target.closest?.("input, textarea, select")) return;
      const onButton = e.target.closest?.("button, summary, a");
      if (e.key === "ArrowRight" || (e.key === " " && !onButton)) { e.preventDefault(); setBeat(b => Math.min(b + 1, BEATS.length - 1)); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setBeat(b => Math.max(b - 1, 0)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pickId = models?.some(m => m.id === sp.get("ai")) ? sp.get("ai") : STORY_MODEL;
  const setPick = id => { const n = new URLSearchParams(sp); n.set("ai", id); setSp(n, { replace: true }); };

  const story = getStory();
  const storyM = models?.find(m => m.id === STORY_MODEL);
  const storyRows = storyM ? reasonsOf(storyM, POOLED, story.feature, STORY_KIND) : null;
  const nameOf = code => storyRows?.find(r => r.code === code)?.name ?? code;
  const quoteRow = storyRows?.find(r => r.type === "ai_reason" && r.code === story.quoteCode);
  const [p1, , p2] = story.pieces;
  const pickM = models?.find(m => m.id === pickId);
  const sieveCell = pickM ? cellOf(pickM, POOLED, params.feature, params.kind) : null;
  const label = k => ({ feature: FEATURES, kind: KINDS })[k].find(x => x.id === params[k]).name;
  const ctx = {
    episodes: quoteRow?.ai_episodes ?? SCALE.perFeature,
    humans: sieveCell?.n_humans ?? "",
    model: pickM?.name ?? "",
    others: (models ?? []).filter(m => m.id !== pickId).map(m => m.name).join("·"),
    story: storyM?.name ?? "가상 대학생 AI",
    name: story.name,
    n1: nameOf(p1.code),
    p2: p2.t,
    n2: nameOf(p2.code),
  };
  const local = id => localOf(beat, id);
  const chapState = i => (i < chIdx ? "past" : i === chIdx ? "now" : "future");

  const sec = (c, body) => {
    const t = chapterText(c.id, local(c.id), ctx);
    return (
      <section ref={el => { secs.current[c.id] = el; }} className={`chap ch-${c.id} ${chapState(CHAPTERS.indexOf(c))}`} aria-label={`${c.name}`}>
        {t && (
          <div className="chead">
            <span className="cno">{c.no} · {c.name}</span>
            <h2 key={t.title}>{t.title}</h2>
            {t.sub && <p key={t.sub}>{t.sub}</p>}
          </div>
        )}
        {body}
      </section>
    );
  };
  const byId = Object.fromEntries(CHAPTERS.map(c => [c.id, c]));

  return (
    <div className="page demo">
      <PageHead title="어떻게 걸러서 판정할까요?"
                sub="AI의 긴 답변에서 이유를 뽑아 진짜 대학생 답과 대조하고, 다른 모델과도 비교해 보는 4단계 과정이에요." />
      {err && <p className="err">{err}</p>}

      {sec(byId.ask, <>
        <div className="svc-toggle"><CellPicker params={params} only={["service", "platform"]} /></div>
        <AskScene step={local("ask")} story={story} service={params.service} platform={params.platform} model={storyM} />
        <More label="질문과 AI 셋 답 보기"><AllAnswers models={models} /></More>
      </>)}

      {sec(byId.chip, <>
        <ChipStage step={local("chip")} story={story} rows={storyRows} modelName={storyM?.name ?? "가상 대학생 AI"} />
        <More label="이름표와 두 사람 판정 보기"><ReasonBook rows={storyRows} /></More>
      </>)}

      {sec(byId.sieve, models && (
        <>
          {(params.feature !== STORY_FEATURE || params.kind !== STORY_KIND) && (
            <p className="demo-cell-note">
              위 1~2장은 대표 예시(공고 저장 · 쓸 이유)로 과정을 설명하고, 아래 3장은 선택한 칸(<b>{label("feature")} · {label("kind")}</b>)을 걸러 보여 줘요.
            </p>
          )}
          <div className="other-cell"><span>다른 기능·질문도 걸러 볼 수 있어요</span><CellPicker params={params} only={["feature", "kind"]} /></div>
          <SieveStage models={models} params={params} pick={pickId} onPick={setPick}
                      upto={SIEVE_UPTO[local("sieve")] ?? -1} stamp={local("sieve") >= 4} cellLabel={`${label("feature")} ${label("kind")}`} />
          <More label="판정 규칙 자세히 보기">
            <p>두 비율이 <b>모두 70% 이상이면 믿고 써도 됨</b>, 모두 50% 이상이면 참고용, 아니면 사람에게 물어볼 것이에요. 막대의 눈금 두 개가 50%와 70%예요.</p>
            <p>비교 대상은 최근 6개월 안에 공고 서비스를 써 본 대학생 {SCALE.humans}명이에요 (서비스는 합쳐서 봐요). 칸에 대학생이 {SCALE.minHumans}명보다 적으면 자료 부족, AI가 그 이유를 하나도 안 말했으면 계산 불가예요.
              대학생은 안 말했지만 AI 답의 1/3 이상에서 나온 이유는 버리지 않고 <b>사람에게 확인할 후보</b>로 남겨요 (판정 점수에는 안 넣어요).</p>
            <p>쓸 이유는 참고로만 봐요. 미리 정한 본 판정은 안 쓸 이유인데, AI 셋이 거의 다 쓰겠다고 해서 대부분 판정할 수 없었어요.</p>
            <p className="basis">판정 규칙 fixed_70 (configs/rules.v1.json, 결과를 보기 전에 동결) · 결과 v1</p>
          </More>
        </>
      ))}

      {sec(byId.models, (
        <>
          <ModelBench embedded />
          <div className="result-foot demo-models-foot">
            <p className="demo-models-note">
              탐색 비교 결과예요. 화면 없이 물었을 땐 Gemini·Claude가 실제 대학생의 미사용 비율(43.9%)을 재현했지만, 화면을 보여 주면 세 모델 모두 ‘쓸 것 같다’ 쪽으로 쏠렸어요.
            </p>
            <Link className="btn pri lg" to="/map">전체 결과 지도 보기 →</Link>
          </div>
        </>
      ))}

      <nav className="ctrl" aria-label="시연 진행">
        <button className="cprev" onClick={prev} disabled={beat === 0} aria-label="이전">←</button>
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id} className={chapState(i)}>
              <button onClick={() => setBeat(firstBeat(c.id))}><b>{c.no}</b>{c.name}</button>
            </li>
          ))}
        </ol>
        {BEATS[beat].next
          ? <button className="cnext" onClick={next}>다음: {BEATS[beat].next} →</button>
          : <Link className="cnext" to="/map">전체 결과 지도 보기 →</Link>}
      </nav>
    </div>
  );
}
