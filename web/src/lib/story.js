// 시연이 따라가는 칸: 공고 저장(F2) · 쓸 이유 · 가상 대학생 AI(조건 2). 12/5 실제 결과(public/data/main/)로 바꾸며 F2로 고정.
// F2를 고른 까닭: 쓸 이유 칸 중 대학생이 21명으로 넉넉하고, 통과(대학생도 말함) · 걸림(AI만) · 놓침(AI가 못 말함)이 다 나온다.
// 쓸 이유는 서술형 답(Q-AI-WHY-USE)이라 "답에서 이유를 칠해 떼어 낸다"를 그대로 보여 줄 수 있다
// (안 쓸 이유는 보기 체크라 떼어 낼 문장이 없다). 쓸 이유는 참고 칸이다 (사전등록 11/24, 본 판정은 안 쓸 이유).
// 답 문장은 실제 AI 답이 아니라 예시 문장이다: 코드북 `예시`·`헷갈리는 예시` 칸과 voices.js AI_SAY(공개용으로 지어낸 문장).
// AI 답 원문은 레포·사이트에 넣지 않는다 (README 약속). 이름표(코드)와 횟수는 실제 결과 reasons.csv에서 읽는다.
// 실제 결과에서 이 칸 AI 이름표는 F2-U01 · F2-U02 · U02 셋뿐이라(답 하나에 이름표 하나), 예시 답도 그 셋만 쓴다.
// 이야기 모양 (칩 만들기 무대 자리): 답 1 = 같은 뜻 두 조각(합치기), 답 2 = 다른 이유 한 조각, 답 3 = 또 다른 이유 두 조각
// quote = 오프닝에 인용하는 말, quoteCode = 그 말의 이름표(답 160개 중 몇 개인지 결과에서 읽는다), voices = 오프닝 배경 말풍선
import { FEATURES } from "./data.js";
import { AI_SAY } from "./voices.js";

export const STORY_MODEL = "c2";
export const STORY_FEATURE = "F2";
export const STORY_KIND = "use";

const STORY = {
  quote: AI_SAY["F2-U01"], quoteCode: "F2-U01",
  voices: ["일단 찜해 두려고", "주말에 몰아서 비교하려고", "지원 체크리스트처럼", "마감 안 놓치려고", "고민되는 공고는 저장", "지원할 것만 남기려고"],
  answers: [
    ["괜찮은 공고를 ", { t: "모아 뒀다가 나중에 비교하며 고를", code: "F2-U01" }, " 것 같아요. ", { t: "일단 찜해 두고 주말에 비교하면", code: "F2-U01" }, " 편할 것 같아요."],
    [{ t: "지원할 공고 목록처럼 저장해 두고 관리할", code: "F2-U02" }, " 것 같아요."],
    [{ t: "마감일을 놓치지 않게 챙길 수 있어서", code: "U02" }, " 쓸 것 같아요. ", { t: "찜해 두면 안 까먹으니까", code: "U02" }, " 좋아요."],
  ],
};

export const answerText = a => a.segs.map(s => (typeof s === "string" ? s : s.t)).join("");

/** 시연 이야기: 질문, 답 셋(segs), 이유 조각 전부(pieces: { id, ans, idx, t, code }) */
export function getStory() {
  const f = STORY_FEATURE;
  const name = FEATURES.find(x => x.id === f).name;
  const answers = STORY.answers.map((segs, i) => ({ id: `a${i + 1}`, segs }));
  const pieces = answers.flatMap(a =>
    a.segs.filter(s => typeof s !== "string").map((s, i) => ({ id: `${a.id}-${i}`, ans: a.id, idx: i, ...s })));
  return {
    feature: f, kind: STORY_KIND, model: STORY_MODEL, name,
    question: `${name}, 쓸 것 같나요?\n쓴다면 뭘 하려고, 뭐가 편할 것 같나요?`,
    quote: STORY.quote, quoteCode: STORY.quoteCode, answers, pieces,
    voices: [...pieces.map(p => p.t), ...STORY.voices],
  };
}
