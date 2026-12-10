// 올린 캡처가 어떤 기능 화면인지 알아본다 (서비스 화면, 11/25).
// 1) 화면 글자 읽기(OCR, tesseract.js): 캡처 속 글자에서 기능 낱말을 찾아 가장 많이 걸린 기능
// 2) 글자로 못 정하면 파일 이름의 낱말
// 3) 그것도 없으면 마감 알림으로 두고 "확실하지 않다"고 알린다
// 서버도 API 키도 없이 브라우저 안에서 돈다. 글자 읽는 엔진과 한국어 데이터는 처음 한 번 CDN(jsdelivr)에서 받아 브라우저에 저장한다
import { createWorker } from "tesseract.js";

// 기능마다 화면에 흔히 나오는 낱말 (링커리어·캠퍼스픽 화면 문구 기준, lib/services.js)
const WORDS = {
  F1: ["검색", "필터", "정렬", "조건", "분야", "지역", "search", "filter"],
  // 'D-'(D-day)·'save'는 뺐다: 파일 이름 'untitled-1'·'saved-…', 공고 카드마다 붙는 D-day 표시에도 걸려서
  F2: ["스크랩", "저장", "찜", "북마크", "보관", "scrap", "bookmark"],
  F3: ["알림", "마감", "푸시", "alarm", "notification", "deadline"],
  F4: ["추천", "인기", "맞춤", "금주", "recommend", "popular"],
};
const OCR_LIMIT = 15000;   // 글자 읽기를 기다리는 최대 시간(ms). 넘으면 파일 이름으로

let worker = null;
/** 글자 읽기 엔진을 미리 깨워 둔다(첫 다운로드가 몇 초 걸린다). 서비스 화면에 들어오면 부른다 */
export const warmup = () => (worker ??= createWorker(["kor", "eng"]).catch(e => { worker = null; throw e; }));

/** 글에서 기능별로 걸린 낱말. 가장 많이 걸린 기능과 그 낱말들, 없으면 null */
function pick(text) {
  const t = text.normalize("NFC").replace(/\s+/g, "").toLowerCase();
  const scored = Object.entries(WORDS)
    .map(([f, ws]) => [f, ws.filter(w => t.includes(w.toLowerCase()))])
    .sort((a, b) => b[1].length - a[1].length);
  const [best, second] = scored;
  if (!best[1].length || best[1].length === second[1].length) return null;   // 하나도 없거나 비기면 못 정한 걸로
  return { feature: best[0], words: best[1] };
}

const timeout = ms => new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms));

// 엔진은 하나라 일이 줄을 선다. 앞 업로드를 아직 읽는 중에 새로 올리면 그 엔진을 끄고 새로 띄운다(안 그러면 새 업로드가 밀린다)
let busy = null;
function drop(wp) {
  if (worker === wp) worker = null;
  wp.then(w => w.terminate()).catch(() => {});
}

/** 캡처 파일 → { feature, how: "screen" | "name" | "unsure", words } */
export async function detectFeature(file) {
  if (busy) drop(busy);
  const wp = warmup();
  busy = wp;
  try {
    const w = await Promise.race([wp, timeout(OCR_LIMIT)]);
    const { data } = await Promise.race([w.recognize(file), timeout(OCR_LIMIT)]);
    const hit = pick(data.text);
    if (hit) return { ...hit, how: "screen" };
  } catch { /* 엔진을 못 받았거나, 너무 오래 걸리거나, 새 업로드에 밀려 꺼졌으면 파일 이름으로 */ }
  finally { if (busy === wp) busy = null; }
  const byName = pick(file.name);
  if (byName) return { ...byName, how: "name" };
  return { feature: "F3", how: "unsure", words: [] };
}
