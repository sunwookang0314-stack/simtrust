// 판정 계산기(scripts/score_reasons.py) 결과 파일을 읽는다.
// 지금은 public/data/sample/의 가짜 견본이고, 실제 결과가 나오면 DATA_DIR의 파일만 바꾼다.

import { judgeFixed } from "./verdict.js";

const DATA_DIR = `${import.meta.env.BASE_URL}data/sample/`;

// 검증받는 AI 4개 (11/11 구조 확정)
// - GPT·Claude·Gemini: 페르소나 없이 같은 질문 (조건 0, #35)
// - 페르소나 AI: 바탕 모델(셋 중 하나, 팀 결정 대기)에 페르소나 10명 × 3번 (본실험)
// 넷 다 같은 추출·코드북·사람 데이터로 판정한다. 견본은 model_a/b/c와 페르소나 자리표시(model_a 복사)
export const MODELS = [
  { id: "model_a", name: "GPT", seat: "페르소나 없음", note: "가짜 견본 (사람 같은 모델)" },
  { id: "model_b", name: "Claude", seat: "페르소나 없음", note: "가짜 견본 (반만 맞는 모델)" },
  { id: "model_c", name: "Gemini", seat: "페르소나 없음", note: "가짜 견본 (공통 이유만 말하는 모델)" },
  { id: "persona", name: "페르소나 AI", seat: "바탕 모델 + 페르소나 10명 × 3번", note: "가짜 견본 (페르소나 P01~P10)", persona: true },
];
export const BASE_MODELS = MODELS.filter(m => !m.persona);

// 폼 B v2 4-3 행 (docs/ai-protocol/features.txt)
export const FEATURES = [
  { id: "F1", name: "공고 검색·필터" },
  { id: "F2", name: "공고 저장" },
  { id: "F3", name: "마감 알림" },
  { id: "F4", name: "추천 공고 목록" },
];

// 스냅샷 service 값 → 화면 이름
export const SERVICES = [
  { id: "linkareer", name: "링커리어" },
  { id: "campuspick", name: "캠퍼스픽" },
];

// 사람 쪽 kind. nouse_quit(그만둔 사람)은 참고용이라 화면 기본 목록에서 뺀다
export const KINDS = [
  { id: "use", name: "쓸 이유" },
  { id: "nouse", name: "안 쓸 이유" },
];

/** 따옴표 칸과 BOM을 처리하는 작은 CSV 파서. 첫 줄을 칸 이름으로 쓴다. */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

const num = v => (v === "" || v == null ? null : Number(v));

async function fetchCsv(name) {
  const res = await fetch(DATA_DIR + name);
  if (!res.ok) throw new Error(`${name}을 못 읽었어요 (${res.status})`);
  return parseCsv(await res.text());
}

/** 'app:P01;app:P01;web:P02' → Map(P01 → 2, P02 → 1). 같은 페르소나는 앱·웹을 합쳐 센다 */
function personaCounts(ids) {
  const m = new Map();
  for (const x of (ids || "").split(";").map(s => s.trim()).filter(Boolean)) {
    const pid = x.split(":").pop();
    m.set(pid, (m.get(pid) || 0) + 1);
  }
  return m;
}

let cache = null;

/** 모델마다 칸(cells)과 이유(reasons). 판정 칸(scope=main)만 남긴다.
 *  판정(verdict)은 동결 규칙 v1(11/24)로 여기서 다시 계산해 서비스·발표 시연·결과 지도가 같은 결론을 내게 한다(11/25).
 *  견본 파일의 verdict 칸은 초안 규칙(main)이라 verdict_draft로 남긴다. 동결 규칙으로 견본이 다시 나오면 둘이 같아진다 */
export function loadAll() {
  cache ??= Promise.all(MODELS.map(async m => {
    const [cells, reasons] = await Promise.all([fetchCsv(`cells_${m.id}.csv`), fetchCsv(`reasons_${m.id}.csv`)]);
    return {
      ...m,
      cells: cells.filter(c => c.scope === "main").map(c => {
        const x = { ...c, n_humans: num(c.n_humans), ai_episodes: num(c.ai_episodes), precision: num(c.precision), recall: num(c.recall) };
        return { ...x, verdict_draft: c.verdict, verdict: judgeFixed(x) };
      }),
      reasons: reasons.filter(r => r.scope === "main").map(r => ({
        ...r, human_count: num(r.human_count), n_humans: num(r.n_humans),
        ai_episodes_with_code: num(r.ai_episodes_with_code), ai_episodes: num(r.ai_episodes),
        personas: personaCounts(r.ai_persona_ids),
      })),
    };
  }));
  return cache;
}

// ② AI 다수결 망 (11/11 확정): 사람이 안 말한 이유 중 AI 답의 이 비율 이상에서 나온 것은
// "사람에게 확인할 후보"로 따로 보여준다. 판정 점수에는 안 넣는다. 값은 개념 애니메이션(답 30개 중 10개)과 같다
export const MAJORITY_SHARE = 1 / 3;
export const isCandidate = r =>
  r.type === "ai_reason" && r.passed !== "Y" && r.ai_episodes_with_code / r.ai_episodes >= MAJORITY_SHARE;

// 사람 데이터는 서비스를 나누지 않고 합쳐서 판정한다 (사전등록 v1 11/16 변경 기록, 강선우·김민우).
// 설문 3-2에서 폼 보기 8개 서비스 중 하나를 고른 응답 31명. AI는 링커리어·캠퍼스픽 캡처를 본다
export const HUMAN_POOL = { respondents: 31, services: 8 };
export const POOLED = "*";   // 계산기는 합친 칸의 service를 *로 낸다

export const cellOf = (model, service, feature, kind) =>
  model.cells.find(c => c.service === service && c.feature_id === feature && c.kind === kind);

export const reasonsOf = (model, service, feature, kind) =>
  model.reasons.filter(r => r.service === service && r.feature_id === feature && r.kind === kind);
