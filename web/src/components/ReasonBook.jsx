// "이름표와 두 사람 판정" (시연 2장 끝에 접어 둠). 12/5 실제 결과로 바꿈.
// 위: 이 칸(공고 저장 · 쓸 이유)에 나온 이름표의 코드북 정의와 예시(코드북 `예시` 칸, 공개용으로 고쳐 쓴 문장).
// 아래: 두 판정자 일치도(kappa). 숫자는 docs/measurement/결과_v1.md 3장. 줄마다 붙인 코드·응답 원문은 공개하지 않는다
import { useEffect, useState } from "react";
import { parseCsv } from "../lib/data.js";

// 결과 v1 3장 코딩 일치도. 0.6 미만이면 다시 판정 (NFR-07)
const KAPPA = [
  { what: "AI 쓰는 이유", lines: 1911, k: 0.545, note: "0.6에 못 미쳐서 쓰는 이유는 참고 칸으로만 냄" },
  { what: "AI 안 쓰는 이유 (2차)", lines: 62, k: 0.637, note: "1차 0.487 → 기준을 다듬고 한 번 다시 판정" },
  { what: "대학생 답", lines: 116, k: 0.765, note: "갈린 23줄은 한 사람 코드로 정함" },
];
const KAPPA_MIN = 0.6;

export default function ReasonBook({ rows }) {
  const [book, setBook] = useState({});
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/codebook.csv`).then(r => r.text())
      .then(t => setBook(Object.fromEntries(parseCsv(t).map(r => [r.code, r]))));
  }, []);
  const codes = (rows ?? []).filter(r => r.type === "ai_reason" || r.human_count > 0)
    .sort((a, b) => b.ai_episodes_with_code - a.ai_episodes_with_code || b.human_count - a.human_count)
    .filter(r => book[r.code]);

  return (
    <>
      <p>답에서 뗀 말마다 코드북 이름표를 붙여요. 대학생 설문 답도 같은 코드북으로 붙여서, 이름표끼리 견줘요.</p>
      <table className="sheet">
        <thead><tr><th>이름표</th><th>뜻</th><th>예시</th><th>AI 답</th><th>대학생</th></tr></thead>
        <tbody>{codes.map(r => (
          <tr key={r.code}>
            <td><b>{r.name}</b></td>
            <td>{book[r.code].정의}</td>
            <td>“{book[r.code].예시}”</td>
            <td>{r.ai_episodes_with_code}개</td>
            <td>{r.human_count}명</td>
          </tr>
        ))}</tbody>
      </table>

      <p className="cnote">이름표는 두 사람이 따로 붙이고, 얼마나 같게 붙였는지(일치도 κ)를 봐요. 0.6 아래면 다시 판정해요.</p>
      <table className="sheet">
        <thead><tr><th>무엇</th><th>줄</th><th>κ</th><th></th></tr></thead>
        <tbody>{KAPPA.map(x => (
          <tr key={x.what}>
            <td>{x.what}</td>
            <td>{x.lines.toLocaleString()}</td>
            <td><b className={x.k < KAPPA_MIN ? "lo" : ""}>{x.k.toFixed(3)}</b></td>
            <td>{x.note}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="basis">코드북 v1.0.1 · 예시는 공개용으로 고쳐 쓴 문장 · 일치도는 결과 v1 3장</p>
    </>
  );
}
