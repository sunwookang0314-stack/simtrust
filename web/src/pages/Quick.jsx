// 트랙 1: 기본 시연용 — 직접 해 보기 (#/)
// 1(ask: 4개 실측 화면 고르기) → 2(scan: 라이브 화면 스캔) → 3(ai_ans: ① 질문 · ② AI 응답 분포)
// → 4(result: ③ 선택한 기능의 상세 판정 리포트: 도넛 게이지 · 이유 비율 대조 · AI 조건 3종 비교 · 사용/미사용 편향)
// 세부 거름망·코딩 과정은 트랙 2(판정 과정, #/demo), 전체 4기능 종합 지도는 #/map, 새 분야 적용은 트랙 3(#/extend)으로 나눈다.
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import Gnb from "../components/Gnb.jsx";
import Shot from "../components/Shot.jsx";
import { ClaudeIcon, GeminiIcon, OpenAiIcon, SimTrustIcon, UserIcon } from "../components/BrandIcons.jsx";
import { POOLED, cellOf, reasonsOf } from "../lib/data.js";
import { SCALE, loadDomains, loadDomainData } from "../lib/results.js";
import { reduceMotion } from "../lib/motion.js";
import { VERDICT_STYLE, pct, verdictKey, verdictV1 } from "../lib/verdict.js";

const vt = fn => {
  if (!document.startViewTransition || reduceMotion()) return fn();
  document.startViewTransition(() => flushSync(fn));
};

function useCountUp(target, duration = 650, runKey = 0) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target == null) return undefined;
    const end = Math.round(target);
    if (reduceMotion() || end <= 0) {
      const id = requestAnimationFrame(() => setVal(end));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = now => {
      const p = Math.min(1, (now - t0) / duration);
      setVal(Math.round(end * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, runKey]);
  return target == null ? null : val;
}

function verdictCopy(verdict, subjectLabel = "대학생", minHumans = 5) {
  switch (verdict) {
    case "믿고 써도 됨":
      return {
        c: "green",
        title: "이 AI 답은 믿고 써도 돼요",
        badge: "믿고 써도 됨",
        act: `AI가 말한 이유와 실제 ${subjectLabel} 답이 충분히 겹쳐요. 빠른 의사결정에 활용해도 됩니다.`,
      };
    case "참고용":
      return {
        c: "yellow",
        title: "초안 참고용, 핵심은 확인 필요",
        badge: "참고용",
        act: "절반 넘게 맞지만 놓치거나 지어낸 이유도 있어요. 핵심 결정 전엔 실제 사용자에게 확인하세요.",
      };
    case "사람에게 물어볼 것":
      return {
        c: "red",
        title: "실제 사용자 확인이 필요해요",
        badge: "사람에게 물어볼 것",
        act: `AI가 댄 이유와 실제 ${subjectLabel} 응답의 차이가 큽니다. 이 영역은 AI 결과만 쓰기보다 실제 사용자에게 직접 확인하는 편이 안전해요.`,
      };
    case "자료 부족":
      return {
        c: "off",
        title: "판정 보류 · 사람 답이 아직 적어요",
        badge: "자료 부족",
        act: `정식 판정 기준(${subjectLabel} ${minHumans}명 이상)에 못 미쳐 보류했어요. 실제 사용자 답을 더 모아야 합니다.`,
      };
    case "계산 불가":
      return {
        c: "off",
        title: "판정 불가 · 사람에게 직접 물으세요",
        badge: "계산 불가",
        act: "비교할 근거가 부족해 AI 답의 신뢰도를 보증할 수 없어요.",
      };
    default:
      return null;
  }
}

const STEPS = [
  { id: "scan", no: 1, label: "화면 스캔" },
  { id: "ai_ans", no: 2, label: "AI 답 확인" },
  { id: "result", no: 3, label: "판정 결과" },
];
const STAGE_ORDER = STEPS.map(s => s.id);

const viewOf = (m, feature, kind) => ({ cell: cellOf(m, POOLED, feature, kind), rows: reasonsOf(m, POOLED, feature, kind) });
const verdictOf = c => c?.verdict || verdictV1(c);
const judged = c => (VERDICT_STYLE[verdictOf(c)]?.rank ?? 9) < 3;

function condWhy(c, kind, scale = SCALE, subjectLabel = "대학생") {
  if (!c) return "결과 없음";
  const v = verdictOf(c);
  if (v === "자료 부족") return `${subjectLabel} ${c.n_humans}명뿐 (최소 ${scale.minHumans}명 미만)`;
  if (v === "계산 불가") {
    if (!c.ai_episodes) return kind === "nouse" ? `AI ‘안 쓴다’ 0/${scale.perFeature}` : `AI 응답 0/${scale.perFeature}`;
    if (Number(c.human_codes) === 0) return `${subjectLabel} ${c.n_humans}명 · 서술 0건`;
  }
  return v ?? "-";
}

function condInsight(models, feature, kind, fname) {
  if (!models?.length) return "";
  const items = models.map(m => {
    const c = cellOf(m, POOLED, feature, kind);
    return { m, c, v: verdictOf(c), ok: judged(c) };
  });
  const okItems = items.filter(x => x.ok);
  if (okItems.length === 0) return `이 질문에서는 AI 조건 ${models.length}종 모두 비교 근거가 부족해 정식 판정이 나지 않았어요.`;
  if (okItems.length < items.length) {
    const names = okItems.map(x => `‘${x.m.name}’`).join("·");
    return kind === "nouse" && okItems.length === 1
      ? `AI 조건 ${models.length}종 중 ${names}만 ‘안 쓸 것 같다’ 반응을 내 판정까지 갔어요.`
      : `AI 조건 ${models.length}종 중 ${names}만 비교 근거가 남아 정식 판정까지 갔어요.`;
  }
  const uniq = new Set(okItems.map(x => x.v));
  if (uniq.size === 1) {
    return `페르소나를 주어도 ‘${fname}’ 판정은 AI ${models.length}종 모두 ‘${okItems[0].v}’으로 같았어요.`;
  }
  return `이 기능에서는 조건에 따라 판정이 갈렸어요. 행을 눌러 다른 AI 결과도 비교해 보세요.`;
}

/** 도넛 게이지 SVG (맞음/찾음 % 시각화) */
function ScoreRing({ value }) {
  const r = 21;
  const circ = 2 * Math.PI * r;
  const clamped = value == null ? 0 : Math.max(0, Math.min(100, value));
  const offset = circ * (1 - clamped / 100);
  const stroke = value == null ? "var(--g300)" : value >= 70 ? "var(--go)" : value >= 50 ? "var(--wait)" : "var(--stop)";
  return (
    <svg className="rv-ring" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
      <circle className="rv-ring-bg" cx="27" cy="27" r={r} fill="none" strokeWidth="5" />
      <circle
        className="rv-ring-fg"
        cx="27"
        cy="27"
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 27 27)"
      />
    </svg>
  );
}

