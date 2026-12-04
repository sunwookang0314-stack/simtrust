// 한눈에 보기(#/quick)의 평가 과정 장면 (12/4). "어떤 기능이에요" → 이 장면 → 결과.
// 개념 애니메이션(mockup/concept.html)의 AI 동그라미 → 거름망을 본실험 판정 결과(public/data/main/)로 그린다.
// kind: use(쓸 이유, 참고 칸 · 처음 보여 줌) 또는 nouse(안 쓸 이유, 본 판정 칸 · "반대로"로 이어 봄)
// 박자(beat): 0 동그라미 40개 등장 → 1 답 160개가 모임 → 2 그 칸 답('쓸 것 같다' 또는 '안 쓸 것 같다')을 한 동그라미만 켜짐
//             → 3 그 이유 칩이 대학생 거름망 위로 → 4 통과(둘 다 말함) · 걸림(AI만) · 놓친 구멍 깜빡임
// 동그라미 = 페르소나 40명(조건 1·2) 또는 같은 질문 40번(조건 0). 켜지는 동그라미는 이유표 ai_persona_ids에서 읽는다.
// 응답 원문은 쓰지 않는다. 칩 이름은 코드북 이름표
import { useRef } from "react";
import { POOLED, cellOf, reasonsOf } from "../lib/data.js";
import { reduceMotion, useFit, useRamp } from "../lib/motion.js";
import { EVAL_LAST, KIND_SAY } from "../lib/evalText.js";
import { GROUPS, SCALE } from "../lib/results.js";

const W = 1100, H = 600;
const DOT = 26, GAP = 34;                // 동그라미 지름, 간격
const GX0 = 330, GW = 190, DOT_Y0 = 58; // 묶음 4개: 2줄 × 5개
const REST_Y = 300, MESH_Y = 352;
const passY = i => (i % 2 ? 470 : 430);

const dotPos = idx => {
  const g = Math.floor(idx / 10), k = idx % 10;
  return { x: GX0 + g * GW + (k % 5) * GAP + DOT / 2, y: DOT_Y0 + Math.floor(k / 5) * GAP + DOT / 2 };
};
const spread = (n, i, a, b) => (n <= 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1));

/** 조건마다 동그라미 40개의 id (이유표 ai_persona_ids의 플랫폼 뒤 부분과 같은 모양) */
function seatIds(condition) {
  if (condition === "0") return Array.from({ length: 40 }, (_, i) => `C0-${String(i + 1).padStart(2, "0")}`);
  return GROUPS.flatMap(g => Array.from({ length: 10 }, (_, i) => `${g.id}-${String(i + 1).padStart(2, "0")}`));
}
const share = r => (r.ai_episodes ? r.ai_episodes_with_code / r.ai_episodes : 0);
const idsOf = r => (r.ai_persona_ids || "").split(";").map(s => s.split(":").pop()).filter(Boolean);

