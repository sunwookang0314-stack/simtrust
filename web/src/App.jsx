import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import Demo from "./pages/Demo.jsx";
import TrustMap from "./pages/TrustMap.jsx";
import Quick from "./pages/Quick.jsx";
import Build from "./pages/Build.jsx";
import Gnb from "./components/Gnb.jsx";

function Layout() {
  return (
    <>
      <Gnb />
      <main className="in"><Outlet /></main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      {/* 12/7 첫 화면(#/) = 직접 해 보기(캡처 넣고 결과 받기). 홈은 없앴다. 위쪽 메뉴는 Quick이 Gnb를 직접 붙인다 (화면 폭이 달라서) */}
      <Route index element={<Quick />} />
      <Route path="quick" element={<Navigate to="/" replace />} />
      {/* 판정 과정(/demo) · 내 분야에 적용(/extend). 결과 지도(/map)는 메뉴에 없고 판정 과정 마지막 버튼으로만 간다 */}
      <Route element={<Layout />}>
        <Route path="demo" element={<Demo />} />
        <Route path="map" element={<TrustMap />} />
        {/* 내 분야에 적용 (12/6 내 분야에 적용하기 + 김민우 #/extend 3사 비교·CSV 뷰어). 옛 주소 #/build도 같은 화면 */}
        <Route path="extend" element={<Build />} />
        <Route path="build" element={<Build />} />
        {/* 11/21 전 주소: 화면 1~5는 시연 한 페이지로 합쳤고, 새 MVP 점검은 뺐다 */}
        {["service", "ask", "extract", "coding"].map(p => <Route key={p} path={p} element={<Navigate to="/demo" replace />} />)}
        <Route path="reasons" element={<Navigate to="/demo?go=sieve" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
