// 결과 지도 점 그림 (12/7). 100칸 = 100%, 한 칸 = 1%. 끝수는 마지막 칸을 그만큼만 칠한다 (0.2%면 한 칸의 5분의 1)
// 대학생과 AI를 같은 크기 판에 놓아서 '얼마나 비었나'를 숫자 없이 보이게 한다

/** groups: [{ id, name, pct, count, total, human? }] */
export default function DotGrid({ groups, label }) {
  return (
    <div className="dg" role="img" aria-label={label}>
      {groups.map(g => (
        <figure key={g.id} className={`dg-one${g.human ? " human" : ""}`}>
          <div className="dg-grid" title={`${g.name}: ${g.count}/${g.total} · ${g.pct.toFixed(1)}%`}>
            {Array.from({ length: 100 }, (_, k) => {
              const fill = Math.min(1, Math.max(0, g.pct - k));
              return <i key={k}>{fill > 0 && <b style={{ width: `${fill * 100}%` }} />}</i>;
            })}
          </div>
          <figcaption>
            <strong>{g.pct.toFixed(1)}%</strong>
            <span>{g.name}</span>
            <em>{g.count}/{g.total}</em>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
