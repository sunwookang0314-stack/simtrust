// 결과 지도 꺾은선 (12/7). x축 = AI에게 준 정보(그냥 AI → 나이·직업 → 가상 대학생), y축 = 비율(%).
// 선 끝에 이름을 바로 적고(값이 겹치면 위아래로 민다), 점에 올리면 말풍선, 누르면 onPoint. 색은 dataviz 검사 통과(3색, all-pairs)
import { useState } from "react";


/**
 * xs: x축 이름들. series: [{ id, name, color, values: [number|null], dash? }] (값은 0~100)
 * yMax: y축 위끝. bands: [{ from, to, label, cls }] 배경 띠. gap: [위 선 id, 아래 선 id] 사이를 칠하고 차이를 적는다
 */
export default function LineChart({ xs, series, yMax = 100, ticks = [0, 50, 100], bands = [], gap, onPoint, tip, label, w = 640, h = 300 }) {
  const [hover, setHover] = useState(null);
  const W = w, H = h, L = 44, R = 150, T = 18, B = 52;
  const x = i => L + (i * (W - L - R)) / (xs.length - 1);
  const y0 = v => T + (1 - v / yMax) * (H - T - B);
  // 값이 똑같은 선은 겹쳐서 하나가 안 보이니 4px씩 비켜 그린다
  const seen = {};
  const dy = Object.fromEntries(series.map(s => { const k = s.values.join(); seen[k] = (seen[k] ?? -1) + 1; return [s.id, seen[k] * 4]; }));
  const y = (v, id) => y0(v) + (dy[id] ?? 0);

  // 선 끝 이름: 끝 값 순서로 세우고 14px보다 가까우면 아래로 민다
  const ends = series.map(s => {
    const i = s.values.map((v, k) => (v == null ? -1 : k)).filter(k => k >= 0).pop();
    return { s, i, v: s.values[i], ty: y(s.values[i], s.id) + 4 };
  }).filter(e => e.i != null).sort((a, b) => a.ty - b.ty);
  ends.forEach((e, k) => { if (k && e.ty - ends[k - 1].ty < 16) e.ty = ends[k - 1].ty + 16; });

  const path = s => s.values.map((v, i) => (v == null ? null : [x(i), y(v, s.id)]))
    .reduce((d, p, i, arr) => (p ? d + `${d && arr[i - 1] ? "L" : "M"}${p[0]},${p[1]}` : d), "");

  const gapArea = gap && (() => {
    const [hi, lo] = gap.map(id => series.find(s => s.id === id));
    const top = hi.values.map((v, i) => `${x(i)},${y(v)}`), bot = lo.values.map((v, i) => `${x(i)},${y(v)}`).reverse();
    const mid = (hi.values.at(-1) + lo.values.at(-1)) / 2, diff = hi.values.at(-1) - lo.values.at(-1);
    return { pts: [...top, ...bot].join(" "), mid, diff };
  })();

  return (
    <div className="lc" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`}>
        {bands.map(b => (
          <g key={b.label} className={`lc-band ${b.cls ?? ""}`}>
            <rect x={L} y={y(b.to)} width={W - L - R} height={y(b.from) - y(b.to)} />
          </g>
        ))}
        {ticks.map(t => (
          <g key={t} className="lc-grid">
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 8} y={y(t) + 4}>{t}%</text>
          </g>
        ))}
        {xs.map((n, i) => <text key={n} className="lc-x" x={x(i)} y={H - B + 22}>{n}</text>)}
        <text className="lc-xt" x={(L + W - R) / 2} y={H - 6}>AI에게 준 정보 더 많이 →</text>

        {gapArea && (
          <g className="lc-gap">
            <polygon points={gapArea.pts} />
            <text x={x(xs.length - 1) - 12} y={y(gapArea.mid) + 6}>{Math.round(gapArea.diff)}%p 차이</text>
          </g>
        )}

        {series.map(s => (
          <path key={s.id} d={path(s)} className={`lc-line${s.dash ? " dash" : ""}`} style={{ stroke: s.color }} />
        ))}
        {series.map(s => s.values.map((v, i) => v == null ? null : (
          <g key={`${s.id}${i}`} className={`lc-pt${onPoint && !s.dash ? " click" : ""}`}
             onMouseEnter={() => setHover({ s, i, v })} onMouseLeave={() => setHover(null)}
             onClick={() => onPoint && !s.dash && onPoint(s, i)}>
            <circle cx={x(i)} cy={y(v, s.id)} r={14} className="lc-hit" />
            {!s.dash && <circle cx={x(i)} cy={y(v, s.id)} r={5} style={{ fill: s.color }} />}
          </g>
        )))}

        {ends.map(e => (
          <g key={e.s.id} className="lc-end">
            {!e.s.dash && <circle cx={W - R + 14} cy={e.ty - 4} r={4} style={{ fill: e.s.color }} />}
            {e.s.dash && <line x1={W - R + 8} x2={W - R + 20} y1={e.ty - 4} y2={e.ty - 4} style={{ stroke: e.s.color }} />}
            <text x={W - R + 24} y={e.ty}><tspan className="n">{e.s.name}</tspan> {fmt(e.v)}</text>
          </g>
        ))}
      </svg>
      {bands.length > 0 && (
        <div className="lc-key">{bands.map(b => <span key={b.label} className={b.cls}><i />{b.label} {b.from}%+</span>)}</div>
      )}
      {hover && (
        <div className="lc-tip" style={{ left: `${(x(hover.i) / W) * 100}%`, top: `${(y(hover.v) / H) * 100}%` }}>
          {tip ? tip(hover.s, hover.i, hover.v) : <><b>{hover.s.name}</b> {xs[hover.i]} · {fmt(hover.v)}</>}
        </div>
      )}
    </div>
  );
}

// 1.40625 → 1.4, 41.4 → 41.4, 66.67 → 67
const fmt = v => `${v % 1 && (v < 10 || Math.abs(v * 10 - Math.round(v * 10)) < 1e-9) ? v.toFixed(1) : Math.round(v)}%`;
