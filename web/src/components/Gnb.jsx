// 위쪽 메뉴 (12/7). 모든 화면에 같은 메뉴 셋을 고정한다: 직접 해 보기(#/) · 판정 과정(#/demo) · 내 분야에 적용(#/extend)
// 결과 지도(#/map)는 메뉴에 없다. 캡처를 넣기 전에 결과부터 보는 길을 없애고, 판정 과정 마지막 버튼으로만 간다
import { NavLink } from "react-router-dom";
import { NAV } from "../lib/steps.js";

export default function Gnb({ right, onHome }) {
  return (
    <header className="gnb">
      <div className="in">
        <NavLink to="/" className="logo" onClick={onHome}><i />SimTrust</NavLink>
        <nav aria-label="메뉴">
          {NAV.map(s => (
            <NavLink key={s.path} to={`/${s.path}`} end className={({ isActive }) => (isActive ? "on" : "")}
                     onClick={s.path === "" ? onHome : undefined}>
              {s.name}
            </NavLink>
          ))}
        </nav>
        {right}
      </div>
    </header>
  );
}