/** 상단 3단계 진행 표시 */
function StepBar({ stage, onGo }) {
  const curIdx = STAGE_ORDER.indexOf(stage);
  return (
    <ol className="q-stepper" aria-label="진행 단계">
      {STEPS.map((s, idx) => {
        const done = idx < curIdx;
        const active = s.id === stage;
        const clickable = s.id !== "scan" && !active;
        return (
          <li key={s.id} className={`${active ? "on" : ""}${done ? " done" : ""}`}>
            <button type="button" disabled={!clickable} onClick={() => clickable && onGo(s.id)}>
              <b>{done ? "✓" : s.no}</b>
              <span>{s.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function Quick() {
  const [domains, setDomains] = useState([]);
  const [domainId, setDomainId] = useState(null);
  const [models, setModels] = useState(null);
  const [err, setErr] = useState(null);
  const [feature, setFeature] = useState(null);
  const [ai, setAi] = useState("c2");
  const [run, setRun] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadDomains().then(cfg => {
      if (cancelled) return;
      const list = cfg.domains ?? [];
      setDomains(list);
      setDomainId(cfg.defaultDomain ?? list[0]?.id ?? null);
    }, e => {
      if (!cancelled) setErr(e.message);
    });
    return () => { cancelled = true; };
  }, []);

  const domain = domains.find(d => d.id === domainId) ?? domains[0] ?? null;
  const domainFeatures = domain?.features ?? [];
  const domainScale = domain?.scale ?? SCALE;
  const subjectLabel = domain?.subjectLabel ?? "대학생";
  const aiLabel = domain?.aiLabel ?? "가상 대학생 AI";

  useEffect(() => {
    if (!domain) return undefined;
    let cancelled = false;
    loadDomainData(domain).then(
      ms => { if (!cancelled) setModels(ms); },
      e => { if (!cancelled) setErr(e.message); },
    );
    return () => { cancelled = true; };
  }, [domain]);

  // ask(등록 분야 화면 고르기) → scan(화면 스캔) → ai_ans(① 질문 · ② AI 응답 분포) → result(③ 이 기능 상세 판정 리포트)
  const [stage, setStage] = useState("ask");
  const [scanStep, setScanStep] = useState(0);
  const [kind, setKind] = useState("use");
  const [showCharts, setShowCharts] = useState(false);

  const curFeat = domainFeatures.find(f => f.id === feature) ?? null;
  const fname = curFeat?.name ?? "";
  const curCues = curFeat?.cues ?? [];
  const curService = curFeat?.service ?? "linkareer";
  const curPlatform = curFeat?.platform ?? "web";
  const curImage = curFeat?.image;
  const curScreenLabel = curFeat?.screenLabel ?? domain?.screenLabel ?? "링커리어 웹";

  useEffect(() => {
    if (stage !== "scan" || !feature) return undefined;
    const t1 = setTimeout(() => setScanStep(1), 380);
    const t2 = setTimeout(() => setScanStep(2), 820);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [stage, feature]);

  const selectDomain = id => {
    if (id === domainId) return;
    vt(() => {
      setDomainId(id);
      setFeature(null);
      setAi("c2");
      setStage("ask");
      setScanStep(0);
      setKind("use");
      setShowCharts(false);
      setModels(null);
    });
  };

  const openFeature = f => vt(() => {
    setFeature(f);
    setAi("c2");
    setKind("use");
    setShowCharts(false);
    setScanStep(0);
    setRun(x => x + 1);
    setStage(reduceMotion() ? "ai_ans" : "scan");
    window.scrollTo({ top: 0 });
  });

  const skipScan = () => vt(() => {
    setStage("ai_ans");
    setRun(x => x + 1);
    window.scrollTo({ top: 0 });
  });

  const goResult = (resetKind = false) => vt(() => {
    if (resetKind) setKind("use");
    setShowCharts(false);
    setStage("result");
    setRun(x => x + 1);
    window.scrollTo({ top: 0 });
  });

  const switchKind = k => {
    if (k === kind) return;
    vt(() => {
      setKind(k);
      setRun(x => x + 1);
      window.scrollTo({ top: 0 });
    });
  };

  const reset = () => vt(() => {
    setFeature(null);
    setAi("c2");
    setStage("ask");
    setScanStep(0);
    setKind("use");
    setShowCharts(false);
    window.scrollTo({ top: 0 });
  });

  const handleStepGo = id => {
    if (id === "ai_ans" && feature) skipScan();
    else if (id === "result" && feature) goResult(false);
  };

  useEffect(() => {
    const onKey = e => {
      if (e.target.closest?.("input, textarea, select")) return;
      const go = e.key === "ArrowRight" || (e.key === "Enter" && !e.target.closest?.("button, summary, a"));
      if (go && stage === "scan") { e.preventDefault(); skipScan(); }
      else if (go && stage === "ai_ans") { e.preventDefault(); goResult(true); }
      else if (e.key === "ArrowLeft" && stage === "result") {
        e.preventDefault();
        vt(() => { setStage("ai_ans"); setRun(x => x + 1); window.scrollTo({ top: 0 }); });
      } else if (e.key === "ArrowLeft" && (stage === "ai_ans" || stage === "scan")) {
        e.preventDefault();
        reset();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const model = models?.find(m => m.id === ai) ?? models?.[models.length - 1] ?? null;
  const { cell = null, rows = [] } = model && feature ? viewOf(model, feature, kind) : {};
  const useCell = model && feature ? cellOf(model, POOLED, feature, "use") : null;
  const nouseCell = model && feature ? cellOf(model, POOLED, feature, "nouse") : null;

  const byCount = (a, b) => b.ai_episodes_with_code - a.ai_episodes_with_code || b.human_count - a.human_count;
  const aiRows = rows.filter(r => r.type === "ai_reason");
  const both = aiRows.filter(r => r.passed === "Y").sort(byCount);
  const aiOnly = aiRows.filter(r => r.passed !== "Y").sort(byCount);
  const humanOnly = rows.filter(r => r.type === "missed").sort((a, b) => b.human_count - a.human_count);
  const humanN = both.length + humanOnly.length;
  const verdict = verdictOf(cell);
  const vCopy = verdictCopy(verdict, subjectLabel, domainScale.minHumans);

  const emptyMode = !cell ? null
    : verdict === "계산 불가" ? (aiRows.length === 0 ? "no-ai" : "no-human")
      : verdict === "자료 부족" ? (aiRows.length === 0 ? "low-human-no-ai" : "low-human-preview")
        : null;
  const hasRealScores = !!cell && !emptyMode && !!vCopy;
  const showScores = hasRealScores || emptyMode === "low-human-preview";

  const hero = emptyMode === "no-ai"
    ? {
      c: "bias",
      badge: "판정 불가 · 긍정 편향",
      title: "AI가 ‘안 쓴다’고 말하지 않았어요",
      act: `${domainScale.perFeature}번 중 단 한 번도 ‘안 쓸 것 같다’고 답하지 않아 비교할 이유가 없어요. 안 쓰는 이유는 실제 사용자에게 직접 확인하는 편이 안전해요.`,
    }
    : emptyMode === "no-human"
      ? {
        c: "off",
        badge: `판정 불가 · ${subjectLabel} 서술 없음`,
        title: `비교할 ${subjectLabel} 서술이 없어요`,
        act: `이 기능을 쓴 ${subjectLabel} ${cell?.n_humans ?? 0}명이 쓰는 이유를 따로 적지 않아 정식 판정을 보류했어요. 위 ‘왜 안 쓸까?’ 검증 탭에서 ${subjectLabel} ${nouseCell?.n_humans ?? 0}명과 비교한 결과를 바로 확인할 수 있어요.`,
      }
      : emptyMode === "low-human-no-ai"
        ? {
          c: "bias",
          badge: `자료 부족 (${cell?.n_humans ?? 0}/${domainScale.minHumans}명) · AI 0번`,
          title: "사람도 적고, AI도 ‘안 쓴다’를 안 말했어요",
          act: `${subjectLabel} 응답이 ${domainScale.minHumans}명 미만이고 AI도 ‘안 쓸 것 같다’고 답하지 않았어요. 실제 사용자 조사가 필요해요.`,
        }
        : emptyMode === "low-human-preview"
          ? {
            c: "off",
            badge: `판정 보류 · ${subjectLabel} ${cell?.n_humans ?? 0}/${domainScale.minHumans}명`,
            title: `${subjectLabel} 응답이 적어 판정을 보류해요`,
            act: `정식 판정엔 최소 ${domainScale.minHumans}명의 실제 사용자 답이 필요해요. 아래 비교표는 참고용입니다.`,
          }
          : (vCopy ?? verdictCopy("계산 불가", subjectLabel, domainScale.minHumans));

  const nSaid = cell?.ai_episodes ?? 0;
  const useSaid = useCell?.ai_episodes ?? 0;
  const nouseSaid = nouseCell?.ai_episodes ?? 0;
  const useRatio = Math.round((useSaid / domainScale.perFeature) * 100);
  const nouseRatio = Math.round((nouseSaid / domainScale.perFeature) * 100);

  const precVal = showScores && cell?.precision != null ? pct(cell.precision) : null;
  const recVal = showScores && cell?.recall != null ? pct(cell.recall) : null;

  const countUse = useCountUp(stage === "ai_ans" && useCell ? useSaid : null, 600, `${run}-${ai}-${feature}-use`);
  const countNouse = useCountUp(stage === "ai_ans" && nouseCell ? nouseSaid : null, 600, `${run}-${ai}-${feature}-nouse`);
  const countPrec = useCountUp(stage === "result" ? precVal : null, 650, `${run}-${ai}-${feature}-${kind}-p`);
  const countRec = useCountUp(stage === "result" ? recVal : null, 720, `${run}-${ai}-${feature}-${kind}-r`);

  const thin = hasRealScores && nSaid > 0 && nSaid < 10
    ? `단, AI 답 ${nSaid}/${domainScale.perFeature}개 근거 (조건 변경 시 대부분 ‘사람에게 물어볼 것’으로 바뀜)`
    : "";

  const boardRows = [...both.map(r => ["both", r]), ...aiOnly.map(r => ["ai", r]), ...humanOnly.map(r => ["hu", r])];

  // 해당 기능의 실제 대학생 사용 vs 미사용 (참고)
  const huUseN = useCell?.n_humans ?? 0;
  const huNoN = nouseCell?.n_humans ?? 0;
  const huTotN = huUseN + huNoN;
  const huUsePct = huTotN > 0 ? Math.round((huUseN / huTotN) * 100) : 0;
  const huNoPct = huTotN > 0 ? 100 - huUsePct : 0;

  return (
    <>
      <Gnb
        onHome={stage !== "ask" ? reset : undefined}
        right={domain?.isExample
          ? <span className="real-pill example" title="가짜 설문·가짜 AI 답으로 파이프라인 동작만 확인한 예시입니다">가짜 예시 (파이프라인 시연)</span>
          : <span className="real-pill" title="본실험 판정 결과 (12/2 계산, 결과 v1)">실제 실험 결과</span>}
      />
      <div className="quick">
        {err && <p className="err">{err}</p>}

        {stage !== "ask" && <StepBar stage={stage} onGo={handleStepGo} />}

        {stage === "ask" && (
          <section className="q-home q-min">
            <div className="q-min-text">
              <h1 style={{ viewTransitionName: "q-title" }}>AI 가상 사용자,<br /><em>믿어도 될까요?</em></h1>
              <p className="q-subline">
                {domain
                  ? `${domain.name}(${domain.servicesLabel})에서 ${aiLabel} ${domainScale.personas}명에게 실제로 보여 준 ${domainFeatures.length}개 화면이에요. 화면을 고르면 AI의 답변과 실제 ${subjectLabel} 기준 판정을 단계별로 확인할 수 있어요.`
                  : "실제 실험 화면을 불러오고 있어요."}
              </p>
              <div className="q-brand-strip" aria-label="검증 대상 AI 및 검증 도구">
                <span className="q-brand-chip"><OpenAiIcon size={16} />ChatGPT</span>
                <span className="q-brand-chip"><ClaudeIcon size={16} />Claude</span>
                <span className="q-brand-chip"><GeminiIcon size={16} />Gemini</span>
                <span className="q-brand-arrow" aria-hidden="true">→</span>
                <span className="q-brand-chip st"><SimTrustIcon size={16} />SimTrust 검증</span>
              </div>
              <ol className="q-flow-bar" aria-label="검증 흐름">
                <li><b>1</b>화면 고르기</li>
                <li><b>2</b>화면 스캔</li>
                <li><b>3</b>AI 답 확인</li>
                <li><b>4</b>판정 결과</li>
              </ol>
            </div>

            <div className="q-domain-bar" role="region" aria-label="검증 분야 선택">
              <span className="q-domain-label">검증 분야</span>
              <div className="q-domain-tabs" role="tablist" aria-label="등록된 분야">
                {domains.map(d => {
                  const active = d.id === domain?.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`q-dtab${active ? " on" : ""}`}
                      onClick={() => selectDomain(d.id)}
                    >
                      <span className="q-dtab-dot" aria-hidden="true" />
                      <b>{d.name}</b>
                      <small>{d.servicesLabel} · 기능 {d.features.length}개 · {d.subjectLabel} {d.scale.humans}명</small>
                    </button>
                  );
                })}
                <Link className="q-dtab add" to="/extend">
                  <b>+ 내 분야 추가하기</b>
                  <small>PR로 분야 보태기 →</small>
                </Link>
              </div>
            </div>

            <div className="q-real-grid" aria-label="검증 대상 화면 목록">
              {domainFeatures.map(feat => (
                <button type="button" key={feat.id} className="q-rcard" onClick={() => openFeature(feat.id)} disabled={!models}>
                  <div className="q-rcard-shot" style={{ viewTransitionName: `shot-${feat.id}` }}>
                    <Shot service={feat.service} platform={feat.platform ?? "web"} feature={feat.id} image={feat.image} featureName={feat.name} cues={feat.cues} />
                  </div>
                  <div className="q-rcard-body">
                    <div className="q-rcard-top">
                      <b>{feat.name}</b>
                      <span>{feat.screenLabel ?? domain?.screenLabel ?? "링커리어 웹"}</span>
                    </div>
                    <p className="q-rcard-cues">{(feat.cues ?? []).join(" · ")}</p>
                    <span className="q-rcard-cta">화면 스캔하고 검증하기 →</span>
                  </div>
                </button>
              ))}
            </div>

            <p className="q-honest-foot">
              새 분야 데이터를 PR로 보내 domains.json에 등록하면 위 분야 목록에 바로 추가돼요.{" "}
              <Link to="/extend">오픈소스 파이프라인으로 적용하기 →</Link>
            </p>
          </section>
        )}

        {stage === "scan" && feature && (
          <section className="q-scan-stage" key={`scan-${run}-${feature}`}>
            <div className={`q-scan-frame${scanStep >= 2 ? " done" : ""}`} style={{ viewTransitionName: `shot-${feature}` }}>
              <Shot service={curService} platform={curPlatform} feature={feature} image={curImage} featureName={fname} cues={curCues} />
              {scanStep < 2 && <div className="q-scanline" aria-hidden="true" />}
              <span className={`q-scan-pill${scanStep >= 2 ? " ok" : ""}`}>
                {scanStep >= 2 ? "✓ 기능 확인 완료" : "화면 스캔 중"}
              </span>
            </div>

            <div className="q-scan-info">
              <span className="rv-dstep">{domain?.isExample ? "가짜 예시 화면 분석" : "본실험 화면 분석"} · {curScreenLabel}</span>
              <h1 style={{ viewTransitionName: "q-title" }}>
                {scanStep < 2 ? `‘${fname}’ 화면을 읽고 있어요` : `‘${fname}’ 기능 확인 완료`}
              </h1>
              <p className="q-scan-sub">
                {aiLabel} {domainScale.personas}명에게 보여 준 화면에서 검증 대상 UI 요소를 짚어내고 있어요.
              </p>

              <ul className="q-scan-cues" aria-label="확인된 화면 요소">
                {curCues.map((cue, idx) => (
                  <li key={cue} className={scanStep >= idx + 1 ? "on" : ""}>
                    <b>{scanStep >= idx + 1 ? "✓" : "·"}</b>
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>

              <div className={`q-scan-ok${scanStep >= 2 ? " on" : ""}`}>
                <b>{fname}</b>
                <span>{aiLabel} {domainScale.personas}명({domainScale.perFeature}답)의 실제 응답 준비가 끝났어요</span>
              </div>

              <div className="q-scan-acts">
                <button type="button" className="q-go ghost" onClick={reset}>← 다른 화면</button>
                <button type="button" className="q-go" onClick={skipScan}>
                  {scanStep >= 2 ? "AI 답 확인하기 →" : "바로 보기 →"}
                </button>
              </div>
            </div>
          </section>
        )}

        {stage === "ai_ans" && useCell && (
          <section className="q-result rv-page rv-ask-page" key={`ask-${run}-${ai}-${feature}`}>
            <div className="rv-top">
              <div className="rv-feat">
                <div className="rv-mini-shot" style={{ viewTransitionName: `shot-${feature}` }}>
                  <Shot service={curService} platform={curPlatform} feature={feature} image={curImage} featureName={fname} cues={curCues} />
                </div>
                <b style={{ viewTransitionName: "q-title" }}>{fname}</b>
              </div>
            </div>

            <div className="rv-ask-stage">
              <div className="rv-dcol ask">
                <span className="rv-dstep">STEP 1 · 질문</span>
                <h3 className="rv-card-h">AI에게 물은 질문</h3>
                <p className="rv-quote">{`“이 화면의 ‘${fname}’ 기능, 쓸 것 같나요? 안 쓸 것 같나요? 그 이유는요?”`}</p>
                <div className="rv-ask-shot">
                  <Shot service={curService} platform={curPlatform} feature={feature} image={curImage} featureName={fname} cues={curCues} />
                </div>
                <small>실제 {subjectLabel} 설문과 같은 질문을 AI {domainScale.personas}명(앱·웹 총 {domainScale.perFeature}번)에게 물었어요</small>
              </div>

              <div className="rv-dcol ans">
                <span className="rv-dstep">STEP 2 · 응답 분포</span>
                <h3 className="rv-card-h ai">
                  <OpenAiIcon size={24} />
                  <span>{model?.name ?? aiLabel}의 실제 답</span>
                  <small>{model?.modelLabel || (domain?.isExample ? "가짜 모델" : "gpt-5-mini")} · {domainScale.perFeature}번</small>
                </h3>
                <div className="rv-split-list">
                  <div className="rv-split-card use">
                    <div className="rv-split-top">
                      <span>“쓸 것 같아요”</span>
                      <div className="rv-split-val">
                        <strong>{countUse ?? useSaid}<em>번</em></strong>
                        <small>{useRatio}%</small>
                      </div>
                    </div>
                    <div className="rv-split-bar" aria-hidden="true">
                      <i style={{ width: `${Math.max(useRatio > 0 ? 3 : 0, useRatio)}%` }} />
                    </div>
                  </div>

                  <div className="rv-split-card nouse">
                    <div className="rv-split-top">
                      <span>“안 쓸 것 같아요”</span>
                      <div className="rv-split-val">
                        <strong>{countNouse ?? nouseSaid}<em>번</em></strong>
                        <small>{nouseRatio}%</small>
                      </div>
                    </div>
                    <div className="rv-split-bar" aria-hidden="true">
                      <i style={{ width: `${Math.max(nouseRatio > 0 ? 3 : 0, nouseRatio)}%` }} />
                    </div>
                  </div>
                </div>
                <p className="rv-split-hint">
                  {nouseSaid === 0
                    ? `${domainScale.perFeature}번 중 단 한 번도 ‘안 쓸 것 같다’고 답하지 않았어요. AI의 이유가 실제 ${subjectLabel}과 맞는지 확인해 볼까요?`
                    : nouseRatio < 20
                      ? `${domainScale.perFeature}번 중 ‘안 쓸 것 같다’는 답은 ${nouseSaid}번뿐이에요. AI의 이유가 실제 ${subjectLabel}과 맞는지 확인해 볼까요?`
                      : `${domainScale.perFeature}번 중 ‘안 쓸 것 같다’는 답은 ${nouseSaid}번(${nouseRatio}%)이에요. AI의 이유가 실제 ${subjectLabel}과 맞는지 확인해 볼까요?`}
                </p>
              </div>
            </div>

            <div className="rv-ask-cta">
              <button type="button" className="q-go ghost" onClick={reset}>← 다른 화면 고르기</button>
              <button type="button" className="q-go" onClick={() => goResult(true)}>
                진짜 {subjectLabel} {useCell.n_humans}명 답과 이유 비교·판정하기 →
              </button>
            </div>
          </section>
        )}

        {stage === "result" && cell && models && (
          <section className="q-result rv-page" key={`res-${run}-${ai}-${feature}-${kind}`}>
            <div className="rv-top">
              <div className="rv-feat">
                <div className="rv-mini-shot" style={{ viewTransitionName: `shot-${feature}` }}>
                  <Shot service={curService} platform={curPlatform} feature={feature} image={curImage} featureName={fname} cues={curCues} />
                </div>
                <b style={{ viewTransitionName: "q-title" }}>{fname}</b>
              </div>
            </div>

            <div className="rv-kind-bar" role="tablist" aria-label="질문 종류 전환">
              <button type="button" role="tab" aria-selected={kind === "use"} className={kind === "use" ? "on" : ""}
                      onClick={() => switchKind("use")}>
                <strong>“왜 쓸까?” 검증</strong>
                <em>참고 · AI {useCell?.ai_episodes ?? 0}/{domainScale.perFeature}</em>
              </button>
              <button type="button" role="tab" aria-selected={kind === "nouse"} className={kind === "nouse" ? "on" : ""}
                      onClick={() => switchKind("nouse")}>
                <strong>“왜 안 쓸까?” 검증</strong>
                <em>본 판정 · AI {nouseCell?.ai_episodes ?? 0}/{domainScale.perFeature}</em>
              </button>
            </div>

            {/* 블록 1: SimTrust 공식 판정 + 도넛 게이지 KPI */}
            <div className={`rv-hero c-${hero.c}`}>
              <div className="rv-hero-main">
                <p className="rv-eyebrow rv-eyebrow-logo">
                  <SimTrustIcon size={16} />③ SimTrust 검증 판정 · {model?.name} vs 진짜 {subjectLabel} {cell.n_humans}명
                </p>
                <span className="rv-badge">{hero.badge}</span>
                <h1>{hero.title}</h1>
                <p className="rv-act">{hero.act}</p>
                {thin && <p className="rv-thin">{thin}</p>}
              </div>

              <div className="rv-kpis">
                <div className="rv-kpi">
                  <div className="rv-kpi-top">
                    <div>
                      <span>맞음 <small>AI 이유 중 사람도 말함</small></span>
                      <strong>
                        {precVal != null
                          ? <>{countPrec ?? precVal}%</>
                          : <span className="rv-kpi-na">— <small>계산 불가</small></span>}
                      </strong>
                    </div>
                    <ScoreRing value={precVal} />
                  </div>
                  <div className="rv-kpi-bar" aria-hidden="true">
                    <i style={{ width: `${precVal ?? 0}%` }} />
                    <s style={{ left: "50%" }} /><s style={{ left: "70%" }} />
                  </div>
                  <em>
                    {precVal != null
                      ? `${both.length} / ${aiRows.length}가지`
                      : emptyMode === "no-human"
                        ? `AI ${aiRows.length}가지 · ${subjectLabel} 서술 0건`
                        : "AI ‘안 쓸 것 같다’ 0번"}
                  </em>
                </div>

                <div className="rv-kpi">
                  <div className="rv-kpi-top">
                    <div>
                      <span>찾음 <small>사람 이유 중 AI도 말함</small></span>
                      <strong>
                        {recVal != null
                          ? <>{countRec ?? recVal}%</>
                          : <span className="rv-kpi-na">— <small>계산 불가</small></span>}
                      </strong>
                    </div>
                    <ScoreRing value={recVal} />
                  </div>
                  <div className="rv-kpi-bar" aria-hidden="true">
                    <i style={{ width: `${recVal ?? 0}%` }} />
                    <s style={{ left: "50%" }} /><s style={{ left: "70%" }} />
                  </div>
                  <em>
                    {recVal != null
                      ? `${both.length} / ${humanN}가지`
                      : emptyMode === "no-human"
                        ? `${subjectLabel} ${cell.n_humans}명 · 서술 0건`
                        : `0 / ${humanN}가지 (전부 놓침)`}
                  </em>
                </div>
                <p className="rv-rule">{domain?.ruleNote || "동결 기준: 둘 다 70%↑ 믿고 써도 됨 · 50%↑ 참고용 · 그 아래 사람에게 물어볼 것"}</p>
              </div>
            </div>

            {/* 블록 2: 비중 막대가 들어간 거울형 이유 비교 보드 */}
            <div className="rv-board-wrap">
              <div className="rv-board-head">
                <h2>판정 근거 · 이유별 비중 비교</h2>
                <span>각 이유가 전체 응답에서 얼마나 자주 나왔는지까지 나란히 비교해요</span>
              </div>
              <div className="r-board">
                <div className="r-row r-bh">
                  <b className="ai rv-bh-brand"><OpenAiIcon size={18} />{model?.name} <small>(가상 {subjectLabel} {domainScale.personas}명)</small></b>
                  <i />
                  <b className="hu rv-bh-brand"><UserIcon size={18} />진짜 {subjectLabel} {cell.n_humans}명 <small>(이 기능 응답)</small></b>
                </div>
                {boardRows.map(([k, r], i) => {
                  const aiPct = cell.ai_episodes > 0 ? Math.round((r.ai_episodes_with_code / cell.ai_episodes) * 100) : 0;
                  const huPct = cell.n_humans > 0 ? Math.round((r.human_count / cell.n_humans) * 100) : 0;
                  const linkLabel = k === "both" ? "같음" : k === "ai" ? "AI만 말함" : "AI 놓침";
                  return (
                    <div key={r.code} className={`r-row ${k}`} style={{ animationDelay: `${0.16 + i * 0.06}s` }}>
                      {k === "hu" ? (
                        <span className="r-cell none">말 안 함</span>
                      ) : (
                        <div className="r-cell r-cell-rich">
                          <div className="r-cell-top">
                            <span>{r.name || r.code}</span>
                            {r.ai_episodes_with_code > 0 && (
                              <small className="r-cell-stat">{r.ai_episodes_with_code}/{cell.ai_episodes} · {aiPct}%</small>
                            )}
                          </div>
                          <div className="r-mbar ai" aria-hidden="true">
                            <i style={{ width: `${Math.max(aiPct > 0 ? 4 : 0, aiPct)}%` }} />
                          </div>
                        </div>
                      )}

                      <i className={`r-link ${k}`}><span>{linkLabel}</span></i>

                      {k === "ai" ? (
                        <span className="r-cell none">말 안 함</span>
                      ) : (
                        <div className="r-cell r-cell-rich">
                          <div className="r-cell-top">
                            <span>{r.name || r.code}</span>
                            {r.human_count > 0 && (
                              <small className="r-cell-stat hu">{r.human_count}/{cell.n_humans}명 · {huPct}%</small>
                            )}
                          </div>
                          <div className="r-mbar hu" aria-hidden="true">
                            <i style={{ width: `${Math.max(huPct > 0 ? 4 : 0, huPct)}%` }} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rv-foot-col">
              <div className="rv-foot-sub">
                <button type="button" className="q-go ghost"
                        onClick={() => vt(() => { setStage("ai_ans"); setRun(x => x + 1); window.scrollTo({ top: 0 }); })}>
                  ← AI 답 확인
                </button>
                <button type="button" className="q-go ghost rv-more-btn"
                        aria-expanded={showCharts}
                        onClick={() => setShowCharts(x => !x)}>
                  {showCharts ? "상세 그래프 접기 ↑" : "상세 그래프 보기 ↓"}
                </button>
                <Link className="q-go ghost" to="/demo">판정 과정 보기 ↗</Link>
              </div>
              <div className="rv-foot-main">
                <button type="button" className="q-go" onClick={reset}>
                  다른 기능 검증해 보기 →
                </button>
              </div>
            </div>

            {showCharts && (
              <div className="rv-dash-grid">
                <section className="rv-dash-card conds" aria-label={`이 기능에서 AI 조건 ${models.length}종 비교`}>
                  <header className="rv-dash-head">
                    <div>
                      <h3>이 기능에서 AI 조건 {models.length}종 비교</h3>
                      <span>누르면 위 판정과 이유 비교표가 해당 조건으로 바뀌어요</span>
                    </div>
                  </header>
                  <p className="rv-dash-insight">{condInsight(models, feature, kind, fname)}</p>
                  <div className="rv-cond-list">
                    {models.map(m => {
                      const c = cellOf(m, POOLED, feature, kind);
                      const v = verdictOf(c);
                      const vk = verdictKey(v);
                      const ok = judged(c);
                      const isOn = m.id === ai;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`rv-cond-row${isOn ? " on" : ""}`}
                          aria-pressed={isOn}
                          onClick={() => !isOn && vt(() => { setAi(m.id); setRun(x => x + 1); })}
                        >
                          <div className="rv-cond-name">
                            <OpenAiIcon size={15} />
                            <div>
                              <b>{m.name}</b>
                              <small>{m.sub}</small>
                            </div>
                          </div>
                          {ok ? (
                            <div className="rv-cond-bars">
                              <div className="rv-cbar">
                                <em>맞음</em>
                                <div className="rv-ctrack">
                                  <i className={`v-${vk}`} style={{ width: `${Math.max(2, pct(c.precision))}%` }} />
                                  <s style={{ left: "50%" }} /><s style={{ left: "70%" }} />
                                </div>
                                <b>{pct(c.precision)}%</b>
                              </div>
                              <div className="rv-cbar">
                                <em>찾음</em>
                                <div className="rv-ctrack">
                                  <i className={`v-${vk}`} style={{ width: `${Math.max(2, pct(c.recall))}%` }} />
                                  <s style={{ left: "50%" }} /><s style={{ left: "70%" }} />
                                </div>
                                <b>{pct(c.recall)}%</b>
                              </div>
                            </div>
                          ) : (
                            <div className="rv-cond-why">{condWhy(c, kind, domainScale, subjectLabel)}</div>
                          )}
                          <span className={`rv-cond-verd v-${vk}`}>{v ?? "-"}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="rv-dash-card bias" aria-label="이 기능의 사용 vs 미사용 비율 비교">
                  <header className="rv-dash-head">
                    <div>
                      <h3>이 기능의 ‘사용 vs 미사용’ 비율 비교</h3>
                      <span>AI가 이 화면에서 얼마나 긍정으로 쏠렸는지 사람 설문과 대조해요</span>
                    </div>
                  </header>
                  <div className="rv-bias-legend">
                    <span><i className="lg-use" />쓸 것 같다 · 사용</span>
                    <span><i className="lg-no" />안 쓸 것 같다 · 미사용</span>
                  </div>
                  <div className="rv-bias-list">
                    <div className="rv-bias-row human">
                      <div className="rv-bias-who">
                        <UserIcon size={15} color="#B45309" />
                        <b>실제 {subjectLabel} <small>설문 참고</small></b>
                      </div>
                      <div className="rv-stack-track" title={`사용 ${huUseN}명 (${huUsePct}%) · 미사용 ${huNoN}명 (${huNoPct}%)`}>
                        <i className="fill-hu-use" style={{ width: `${huUsePct}%` }} />
                        <i className="fill-no" style={{ width: `${huNoPct}%` }} />
                      </div>
                      <span className="rv-bias-val">
                        <b>미사용 {huNoPct}%</b>
                        <small>{huNoN}/{huTotN}명</small>
                      </span>
                    </div>

                    {models.map(m => {
                      const mUse = cellOf(m, POOLED, feature, "use")?.ai_episodes ?? 0;
                      const mNo = cellOf(m, POOLED, feature, "nouse")?.ai_episodes ?? 0;
                      const mUsePct = Math.round((mUse / domainScale.perFeature) * 100);
                      const mNoPct = 100 - mUsePct;
                      return (
                        <div key={m.id} className={`rv-bias-row${m.id === ai ? " active" : ""}`}>
                          <div className="rv-bias-who">
                            <OpenAiIcon size={15} />
                            <b>{m.name}</b>
                          </div>
                          <div className="rv-stack-track" title={`쓸 것 같다 ${mUse}번 (${mUsePct}%) · 안 쓸 것 같다 ${mNo}번 (${mNoPct}%)`}>
                            <i className="fill-ai-use" style={{ width: `${mUsePct}%` }} />
                            {mNo > 0 && <i className="fill-no" style={{ width: `${Math.max(2, mNoPct)}%` }} />}
                          </div>
                          <span className="rv-bias-val">
                            <b>안 씀 {mNoPct}%</b>
                            <small>{mNo}/{domainScale.perFeature}번</small>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="rv-bias-note">
                    {subjectLabel} 쪽은 설문상 실제 사용·미사용 응답(중도 이탈 제외 참고), AI는 화면을 보고 ‘쓸 것 같다·안 쓸 것 같다’로 답한 비율이에요.
                  </p>
                </section>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
