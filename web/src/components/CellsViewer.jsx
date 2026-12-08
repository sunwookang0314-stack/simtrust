// 결과 파일 뷰어 (김민우 #/extend에서 옮김, 12/6). score_reasons.py의 cells.csv(여러 개 가능)를 브라우저 안에서만 읽어
// 결과 지도처럼 그린다. 서버·업로드 없음. 확장하기 11단계에서 쓴다
import { useState } from "react";
import { FEATURES, parseCsv } from "../lib/data.js";
import { VERDICT_STYLE, pct, verdictKey, verdictV1, verdictWhy } from "../lib/verdict.js";

const DEFAULT_COND_NAMES = {
  "0": { name: "그냥 AI", sub: "조건 0 · 페르소나 없음" },
  "1": { name: "나이·직업만 준 AI", sub: "조건 1 · 기본 속성" },
  "2": { name: "페르소나 AI", sub: "조건 2 · 페르소나 적용" },
};
const JOB_FEATURE_NAMES = Object.fromEntries(FEATURES.map(f => [f.id, f.name]));
const JOB_COND_NAMES = {
  ...DEFAULT_COND_NAMES,
  "2": { name: "가상 대학생 AI", sub: "조건 2 · 페르소나 40명" },
};
const DELIVERY_FEATURE_NAMES = { F1: "가게 검색·필터", F2: "리뷰 보기" };
const DELIVERY_COND_NAMES = {
  "0": { name: "그냥 AI (가짜)", sub: "가짜 모델, 페르소나 없음" },
  "2": { name: "가상 배달앱 사용자 AI (가짜)", sub: "가짜 모델 · 페르소나 10명" },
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
function buildDataset(fileEntries, opts = {}) {
  const { featureNames = {}, condNames = DEFAULT_COND_NAMES } = opts;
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
        ? (uniqueCondsInFile.size <= 1 ? baseLabel : `${baseLabel} · ${condNames[condRaw]?.name ?? condRaw}`)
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
    name: condNames[id]?.name ?? id,
    sub: condNames[id]?.sub ?? "업로드한 모델·조건",
  }));

  const featIds = [...new Set(allRows.map(r => r.feature_id))];
  const features = featIds.map(id => {
    const sample = allRows.find(r => r.feature_id === id && r.feature_name);
    return { id, name: sample?.feature_name || featureNames[id] || id };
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

export default function CellsViewer({ customFeatures = null }) {
  const [over, setOver] = useState(false);
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState(null);
  const [err, setErr] = useState(null);
  const customFeatureMap = customFeatures
    ? Object.fromEntries(customFeatures.map(f => [f.id, f.name]))
    : {};

  const loadFiles = async fileList => {
    const files = [...(fileList || [])].filter(f => f && (/\.csv$/i.test(f.name) || f.type.includes("csv") || f.type.startsWith("text/")));
    if (!files.length) {
      setErr("CSV 파일(.csv)을 올려 주세요.");
      return;
    }
    try {
      setErr(null);
      const entries = await Promise.all(files.map(async f => ({ name: f.name, text: await f.text() })));
      setData(buildDataset(entries, { featureNames: customFeatureMap }));
      setPicked(null);
    } catch (e) {
      setErr(e.message);
    }
  };

  const loadPreset = async (relPath, label, opts) => {
    try {
      setErr(null);
      const res = await fetch(`${import.meta.env.BASE_URL}${relPath}`);
      if (!res.ok) throw new Error(`${label}을 불러오지 못했어요 (${res.status})`);
      setData(buildDataset([{ name: label, text: await res.text() }], opts));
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
    <div className="ext-viewer">
      {data && <button type="button" className="btn ext-again" onClick={() => { setData(null); setPicked(null); setErr(null); }}>다른 파일 올리기</button>}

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
              <small>여러 개 올리면 나란히 견줘요 · 브라우저 밖으로 안 나가요</small>
            </label>
            <div className="ext-presets">
              <span>바로 해 보기</span>
              <button type="button" className="btn" onClick={() => loadPreset("data/main/cells.csv", "공고 서비스 (우리 결과)", { featureNames: JOB_FEATURE_NAMES, condNames: JOB_COND_NAMES })}>우리 결과</button>
              <button type="button" className="btn" onClick={() => loadPreset("data/domains/example_delivery/cells.csv", "배달앱 (가짜 예시)", { featureNames: DELIVERY_FEATURE_NAMES, condNames: DELIVERY_COND_NAMES })}>배달앱 예시</button>
              <button type="button" className="btn" onClick={() => { setErr(null); setData(buildDataset([{ name: "예시 (가짜 숫자).csv", text: TEMPLATE_CSV }], { featureNames: customFeatureMap })); setPicked(null); }}>예시 파일</button>
              <button type="button" className="btn" onClick={downloadTemplate}>빈 양식 받기 ↓</button>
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

            <p className="mnote">칸을 누르면 숫자를 보여 줘요.</p>
          </div>
        )}
    </div>
  );
}
