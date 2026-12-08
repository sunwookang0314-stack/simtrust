// 묻기 장면 (시연 1장). 장 안 박자(step) 0 = 공고 저장 화면과 질문, 1 = 질문이 가상 대학생 AI로 가고 답이 한 글자씩 온다. -1 = 아직 안 온 장.
// 답 문장은 예시 문장이다 (story.js). AI 답 원문은 공개하지 않는다.
// 실제 실행기는 질문 세 개(Q-AI-USE → Q-AI-WHY-USE → Q-AI-NOUSE)를 차례로 보낸다. 여기서는 쓸 이유 질문만 줄여 보여 주고,
// 질문 원문은 "질문과 AI 셋 답 보기"(AllAnswers)에 둔다
import { useEffect, useState } from "react";
import { OpenAiIcon } from "./BrandIcons.jsx";
import Shot from "./Shot.jsx";
import { answerText } from "../lib/story.js";
import { reduceMotion, useSub } from "../lib/motion.js";

function Typer({ text, run }) {
  const [n, setN] = useState(run ? 0 : text.length);
  useEffect(() => {
    if (!run || reduceMotion()) { setN(text.length); return; }
    setN(0);
    const t = setInterval(() => setN(x => { if (x >= text.length) { clearInterval(t); return x; } return x + 1; }), 38);
    return () => clearInterval(t);
  }, [run, text]);
  return <>{text.slice(0, n)}{n < text.length && <i className="caret" />}</>;
}

export default function AskScene({ step, story, service, platform, model }) {
  const sub = useSub(step, step === 1 ? [0, 1100] : [0]);
  const sent = step >= 1;
  const thinking = step === 1 && sub === 0;
  const answering = step === 1 && sub === 1;
  return (
    <div className="askscene">
      <figure className="ask-shot">
        <Shot service={service} platform={platform} feature={story.feature} />
        <figcaption>{story.name} 화면</figcaption>
      </figure>

      <div className={`qmove${sent ? " sent" : ""}`}>
        <div className="qbub">{story.question}</div>
        <small>대학생 설문과 같은 질문</small>
        <div className={`pipe${thinking ? " go" : ""}`} aria-hidden="true"><i /><i /><i /><i /></div>
      </div>

      <div className={`gpt${thinking ? " think" : ""}`}>
        <header><OpenAiIcon size={20} /><b>{model?.name}</b>{thinking ? <em>읽는 중…</em> : <small>{model?.sub}</small>}</header>
        {step <= 0 && <p className="wait">질문을 기다리는 중</p>}
        {step >= 1 && !thinking && (
          <p className="abub big"><Typer text={answerText(story.answers[0])} run={answering} /></p>
        )}
        {step >= 1 && !thinking && <small className="ask-note">예시 문장이에요. 실제 답 원문은 공개하지 않아요</small>}
      </div>
    </div>
  );
}
