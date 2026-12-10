import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home.jsx";
import Service from "./pages/Service.jsx";
import Demo from "./pages/Demo.jsx";
import TrustMap from "./pages/TrustMap.jsx";
import { NAV } from "./lib/steps.js";

function Layout() {
  return (
    <>
      <header className="gnb">
        <div className="in">
          <NavLink to="/" className="logo"><i />SimTrust</NavLink>
          <nav aria-label="메뉴">
            {NAV.map(s => <NavLink key={s.path} to={s.path} end={s.end} className={({ isActive }) => (isActive ? "on" : "")}>{s.name}</NavLink>)}
          </nav>
          {/* 가짜 견본·지어낸 예시라는 표시는 화면마다 달지 않고 여기 한 번만 */}
          <span className="demo-pill" title="실제 실험 결과가 나오면 같은 화면에 그대로 바꿔 넣어요">예시 데이터</span>
        </div>
      </header>
      <main className="in"><Outlet /></main>
    </>
  );
}

// 서비스 화면은 단계(올리기·과정·결과)를 주소에 안 담는다. 결과에서 메뉴 "서비스"나 로고를 누르면
// 주소는 그대로지만 새 이동(location.key)이 생기니, 그걸 key로 써서 처음(올리기)부터 다시 연다
function ServiceRoute() {
  return <Service key={useLocation().key} />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<ServiceRoute />} />
        <Route path="intro" element={<Home />} />
        <Route path="demo" element={<Demo />} />
        <Route path="map" element={<TrustMap />} />
        {/* 11/21 전 주소: 화면 1~5는 시연 한 페이지로 합쳤다. 옛 #/service는 아래 *가 새 서비스 화면(/)으로 보낸다 */}
        {["ask", "extract", "coding"].map(p => <Route key={p} path={p} element={<Navigate to="/demo" replace />} />)}
        <Route path="reasons" element={<Navigate to="/demo?go=sieve" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
