// 오프닝 (시연 0장, 11/21). 과정을 보여 주기 전에 "이 말 믿어도 돼?"라는 질문을 먼저 던진다.
// 장 안 박자(step) 0 = 가상 대학생 AI 답 160개가 깔리고 가장 많이 나온 이유를 인용, 1 = 큰 질문.
// 인용 횟수는 실제 결과(public/data/main/reasons.csv, 공고 저장 · 쓸 이유 · 조건 2)에서 인용한 이유의 이름표 행.
// 인용 문장과 배경 말풍선은 예시 문장이다 (story.js). AI 답 원문은 공개하지 않는다
import { useRamp } from "../lib/motion.js";

// 말풍선 자리 (가로 %, 세로 %). 가운데 인용 카드 자리는 비운다
const SPOTS = Array.from({ length: 30 }, (_, i) => {
  const col = i % 6, row = Math.floor(i / 6);
  return { x: 4 + col * 16 + ((row * 7 + col * 3) % 6), y: 4 + row * 19 + ((col * 5) % 7) };
}).filter(p => !(p.x > 18 && p.x < 74 && p.y > 14 && p.y < 80));

export default function HookScene({ step, story, top, modelName }) {
  const on = step >= 0;
  const n = Math.round((top?.ai_episodes ?? 0) * useRamp(on, 1600));
  return (
    <div className={`hook${on ? " on" : ""}${step >= 1 ? " asked" : ""}`}>
      <div className="voices" aria-hidden="true">
        {SPOTS.map((p, i) => (
          <span key={i} style={{ left: `${p.x}%`, top: `${p.y}%`, transitionDelay: `${(i * 53) % 1400}ms` }}>
            {story.voices[i % story.voices.length]}
          </span>
        ))}
      </div>
      <div className="hook-main">
        <p className="hook-count"><b>{n}</b>번</p>
        <p className="hook-lead">{modelName}에게 "{story.name}, 왜 쓸 것 같아요?"라고 물었어요</p>
        <blockquote>
          “{story.quote}”
          <small>{top ? `답 ${top.ai_episodes}개 중 ${top.ai_episodes_with_code}개가 이런 이유를 댔어요 · 문장은 예시` : ""}</small>
        </blockquote>
        <h2 className="hook-q">이 말, 믿고 서비스를 만들어도 될까요?</h2>
        <p className="hook-sub">진짜 대학생 답과 하나하나 견줘 볼게요.</p>
      </div>
    </div>
  );
}
