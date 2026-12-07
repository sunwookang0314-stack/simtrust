// 결과 지도 산점도 (12/7). 가로 = 찾음, 세로 = 맞음. 판정 규칙(둘 다 70%↑ 믿고 써도 됨, 둘 다 50%↑ 참고용)을 구역으로 칠해서
// 점이 놓인 구역이 곧 판정이다. 같은 기능의 AI 셋(조건 0→1→2)을 화살표로 잇는다. 같은 자리에 겹친 AI는 점 하나에 이름을 모아 적는다
import { useState } from "react";

const W = 620, H = 460, L = 56, R = 28, T = 20, B = 56;
const px = v => L + (v / 100) * (W - L - R);
const py = v => T + (1 - v / 100) * (H - T - B);

/** feats: [{ id, name, color, pts: [{ model, short, x, y, verdict }] }] (pts는 조건 순서) */
export default function ZoneScatter({ feats, onPoint, label }) {
  const [hover, setHover] = useState(null);
  // 기능마다 같은 자리 점 묶기
  const groups = feats.flatMap(f => {
    const g = [];
    f.pts.forEach(p => {
      const same = g.find(q => q.x === p.x && q.y === p.y);
      same ? same.list.push(p) : g.push({ f, x: p.x, y: p.y, list: [p] });
    });
    return g;
  });
  return (
    <div className="zs" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`}>
        <defs>
          {feats.map(f => (
            <marker key={f.id} id={`zs-arrow-${f.id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: f.color }} />
            </marker>
          ))}
        </defs>
        {/* 구역: 참고용(50↑ 둘 다) 위에 믿고 써도 됨(70↑ 둘 다) */}
        <rect className="zs-z ref" x={px(50)} y={py(100)} width={px(100) - px(50)} height={py(50) - py(100)} />
        <rect className="zs-z trust" x={px(70)} y={py(100)} width={px(100) - px(70)} height={py(70) - py(100)} />
        <text className="zs-zl trust" x={px(70) + 8} y={py(100) + 18}>믿고 써도 됨</text>
        <text className="zs-zl ref" x={px(50) + 8} y={py(100) + 18}>참고용</text>
        <text className="zs-zl ask" x={px(0) + 8} y={py(0) - 10}>사람에게 물어볼 것</text>

        {[0, 50, 70, 100].map(t => (
          <g key={t} className="zs-ax">
            <line x1={px(t)} x2={px(t)} y1={py(0)} y2={py(100)} />
            <line x1={px(0)} x2={px(100)} y1={py(t)} y2={py(t)} />
            <text x={px(t)} y={py(0) + 18} textAnchor="middle">{t}%</text>
            <text x={px(0) - 8} y={py(t) + 4} textAnchor="end">{t}%</text>
          </g>
        ))}
        <text className="zs-at" x={(px(0) + px(100)) / 2} y={H - 8} textAnchor="middle">찾음 → 대학생 이유 중 AI도 말함</text>
        <text className="zs-at" transform={`translate(14 ${(py(0) + py(100)) / 2}) rotate(-90)`} textAnchor="middle">맞음 → AI 이유 중 대학생도 말함</text>

        {/* 조건 0→1→2로 자리가 바뀌면 화살표 */}
        {feats.map(f => f.pts.slice(1).map((p, k) => {
          const a = f.pts[k];
          if (a.x === p.x && a.y === p.y) return null;
          const dx = px(p.x) - px(a.x), dy = py(p.y) - py(a.y), d = Math.hypot(dx, dy) || 1, cut = 12;
          return <line key={`${f.id}${k}`} className="zs-arrow" style={{ stroke: f.color }} markerEnd={`url(#zs-arrow-${f.id})`}
                       x1={px(a.x) + (dx / d) * cut} y1={py(a.y) + (dy / d) * cut} x2={px(p.x) - (dx / d) * cut} y2={py(p.y) - (dy / d) * cut} />;
        }))}

        {groups.map(g => {
          const cx = px(g.x), cy = py(g.y), left = g.x > 60;
          return (
            <g key={`${g.f.id}${g.x}${g.y}`} className={`zs-pt${onPoint ? " click" : ""}`}
               onMouseEnter={() => setHover(g)} onMouseLeave={() => setHover(null)} onClick={() => onPoint?.(g.f, g.list[g.list.length - 1])}>
              <circle cx={cx} cy={cy} r={16} className="zs-hit" />
              <circle cx={cx} cy={cy} r={8} style={{ fill: g.f.color }} />
              <text x={cx + (left ? -14 : 14)} y={cy - 2} textAnchor={left ? "end" : "start"}>
                <tspan className="n">{g.f.name}</tspan>
                <tspan x={cx + (left ? -14 : 14)} dy="15" className="m">{g.list.length === feats[0].pts.length ? "AI 셋 다" : g.list.map(p => p.short).join("·")}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
      {hover && (
        <div className="lc-tip" style={{ left: `${(px(hover.x) / W) * 100}%`, top: `${(py(hover.y) / H) * 100}%` }}>
          <b>{hover.f.name}</b> 맞음 {Math.round(hover.y)}% · 찾음 {Math.round(hover.x)}%<br />{hover.list.map(p => `${p.model} ${p.verdict}`).join(" · ")}
        </div>
      )}
    </div>
  );
}
