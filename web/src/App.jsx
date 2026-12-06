import { Navigate, NavLink, Outlet, Route, Routes } from "react-router-dom";
import Demo from "./pages/Demo.jsx";
import TrustMap from "./pages/TrustMap.jsx";
import Quick from "./pages/Quick.jsx";
import Extend from "./pages/Extend.jsx";
import { NAV } from "./lib/steps.js";

function Layout() {
  return (
    <>
      <header className="gnb">
        <div className="in">
          <NavLink to="/quick" className="logo"><i />SimTrust</NavLink>
          <nav aria-label="메뉴">
            {NAV.map(s => <NavLink key={s.path} to={s.path} className={({ isActive }) => (isActive ? "on" : "")}>{s.name}</NavLink>)}
          </nav>
          {/* 12/5 시연·결과 지도까지 실제 결과로 바꿔서 '예시 데이터' 표시를 뺐다. 예시 문장은 그 자리에 적는다 */}
        </div>
      </header>
      <main className="in"><Outlet /></main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      {/* 기본 시연용 트랙: 위쪽 메뉴 없이 화면을 꽉 채운다. 루트(#/)도 여기로 통일 */}
      <Route index element={<Navigate to="/quick" replace />} />
      <Route path="quick" element={<Quick />} />
      {/* 자세히 보기 시연용 트랙 (Q&A·심사위원용): 시연(/demo) · 결과 지도(/map) */}
      <Route element={<Layout />}>
        <Route path="demo" element={<Demo />} />
        <Route path="map" element={<TrustMap />} />
        <Route path="extend" element={<Extend />} />
        {/* 11/21 전 주소: 화면 1~5는 시연 한 페이지로 합쳤고, 새 MVP 점검은 뺐다 */}
        {["service", "ask", "extract", "coding"].map(p => <Route key={p} path={p} element={<Navigate to="/demo" replace />} />)}
        <Route path="reasons" element={<Navigate to="/demo?go=sieve" replace />} />
        <Route path="*" element={<Navigate to="/quick" replace />} />
      </Route>
    </Routes>
  );
}
