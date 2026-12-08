// 화면이 같이 쓰는 기능·서비스 목록과 판정 계산기(scripts/score_reasons.py) 결과 CSV 도우미.
// 실제 결과 파일 읽기는 results.js(public/data/main/)가 한다.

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

/** 'app:P01;app:P01;web:P02' → Map(P01 → 2, P02 → 1). 같은 페르소나는 앱·웹을 합쳐 센다 */
export function personaCounts(ids) {
  const m = new Map();
  for (const x of (ids || "").split(";").map(s => s.trim()).filter(Boolean)) {
    const pid = x.split(":").pop();
    m.set(pid, (m.get(pid) || 0) + 1);
  }
  return m;
}

// ② AI 다수결 망 (11/11 확정): 사람이 안 말한 이유 중 AI 답의 이 비율 이상에서 나온 것은
// "사람에게 확인할 후보"로 따로 보여준다. 판정 점수에는 안 넣는다. 값은 개념 애니메이션(답 30개 중 10개)과 같다
export const MAJORITY_SHARE = 1 / 3;
export const isCandidate = r =>
  r.type === "ai_reason" && r.passed !== "Y" && r.ai_episodes_with_code / r.ai_episodes >= MAJORITY_SHARE;

// 사람 데이터는 서비스를 나누지 않고 합쳐서 판정한다 (사전등록 v1 11/16 변경 기록, 강선우·김민우).
export const POOLED = "*";   // 계산기는 합친 칸의 service를 *로 낸다

export const cellOf = (model, service, feature, kind) =>
  model.cells.find(c => c.service === service && c.feature_id === feature && c.kind === kind);

export const reasonsOf = (model, service, feature, kind) =>
  model.reasons.filter(r => r.service === service && r.feature_id === feature && r.kind === kind);
