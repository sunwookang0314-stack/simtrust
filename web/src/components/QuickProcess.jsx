// 서비스 화면의 짧은 과정. 발표 시연 0~3장(묻기 → 칩 만들기 → 거름망 → 판정 도장)을 한 화면, 약 9초로 줄였다.
// 결과 카드의 칩이 여기서 만들어지는 걸 보여 준다. 박자는 저절로 넘어가고, 끝나면 onDone(결과로)
// 박자: 0 기능 알아보기(화면 글자 읽기가 끝날 때까지 기다림) → 1 AI 10명에게 묻기 → 2 이유 뽑기 → 3 대학생 답과 맞춰 보기 → 4 결론
import { useEffect, useState } from "react";
import { PERSONAS } from "../lib/personas.js";
import { reasonName, splitSide } from "../lib/svc.js";
import { SAY_EASY, verdictKey } from "../lib/verdict.js";

const STEPS = ["기능 알아보기", "AI에게 묻기", "이유 뽑기", "대학생 답과 맞춰 보기", "결론"];
const BEAT_MS = [1600, 1900, 1700, 2000, 2200];   // 박자마다 머무는 시간(ms). 0박자는 기능을 알아낸 뒤부터 센다
const SIDES = [{ kind: "use", name: "쓸 이유" }, { kind: "nouse", name: "안 쓸 이유" }];
const stagger = i => ({ animationDelay: `${i * 70}ms` });
const quote = ws => ws.map(w => `‘${w}’`).join("·");

/** found = lib/detect.js 결과({ feature, how, words }), 아직 읽는 중이면 null */
export default function QuickProcess({ img, fname, feature, found, model, onDone }) {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (beat === 0 && !found) return;   // 어떤 기능인지 알아낼 때까지 첫 박자에 머문다
    const t = setTimeout(() => (beat < STEPS.length - 1 ? setBeat(beat + 1) : onDone()), BEAT_MS[beat]);
    return () => clearTimeout(t);
  }, [beat, found, onDone]);

  const sides = model ? SIDES.map(s => ({ ...s, ...splitSide(model, feature, s.kind) })) : [];
  const episodes = sides[0]?.cell?.ai_episodes ?? 120;
  // 낱말 뒤에 조사를 붙이지 않는 꼴로 쓴다(받침에 따라 를/을, 로/으로가 갈려서 틀리기 쉽다)
  const look = !found ? { title: "어떤 기능인지 화면 글자를 읽는 중이에요", sub: "처음 한 번은 몇 초 걸려요" }
    : found.how === "screen" ? { title: `‘${fname}’ 화면이네요`, sub: `화면에서 ${quote(found.words)} 글자를 읽었어요` }
    : found.how === "name" ? { title: `‘${fname}’ 화면 같아요`, sub: `화면 글자로는 알 수 없어서, 파일 이름에 있는 ${quote(found.words)} 글자를 보고 짐작했어요` }
    : { title: "어떤 기능인지 잘 모르겠어요", sub: "일단 ‘마감 알림’ 기능으로 볼게요. 결과 화면에서 맞는 기능을 골라 주세요" };
  const head = [
    look,
    { title: `대학생처럼 답하는 AI ${PERSONAS.length}명에게 물었어요`, sub: "“이 기능, 쓸 것 같아요? 왜요?” 한 명에게 여러 번 물었어요" },
    { title: `답 ${episodes}개에서 이유를 뽑았어요`, sub: "자주 나온 이유부터 모았어요" },
    { title: "진짜 대학생 답과 맞춰 봤어요", sub: "파랑 = 대학생도 말함 · 회색 = AI만 말함 · 빨강 = AI가 놓침" },
    { title: "그래서, AI 말을 믿어도 될까요?", sub: "" },
  ][beat];

  return (
    <div className="qp" aria-live="polite">
      <div className={`qp-shot${beat === 0 ? " scan" : ""}`}><img src={img} alt="올린 캡처" /></div>
      <div>
        <ol className="qp-steps">
          {STEPS.map((s, i) => <li key={s} className={i < beat ? "past" : i === beat ? "on" : ""}>{s}</li>)}
        </ol>
        <h2 key={head.title}>{head.title}</h2>
        <p className="qp-sub">{head.sub}</p>

        <div className="qp-stage">
          {beat === 0 && found && <span className={`qp-tag${found.how === "unsure" ? " unsure" : ""}`}><small>{found.how === "unsure" ? "일단" : "기능"}</small>{fname}</span>}
          {beat === 1 && (
            <div className="qp-ppl">
              {PERSONAS.map((p, i) => <span key={p.n} style={stagger(i)}><i>{p.n.slice(1)}</i>{p.a}살</span>)}
            </div>
          )}
          {beat >= 2 && (
            <div className="qp-cols">
              {sides.map(s => (
                <section key={s.kind} className="qp-col">
                  <h3>{s.name}</h3>
                  <div className="qp-chips">
                    {s.ai?.map((r, i) => (
                      <span key={r.code} style={stagger(i)} className={beat >= 3 ? (r.human_count > 0 ? "ok" : "no") : ""}>{reasonName(r)}</span>
                    ))}
                    {beat >= 3 && s.missed?.map((r, i) => <span key={r.code} style={stagger(i)} className="miss">{reasonName(r)}</span>)}
                  </div>
                  {beat >= 4 && s.verdict && <p className={`qp-stamp v-${verdictKey(s.verdict)}`}>{SAY_EASY[s.verdict]}</p>}
                </section>
              ))}
            </div>
          )}
        </div>
        {found && <button className="btn ghost" onClick={onDone}>결과 바로 보기 →</button>}
      </div>
    </div>
  );
}
