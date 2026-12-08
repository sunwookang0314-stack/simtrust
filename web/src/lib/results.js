// 본실험 판정 결과 (12/4, public/data/main/). 한눈에 보기(#/quick)가 읽는다.
// 시연(#/demo)도 12/5부터 이것을 읽는다. 결과 지도(#/map)는 아직 가짜 견본(data.js, public/data/sample/)을 읽는다.
// 계산기 출력 하나에 조건 0·1·2가 다 들어 있어서, 조건마다 data.js의 모델과 같은 모양으로 나눈다 (cellOf·reasonsOf를 그대로 쓴다)
import { parseCsv, personaCounts } from "./data.js";

const DIR = `${import.meta.env.BASE_URL}data/main/`;

// 검증받은 AI: gpt-5-mini 하나에 주는 정보만 다르다 (결과 v1 2장)
export const CONDITIONS = [
  { id: "c0", condition: "0", name: "그냥 AI", sub: "gpt-5-mini, 페르소나 없음" },
  { id: "c1", condition: "1", name: "나이·직업만 준 AI", sub: "gpt-5-mini에 나이·직업만 알려 줌" },
  { id: "c2", condition: "2", name: "가상 대학생 AI", sub: "gpt-5-mini가 대학생 40명을 연기", persona: true },
];

// 결과 v1 1·2·5장 숫자. perFeature = 조건 하나에서 기능 하나에 대한 답 (40명 × 서비스 2 × 앱·웹, 640 = 160 × 기능 4)
// surveyed = 설문 동의 57명(결과 v1 2장·6장: 응답 60명 중 동의 안 함 3명 뺌). 이유 비교에 들어간 사람은 humans 31명(최근 6개월 써 본 32명 중 정리 시트 31명)
export const SCALE = { surveyed: 57, humans: 31, personas: 40, episodes: 480, perFeature: 160, allFeatures: 640, minHumans: 5 };

// 결과 v1 5·6장 숫자 (판단 불가 칸을 '빈 칸'이 아니라 '긍정 편향·열성 쏠림 근거'로 설명하는 데 쓴다)
export const NOUSE_TOTAL = { c0: 1, c1: 4, c2: 9 };
export const HUMAN_NONUSE = { count: 48, total: 116, pct: 41.4 };
export const USED6M = {
  human: { pct: 43.9, low: 31.8, high: 56.7, n: 57 },
  c2: { pct: 5.1, low: 1.4, high: 9.8 },
  c1: { pct: 1.4, low: 0.0, high: 3.3 },
};
// 결과 v1 8장 탐색 분석 3 (12/5, 강선우). AI에게 기능을 안 써 봤다고 정해 주고 폼 4-6 보기를 고르게 했다.
// '딱히 써볼 생각을 안 해봐서'가 들어간 줄 비율. 사람은 탐색 분석 2의 12/21(Wilson), AI는 페르소나 40명 × 5번 × 기능 4개 = 800줄
export const NOUSE46 = {
  option: "딱히 써볼 생각을 안 해봐서",
  human: { pct: 57.1, low: 36.5, high: 75.5, k: 12, n: 21 },
  c2: { pct: 21.1, low: 18.9, high: 23.3, k: 169, n: 800, top: { option: "다른 앱이나 방법으로 해결해서", pct: 39.0 } },
  c1: { pct: 25.9, low: 24.5, high: 27.4, k: 207, n: 800 },
};

// 4칸 패널 (experiments/personas_nemotron_korea/personas_v2/panel, 할 일 11/17). 조건 1·2 동그라미 묶음
export const GROUPS = [
  { id: "S1", name: "재학 19~22세" },
  { id: "S2", name: "재학 23~25세" },
  { id: "J", name: "취업 준비" },
  { id: "W", name: "직장인" },
];

const num = v => (v === "" || v == null ? null : Number(v));

async function fetchCsvAt(dir, name) {
  const base = dir.startsWith("./") || dir.startsWith("http")
    ? dir
    : `${import.meta.env.BASE_URL}${dir.replace(/^\/+/, "")}`;
  const res = await fetch(`${base.replace(/\/?$/, "/")}${name}`);
  if (!res.ok) throw new Error(`${name}을 못 읽었어요 (${res.status})`);
  return parseCsv(await res.text());
}

const fetchCsv = name => fetchCsvAt(DIR, name);

let cache = null;
let domainsCache = null;
const domainCache = new Map();

// 화면에 보이는 이름만 바꾼다 (코드·숫자·판정은 그대로). 12/6 '기타'(코드북 어느 이유에도 안 맞는 답, U98·C98)가 시연에서 어색해서
const SHOW_NAME = { 기타: "그 밖의 이유" };

function buildConditionModels(conditions, cells, reasons) {
  return conditions.map(c => ({
    ...c,
    cells: cells.filter(x => x.scope === "main" && x.condition === c.condition).map(x => ({
      ...x, n_humans: num(x.n_humans), ai_episodes: num(x.ai_episodes),
      precision: num(x.precision), recall: num(x.recall),
    })),
    reasons: reasons.filter(x => x.scope === "main" && x.condition === c.condition).map(x => ({
      ...x, name: SHOW_NAME[x.name] ?? x.name, human_count: num(x.human_count), n_humans: num(x.n_humans),
      ai_episodes_with_code: num(x.ai_episodes_with_code), ai_episodes: num(x.ai_episodes),
      personas: personaCounts(x.ai_persona_ids),   // 시연 거름망: 이 이유를 말한 동그라미(페르소나)와 횟수
    })),
  }));
}

export function loadDomains() {
  domainsCache ??= fetch(`${import.meta.env.BASE_URL}data/domains.json`).then(res => {
    if (!res.ok) throw new Error(`domains.json을 못 읽었어요 (${res.status})`);
    return res.json();
  });
  return domainsCache;
}

export function loadDomainData(domain) {
  const key = `${domain.id}|${domain.dataDir}`;
  if (!domainCache.has(key)) {
    const conds = domain.conditions ?? CONDITIONS;
    const p = Promise.all([
      fetchCsvAt(domain.dataDir, "cells.csv"),
      fetchCsvAt(domain.dataDir, "reasons.csv"),
    ]).then(([cells, reasons]) => buildConditionModels(conds, cells, reasons));
    domainCache.set(key, p);
  }
  return domainCache.get(key);
}

/** 조건마다 { id, name, cells, reasons }. 판정 칸(scope=main)만 남긴다 */
export function loadMain() {
  cache ??= Promise.all([fetchCsv("cells.csv"), fetchCsv("reasons.csv")]).then(([cells, reasons]) =>
    buildConditionModels(CONDITIONS, cells, reasons));
  return cache;
}
