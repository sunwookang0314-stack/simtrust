// 오픈소스 확장하기(#/extend):
//   1) 새 AI 모델·프롬프트 검증(설문 추가 불필요) vs 새 분야 기준 데이터 기여(오픈소스 벤치마크) 안내
//   2) score_reasons.py 출력물(cells.csv)을 브라우저에 끌어다 놓으면 서버 없이 바로 신뢰 지도(TrustMap)를 그려 주는 뷰어
import { useState } from "react";
import { PageHead } from "../components/ui.jsx";
import { FEATURES, parseCsv } from "../lib/data.js";
import { VERDICT_STYLE, pct, verdictKey, verdictV1, verdictWhy } from "../lib/verdict.js";

const REPO = "https://github.com/sunwookang0314-stack/simtrust";

const CLI_STEPS = [
  { no: "1", title: "모델·API 설정 전환", cmd: "python scripts/use_provider.py openai", note: "openai · gemini 선택 (claude는 PR #72, API 키는 로컬 .env 보관)" },
  { no: "2", title: "가상 사용자 시뮬레이션 실행", cmd: "python scripts/run_simulation.py --service linkareer --platform web --condition 2 --repeat 1 --seed 42", note: "기존 페르소나·화면 캡처로 새 모델 응답 생성 (--check used6m 빠른 점검 가능)" },
  { no: "3", title: "동결 규칙으로 자동 채점", cmd: "python scripts/score_reasons.py --human human_codes.csv --ai ai_codes.csv --rules configs/rules.v1.json --out out/", note: "생성된 out/cells.csv를 아래 뷰어에 올리면 바로 지도 확인" },
];

const TEMPLATES = [
  { name: "설문 양식", path: "docs/form-b/", desc: "실제 사용자 응답 수집 문항", url: `${REPO}/tree/master/docs/form-b` },
  { name: "코드북 템플릿", path: "docs/codebook/", desc: "이유 분류 코드표 · 일치도 기준", url: `${REPO}/tree/master/docs/codebook` },
  { name: "동결 판정 규칙", path: "configs/rules.v1.json", desc: "70% / 50% 문턱 · 최소 5명 기준", url: `${REPO}/blob/master/configs/rules.v1.json` },
  { name: "실행 · 채점 스크립트", path: "scripts/", desc: "시뮬레이션 · 판정 검증 · 채점 코드", url: `${REPO}/tree/master/scripts` },
];

const MODEL_BENCH = [
  { id: "gpt", name: "gpt-5-mini", sub: "본실험 기준 모델", used6m: 5.1, used6mTag: "쏠림", used6mOk: false, webNo: 0.6, webCount: "1/160", webNote: "거의 전부 ‘쓸 것 같다’" },
  { id: "gemini", name: "Gemini 3.1 Flash-Lite", sub: "탐색 비교 (강선우)", used6m: 47.0, used6mTag: "재현됨", used6mOk: true, webNo: 1.9, webCount: "3/160", webNote: "화면에서 긍정 편향" },
  { id: "claude", name: "Claude Haiku 4.5", sub: "탐색 비교 (김민우)", used6m: 49.1, used6mTag: "재현됨", used6mOk: true, webNo: 17.5, webCount: "28/160", webNote: "유일하게 두 자릿수 ‘안 씀’" },
];
const HUMAN_USED6M = 43.9;

const FEATURE_NAMES = Object.fromEntries(FEATURES.map(f => [f.id, f.name]));
const COND_NAMES = {
  "0": { name: "그냥 AI", sub: "조건 0 · 페르소나 없음" },
  "1": { name: "나이·직업만 준 AI", sub: "조건 1 · 기본 속성" },
  "2": { name: "가상 대학생 AI", sub: "조건 2 · 페르소나 40명" },
};
const KIND_META = {
  nouse: { title: "안 쓸 이유", badge: "본 판정", order: 0 },
  use: { title: "쓸 이유", badge: "참고", order: 1 },
};

const TEMPLATE_CSV = [
  "scope,condition,service,platform,feature_id,kind,n_humans,ai_episodes,ai_codes,human_codes,matched,precision,recall,verdict",
  "main,my-model,*,*,F1,nouse,12,18,4,4,3,0.75,0.75,믿고 써도 됨",
  "main,my-model,*,*,F2,nouse,9,4,3,4,2,0.6667,0.5,참고용",
  "main,my-model,*,*,F3,nouse,14,0,0,5,0,,0.0,계산 불가",
  "main,my-model,*,*,F4,nouse,3,5,4,3,1,0.25,0.3333,자료 부족",
  "main,my-model,*,*,F1,use,27,160,2,2,2,1.0,1.0,믿고 써도 됨",
  "main,my-model,*,*,F2,use,21,160,3,4,2,0.6667,0.5,참고용",
  "main,my-model,*,*,F3,use,6,160,1,0,0,0.0,,계산 불가",
  "main,my-model,*,*,F4,use,14,155,3,1,1,0.3333,1.0,사람에게 물어볼 것",
].join("\n");