/** shotName = 화면 전환(view transition)에서 앞 화면 캡처와 이어 줄 이름 */
export default function EvalScene({ beat, model, feature, shot, kind = "nouse", shotName }) {
  const box = useRef(null);
  const scale = useFit(box, W);
  const cell = cellOf(model, POOLED, feature, kind);
  const rows = reasonsOf(model, POOLED, feature, kind);
  const ai = rows.filter(r => r.type === "ai_reason").sort((a, b) => b.ai_episodes_with_code - a.ai_episodes_with_code);
  const holes = rows.filter(r => r.human_count > 0).sort((a, b) => b.human_count - a.human_count);
  const seats = seatIds(model.condition);
  const seatIdx = new Map(seats.map((s, i) => [s, i]));
  const lit = new Set(ai.flatMap(idsOf));
  const nSaid = cell?.ai_episodes ?? 0;
  const say = KIND_SAY[kind];
  const asked = Math.round(SCALE.perFeature * useRamp(beat >= 1, 1800));
  const quick = reduceMotion();

  const holeX = new Map(holes.map((h, i) => [h.code, spread(holes.length, i, 110, W - 110)]));
  const holeW = Math.min(170, (W - 120) / Math.max(holes.length, 1) - 14);
  const passed = ai.filter(r => r.passed === "Y");
  const passIdx = new Map(passed.map((r, i) => [r.code, i]));

  const chipPos = (r, i) => {
    if (beat < 3) {
      const o = dotPos(seatIdx.get(idsOf(r)[0]) ?? 0);
      return { ...o, o: 0, s: 0.3 };
    }
    if (beat >= 4 && r.passed === "Y") return { x: holeX.get(r.code), y: passY(passIdx.get(r.code)), o: 1, s: 0.85 + 0.45 * share(r) };
    // 자주 나온 이유일수록 칩이 크다 (그 칸 AI 답 중 이 이유가 나온 비율)
    return { x: spread(ai.length, i, 380, W - 130), y: REST_Y - (i % 2) * 40, o: 1, s: 0.85 + 0.45 * share(r) };
  };

  return (
    <div className={`ev b${beat}`} ref={box} style={{ height: H * scale }}>
      <div className="ev-stage" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        <div className="ev-shot" style={shotName ? { viewTransitionName: shotName } : undefined}>{shot}</div>
        <div className={`ev-ask${beat >= 1 ? " go" : ""}`} aria-hidden="true"><span>보여 주고<br />물어요</span><b><i /><i /><i /></b></div>

        <p className="ev-count" aria-live="polite">
          {beat < 2
            ? <><b>{asked}</b> / {SCALE.perFeature}개 답 <small className="ev-sub">(40명 × 4화면)</small></>
            : <>{say.count} <b className="no">{nSaid}</b> / {SCALE.perFeature}개 <small className="ev-sub">(40명 × 4화면)</small></>}
        </p>
        {model.condition === "0"
          ? <span className="ev-glab" style={{ left: GX0, top: DOT_Y0 + 2 * GAP + 8, width: GW * 4 - 20 }}>페르소나 없이 같은 질문을 40번</span>
          : GROUPS.map((g, k) => (
            <span key={g.id} className="ev-glab" style={{ left: GX0 + k * GW, top: DOT_Y0 + 2 * GAP + 8, width: 5 * GAP }}>{g.name}</span>
          ))}
        {seats.map((s, i) => {
          const p = dotPos(i), on = lit.has(s);
          const cls = beat >= 2 ? (on ? " lit" : " dim") : beat === 1 ? " talk" : "";
          return (
            <i key={s} className={`ev-dot${cls}`} title={s}
               style={{ left: p.x, top: p.y, width: DOT, height: DOT,
                        animationDelay: beat === 1 ? `${(i % 10) * 90 + Math.floor(i / 10) * 140}ms` : `${i * 18}ms` }} />
          );
        })}

        <div className={`ev-sieve${beat >= 3 ? " on" : ""}`}>
          <div className={`ev-mesh${beat === 4 ? " shake" : ""}`} style={{ top: MESH_Y - 26 }} />
          {holes.map(h => {
            const hit = beat >= 4 && ai.some(r => r.code === h.code && r.passed === "Y");
            const miss = beat >= 4 && !ai.some(r => r.code === h.code);
            return (
              <div key={h.code} className={`ev-hole${hit ? " hit" : ""}${miss ? " miss" : ""}`}
                   style={{ left: holeX.get(h.code), top: MESH_Y, width: holeW }}>
                <span>{h.name || h.code}</span>
                <small>대학생 {h.human_count}명</small>
                {miss && <em>AI가 놓침</em>}
              </div>
            );
          })}
          {holes.length === 0 && <p className="ev-empty" style={{ top: MESH_Y - 10 }}>진짜 대학생 답에서 나온 {say.reason}가 없어요</p>}
          <span className="ev-hlab">진짜 대학생 {cell?.n_humans ?? 0}명이 말한 이유 = 거름망 구멍</span>
        </div>

        <div className="ev-legend" aria-label="그림 기호 설명">
          <span><i className="lg-dot" />AI 40명</span>
          <span><i className="lg-chip" />AI가 말한 이유</span>
          <span><i className="lg-hole" />대학생 이유 구멍</span>
          {beat >= 4 && (
            <>
              <span><i className="lg-pass" />통과(맞힘)</span>
              <span><i className="lg-stuck" />걸림(AI만)</span>
              <span><i className="lg-miss" />놓침</span>
            </>
          )}
        </div>

        {ai.map((r, i) => {
          const p = chipPos(r, i);
          const state = beat >= 4 ? (r.passed === "Y" ? " pass" : " stuck") : "";
          return (
            <div key={r.code} className={`ev-chip${state}`}
                 style={{ left: p.x, top: p.y, opacity: p.o, "--s": p.s,
                          transitionDelay: quick ? "0ms" : `${beat === 3 ? i * 140 : beat === 4 ? (passIdx.get(r.code) ?? 0) * 160 : 0}ms` }}>
              {r.name || r.code}
              {/* 칩 하나 = 이유 종류 하나. 몇 개 답에서 나왔는지 같이 적는다 */}
              <small>답 {r.ai_episodes_with_code}개{beat >= 4 && r.passed !== "Y" ? " · AI만 말함" : ""}</small>
            </div>
          );
        })}
        {beat >= 3 && ai.length === 0 && <p className="ev-noai" style={{ top: REST_Y - 20 }}>부을 AI 이유가 없어요</p>}
      </div>
    </div>
  );
}
