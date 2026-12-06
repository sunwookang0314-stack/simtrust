// 화면 0. 메인: 처음 보는 사람이 10초 안에 "무엇을 하는 도구인지" 알게 한다
// 그림 세 칸(묻기 → 견주기 → 알려주기)으로 전체 흐름을 먼저 보여 주고, 시연 장 바로 가기는 아래에 작게
// 12/6 다듬기 (impeccable polish): 세 칸 그림을 실제 실험으로 (AI 셋, 공고 저장 예시, 판정 보류 칸),
//   번호 동그라미·화살표·파란 강조 줄·알약 바로 가기를 빼고, 휴대폰에서 한 줄로 접히게
import { Link } from "react-router-dom";
import { CHAPTERS } from "../lib/steps.js";
import { CONDITIONS, SCALE } from "../lib/results.js";

// 개념 애니메이션은 레포 mockup/에 있어서 개발 서버에는 없다. 공개 주소로 연다
// 12/5 concept.html은 이 화면(site/)으로 넘기는 주소가 되고, 11월 개념 애니메이션은 concept-1111.html로 옮겼다
const CONCEPT_URL = "https://sunwookang0314-stack.github.io/simtrust/mockup/concept-1111.html";

// 2번 칸 예시: 공고 저장 · 쓸 이유 칸의 실제 이름표 (시연이 따라가는 칸과 같음)
const MATCH = [
  { name: "비교하며 고르려고 모아 둠", same: true },
  { name: "놓치지 않게 됨", same: true },
  { name: "지원할 공고 관리", same: false },
];

export default function Home() {
  return (
    <div className="page home">
      <section className="hero">
        <h1>AI가 대신 답한 사용자 의견,<br />믿어도 될까요?</h1>
        <p>요즘은 사용자 조사를 AI에게 시키기도 해요. SimTrust는 AI가 말한 이유를 <b>진짜 대학생 답</b>과 견줘서, 믿어도 되는지 알려 줘요.</p>
      </section>

      <ol className="idea">
        <li>
          <h3>AI에게 물어요</h3>
          <div className="ivis">
            <span className="ibub">공고 저장, 쓸 것 같아요?<br />왜요?</span>
            <ul className="iais">{CONDITIONS.map(c => <li key={c.id}>{c.name}</li>)}</ul>
          </div>
          <p>서비스 화면을 보여 주고 기능마다 쓸 이유, 안 쓸 이유를 물어요</p>
        </li>
        <li>
          <h3>진짜 대학생과 견줘요</h3>
          <div className="ivis">
            <ul className="icmp">
              {MATCH.map(m => <li key={m.name} className={m.same ? "ok" : "no"}><span>{m.name}</span><em>{m.same ? "대학생도 말함" : "AI만 말함"}</em></li>)}
            </ul>
          </div>
          <p>같은 질문에 답한 대학생 {SCALE.humans}명도 그 이유를 말했는지 하나씩 맞춰 봐요</p>
        </li>
        <li>
          <h3>믿어도 되는지 알려줘요</h3>
          <div className="ivis">
            <div className="imap">
              <span className="v-trust">믿고 써도 됨</span>
              <span className="v-ref">참고용</span>
              <span className="v-ask">사람에게 물어볼 것</span>
              <span className="v-none">판정 보류</span>
            </div>
          </div>
          <p>기능마다, AI마다 결과를 지도로 보여 줘요</p>
        </li>
      </ol>

      <div className="cta">
        <Link className="btn pri lg" to="/demo">시연 시작하기 →</Link>
        <Link className="btn lg" to="/map">결과부터 보기</Link>
      </div>
      {/* 12/6 두 갈래: 결과를 보는 사람 / 내 분야 데이터를 채우는 사람 */}
      <p className="home-build">내 서비스에도 써 보고 싶다면 <Link to="/build">내 분야에 적용하기 →</Link></p>

      <nav className="steps-mini" aria-label="시연 장 바로 가기">
        <span>바로 가기</span>
        {CHAPTERS.filter(c => c.no > 0).map(c => <Link key={c.id} to={`/demo?go=${c.id}`}>{c.name}</Link>)}
        <a href={CONCEPT_URL} target="_blank" rel="noreferrer">11월 개념 애니메이션 ↗</a>
      </nav>
    </div>
  );
}