const num = v => (v === "" || v == null ? null : Number(v));
const isJudged = c => (VERDICT_STYLE[c?.verdict]?.rank ?? 9) < 3;

function whyNot(c, kind) {
  if (!c) return "결과 없음";
  if (c.verdict === "자료 부족") return `사람 ${c.n_humans ?? 0}명뿐${c.ai_episodes ? ` · AI 답 ${c.ai_episodes}개` : ""}`;
  if (c.verdict === "계산 불가") {
    if (!c.ai_episodes) return kind === "nouse" ? "AI가 안 쓸 거라고 한 답이 없음" : "AI 답이 없음";
    if (c.human_codes === 0) return `사람 ${c.n_humans ?? 0}명 답에서 뽑힌 이유가 없음`;
  }
  return VERDICT_STYLE[c.verdict]?.say ?? "";
}

/** 업로드된 1개 이상의 cells.csv를 신뢰 지도 표시용 구조로 정리한다 */
function buildDataset(fileEntries) {
  const allRows = [];
  for (const { name, text } of fileEntries) {
    const raw = parseCsv(text);
    if (!raw.length) continue;
    const cols = Object.keys(raw[0]);
    if (!cols.includes("feature_id")) {
      throw new Error(`'${name}'에서 feature_id 칸을 찾지 못했어요. score_reasons.py가 만든 cells.csv 파일인지 확인해 주세요.`);
    }
    const baseLabel = name.replace(/\.csv$/i, "").replace(/^cells_?/i, "") || name;
    const hasScopeMain = raw.some(r => r.scope === "main");
    const scoped = hasScopeMain ? raw.filter(r => r.scope === "main") : raw;
    const hasPooled = scoped.some(r => (r.service || "").trim() === "*");
    const filtered = hasPooled ? scoped.filter(r => (r.service || "").trim() === "*") : scoped;
    const uniqueCondsInFile = new Set(filtered.map(r => (r.condition ?? r.model ?? "").trim()).filter(Boolean));
    const useFilePrefix = fileEntries.length > 1;

    for (const r of filtered) {
      const kind = (r.kind || "use").trim();
      if (kind === "nouse_quit") continue;
      const condRaw = (r.condition ?? r.model ?? "").trim();
      const condKey = useFilePrefix
        ? (uniqueCondsInFile.size <= 1 ? baseLabel : `${baseLabel} · ${COND_NAMES[condRaw]?.name ?? condRaw}`)
        : (condRaw || baseLabel);
      const row = {
        ...r,
        condition: condKey,
        feature_id: (r.feature_id || "").trim(),
        feature_name: (r.feature_name || "").trim(),
        kind,
        n_humans: num(r.n_humans),
        ai_episodes: num(r.ai_episodes),
        ai_codes: num(r.ai_codes),
        human_codes: num(r.human_codes),
        matched: num(r.matched),
        precision: num(r.precision),
        recall: num(r.recall),
      };
      row.verdict = (r.verdict || "").trim() || verdictV1(row) || "계산 불가";
      allRows.push(row);
    }
  }
  if (!allRows.length) throw new Error("표시할 판정 행(scope=main)이 없어요. CSV 내용을 확인해 주세요.");

  const condIds = [...new Set(allRows.map(r => r.condition))];
  const models = condIds.map(id => ({
    id,
    name: COND_NAMES[id]?.name ?? id,
    sub: COND_NAMES[id]?.sub ?? "업로드한 모델·조건",
  }));

  const featIds = [...new Set(allRows.map(r => r.feature_id))];
  const features = featIds.map(id => {
    const sample = allRows.find(r => r.feature_id === id && r.feature_name);
    return { id, name: sample?.feature_name || FEATURE_NAMES[id] || id };
  });

  const kinds = [...new Set(allRows.map(r => r.kind))].sort(
    (a, b) => (KIND_META[a]?.order ?? 9) - (KIND_META[b]?.order ?? 9),
  );

  return {
    sources: fileEntries.map(f => f.name),
    rows: allRows,
    models,
    features,
    kinds,
  };
}

export default function Extend() {
  const [copied, setCopied] = useState(false);
  const [over, setOver] = useState(false);
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState(null);
  const [err, setErr] = useState(null);

  const copyCli = async () => {
    const full = CLI_STEPS.map(s => s.cmd).join("\n");
    try {
      await navigator.clipboard.writeText(full);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErr("클립보드 복사를 브라우저가 막았어요. 명령어를 직접 선택해 복사해 주세요.");
    }
  };

  const loadFiles = async fileList => {
    const files = [...(fileList || [])].filter(f => f && (/\.csv$/i.test(f.name) || f.type.includes("csv") || f.type.startsWith("text/")));
    if (!files.length) {
      setErr("CSV 파일(.csv)을 올려 주세요.");
      return;
    }
    try {
      setErr(null);
      const entries = await Promise.all(files.map(async f => ({ name: f.name, text: await f.text() })));
      setData(buildDataset(entries));
      setPicked(null);
    } catch (e) {
      setErr(e.message);
    }
  };

  const loadPreset = async (relPath, label) => {
    try {
      setErr(null);
      const res = await fetch(`${import.meta.env.BASE_URL}${relPath}`);
      if (!res.ok) throw new Error(`${label}을 불러오지 못했어요 (${res.status})`);
      setData(buildDataset([{ name: label, text: await res.text() }]));
      setPicked(null);
    } catch (e) {
      setErr(e.message);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([TEMPLATE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cells_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const counts = data ? {
    trust: data.rows.filter(r => r.verdict === "믿고 써도 됨").length,
    ref: data.rows.filter(r => r.verdict === "참고용").length,
    ask: data.rows.filter(r => r.verdict === "사람에게 물어볼 것").length,
    none: data.rows.filter(r => !isJudged(r)).length,
  } : null;

  return (
    <div className="page ext tmap">
      <PageHead
        title="내 모델·내 분야로 확장하기"
        sub="본실험은 대학생 공고 서비스 4개 기능을 먼저 검증했어요. SimTrust 오픈소스 파이프라인은 누구나 새 AI 모델이나 새 분야에 그대로 적용할 수 있어요."
      />

      <section className="ext-tracks" aria-label="오픈소스 확장 방법">
        <article className="ext-card">
          <div className="ext-chead">
            <span className="ext-badge primary">설문 추가 불필요</span>
            <h2>방법 A · 새 AI 모델·프롬프트 검증</h2>
            <p>이미 모아둔 대학생 기준 데이터와 동결 규칙은 그대로 두고, 모델이나 페르소나만 바꿔 같은 기준으로 신뢰도를 비교해요.</p>
          </div>
          <ol className="ext-steps">
            {CLI_STEPS.map(s => (
              <li key={s.no}>
                <div className="ext-st"><b>{s.no}</b><span>{s.title}</span><small>{s.note}</small></div>
                <code>{s.cmd}</code>
              </li>
            ))}
          </ol>
          <div className="ext-cfoot">
            <button type="button" className="btn" onClick={copyCli}>{copied ? "명령어 복사됨 ✓" : "3단계 명령어 복사"}</button>
            <a className="ext-link" href={REPO} target="_blank" rel="noreferrer">GitHub 저장소 열기 ↗</a>
          </div>
        </article>

        <article className="ext-card">
          <div className="ext-chead">
            <span className="ext-badge">오픈소스 생태계 확장</span>
            <h2>방법 B · 새 분야 기준 데이터 기여</h2>
            <p>기획자 1명이 매번 설문하는 게 아니라, 커머스·교육 등 분야별 기준(설문·코드북)을 한 번 만들어 PR로 공유하면 그 분야 모두가 계속 재사용할 수 있어요.</p>
          </div>
          <ul className="ext-tpls">
            {TEMPLATES.map(t => (
              <li key={t.path}>
                <a href={t.url} target="_blank" rel="noreferrer">
                  <b>{t.name}</b>
                  <span>{t.desc}</span>
                  <code>{t.path}</code>
                </a>
              </li>
            ))}
          </ul>
          <p className="ext-note">개인정보·응답 원문은 로컬 비공개로 두고, 집계 결과(<code>cells.csv</code>)와 코드북만 PR로 기여합니다.</p>
        </article>
      </section>

      <section className="ext-bench" aria-label="3사 모델 확장 실증 비교">
        <header className="ext-vhead">
          <div>
            <span className="ext-badge primary">실제 확장 실증 · 탐색 비교</span>
            <h2>같은 파이프라인으로 3사 모델을 비교해 봤어요</h2>
            <p>완전히 같은 4칸 페르소나 패널(40명 · 조건 2)과 같은 링커리어 웹 화면에 모델만 갈아 끼워 검증한 결과예요.</p>
          </div>
        </header>

        <div className="ext-bench-grid">
          <div className="ext-bpanel">
            <div className="ext-bp-head">
              <h3>1. 화면 없이 물었을 때</h3>
              <span>최근 6개월 미사용 (used6m) · 실제 대학생 <b>{HUMAN_USED6M.toFixed(1)}%</b></span>
            </div>
            <div className="ext-bbars">
              <div className="ext-brow human">
                <div className="ext-blab"><b>실제 대학생</b><small>동의 57명 기준 (95% 구간 31.8~56.7%)</small></div>
                <div className="ext-btrack"><i style={{ width: `${HUMAN_USED6M}%` }} /></div>
                <div className="ext-bval"><b>{HUMAN_USED6M.toFixed(1)}%</b><span>기준</span></div>
              </div>
              {MODEL_BENCH.map(m => (
                <div className={`ext-brow${m.used6mOk ? " ok" : " low"}`} key={m.id}>
                  <div className="ext-blab"><b>{m.name}</b><small>{m.sub}</small></div>
                  <div className="ext-btrack">
                    <i style={{ width: `${m.used6m}%` }} />
                    <em style={{ left: `${HUMAN_USED6M}%` }} title="실제 대학생 기준 43.9%" />
                  </div>
                  <div className="ext-bval"><b>{m.used6m.toFixed(1)}%</b><span>{m.used6mTag}</span></div>
                </div>
              ))}
              <div className="ext-axis" aria-hidden="true"><span /><div className="ext-axis-ticks"><i>0%</i><i>50%</i><i>100%</i></div><span /></div>
            </div>
          </div>

          <div className="ext-bpanel">
            <div className="ext-bp-head">
              <h3>2. 실제 웹 화면을 보여 주고 물었을 때</h3>
              <span>링커리어 웹 1세트 (40명 × 4기능 = 160답) · ‘안 쓸 것 같다’ 비율</span>
            </div>
            <div className="ext-bbars">
              {MODEL_BENCH.map(m => (
                <div className={`ext-brow${m.webNo >= 10 ? " ok" : " low"}`} key={m.id}>
                  <div className="ext-blab"><b>{m.name}</b><small>{m.webNote}</small></div>
                  <div className="ext-btrack">
                    <i style={{ width: `${m.webNo}%` }} />
                  </div>
                  <div className="ext-bval"><b>{m.webNo.toFixed(1)}%</b><span>{m.webCount}</span></div>
                </div>
              ))}
              <div className="ext-axis" aria-hidden="true"><span /><div className="ext-axis-ticks"><i>0%</i><i>50%</i><i>100%</i></div><span /></div>
            </div>
            <p className="ext-bfoot">참고: 실제 대학생의 기능 비사용 응답은 41.4%(48/116) · Claude는 엄격 파싱 기준(17.5%+)</p>
          </div>
        </div>

        <ul className="ext-takeaways">
          <li><b>패널만의 문제가 아니라 모델 차이가 결정적</b>같은 40명 패널인데도 텍스트 미사용 비율이 5.1% · 47.0% · 49.1%로 갈렸어요.</li>
          <li><b>기초 질문 통과 ≠ 화면 평가 통과</b>Gemini는 텍스트 질문(47.0%)은 통과했지만 실제 화면을 보여 주면 1.9%로 긍정 편향에 쏠렸어요.</li>
          <li><b>사전 검증 도구(SimTrust)의 필요성 실증</b>모델·입력 방식에 따라 결과가 크게 달라지므로 쓰기 전에 사람 기준으로 검증해야 해요.</li>
        </ul>
      </section>

      <section className="ext-viewer" aria-label="결과 CSV 신뢰 지도 뷰어">
        <header className="ext-vhead">
          <div>
            <h2>내 결과 파일로 신뢰 지도 바로 보기</h2>
            <p>로컬에서 <code>score_reasons.py</code>를 돌려 만든 <code>cells.csv</code>를 올리면 서버 전송 없이 브라우저 안에서 바로 지도를 그려 줘요.</p>
          </div>
          {data && <button type="button" className="btn" onClick={() => { setData(null); setPicked(null); setErr(null); }}>다른 파일 올리기</button>}
        </header>

        {err && <p className="err">{err}</p>}

        {!data ? (
          <div className="ext-drop-wrap">
            <label
              className={`ext-drop${over ? " over" : ""}`}
              onDragOver={e => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={e => { e.preventDefault(); setOver(false); loadFiles(e.dataTransfer.files); }}
            >
              <input type="file" accept=".csv,text/csv" multiple onChange={e => { loadFiles(e.target.files); e.target.value = ""; }} />
              <span className="ext-plus">+</span>
              <b>cells.csv 끌어다 놓기 또는 파일 선택</b>
              <small>여러 모델 CSV를 한꺼번에 올려 나란히 비교할 수도 있어요 · 브라우저 밖으로 전송되지 않아요</small>
            </label>
            <div className="ext-presets">
              <span>바로 시험해 보기</span>
              <button type="button" className="btn" onClick={() => loadPreset("data/main/cells.csv", "main/cells.csv")}>본실험 결과 불러오기</button>
              <button type="button" className="btn" onClick={() => { setErr(null); setData(buildDataset([{ name: "cells_template.csv", text: TEMPLATE_CSV }])); setPicked(null); }}>새 모델 예시 불러오기</button>
              <button type="button" className="btn" onClick={downloadTemplate}>템플릿 CSV 내려받기 ↓</button>
            </div>
          </div>
        ) : (
          <div className="ext-result">
            <div className="ext-meta">
              <span className="ext-file-pill">{data.sources.join(", ")}</span>
              <span>조건 {data.models.length}개 · 기능 {data.features.length}개</span>
              <div className="ext-kpis">
                <b className="k-trust">믿고 써도 됨 {counts.trust}</b>
                <b className="k-ref">참고용 {counts.ref}</b>
                <b className="k-ask">사람에게 물어볼 것 {counts.ask}</b>
                <b className="k-none">판정 보류 {counts.none}</b>
              </div>
            </div>

            {data.kinds.map(kind => {
              const meta = KIND_META[kind] ?? { title: kind, badge: "사용자 지정" };
              const cellOf = (cond, fid) => data.rows.find(r => r.condition === cond && r.feature_id === fid && r.kind === kind);
              return (
                <section className="tsec" key={kind}>
                  <header><h2>{meta.title}</h2><span>{meta.badge}</span></header>
                  <div className="map" style={{ gridTemplateColumns: `200px repeat(${data.models.length}, minmax(0,1fr))` }}>
                    <div className="mh" />
                    {data.models.map(m => <div className="mh" key={m.id}>{m.name}<small>{m.sub}</small></div>)}
                    {data.features.map(f => {
                      const first = data.models.map(m => cellOf(m.id, f.id)).find(Boolean);
                      return [
                        <div className="fc" key={f.id}>
                          {f.name}
                          <small>사람 {first?.n_humans ?? 0}명</small>
                        </div>,
                        ...data.models.map(m => {
                          const c = cellOf(m.id, f.id);
                          const active = picked && picked.condition === m.id && picked.feature_id === f.id && picked.kind === kind;
                          return (
                            <button
                              type="button"
                              key={m.id + f.id}
                              className={`vc v-${verdictKey(c?.verdict)}${active ? " picked" : ""}`}
                              onClick={() => c && setPicked({ ...c, modelName: m.name, featName: f.name, kindTitle: meta.title })}
                              disabled={!c}
                            >
                              <span className="vn">{c?.verdict ?? "-"}</span>
                              <span className="vp">{c && isJudged(c) ? `맞음 ${pct(c.precision)}% · 찾음 ${pct(c.recall)}%` : whyNot(c, kind)}</span>
                            </button>
                          );
                        }),
                      ];
                    })}
                  </div>
                </section>
              );
            })}

            {picked && (
              <div className="ext-detail" role="region" aria-label="선택한 칸 상세">
                <div>
                  <span className="ext-dtag">{picked.featName} · {picked.kindTitle} · {picked.modelName}</span>
                  <h3>{picked.verdict}</h3>
                  <p>{verdictWhy(picked) || whyNot(picked, picked.kind)}</p>
                </div>
                <dl>
                  <div><dt>사람 응답</dt><dd>{picked.n_humans ?? "-"}명</dd></div>
                  <div><dt>AI 응답</dt><dd>{picked.ai_episodes ?? "-"}개</dd></div>
                  <div><dt>맞음(정밀도)</dt><dd>{pct(picked.precision)}%</dd></div>
                  <div><dt>찾음(재현율)</dt><dd>{pct(picked.recall)}%</dd></div>
                </dl>
              </div>
            )}

            <p className="mnote">
              칸을 누르면 아래에 상세 수치를 보여 줘요. 판정 기준은 <code>configs/rules.v1.json</code>(맞음·찾음 모두 70% 이상 믿고 써도 됨, 50% 이상 참고용, 사람 5명 미만 자료 부족)을 따릅니다.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
