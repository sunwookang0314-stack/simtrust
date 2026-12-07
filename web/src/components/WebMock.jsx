// 발표용 첫 화면의 공고 사이트 그림 (12/2, 맥 사파리·크롬 창 모양). 특정 회사 사이트가 아니라 공고 사이트에 흔히 있는 모양이다.
// 우리가 조사한 기능 자리만 누를 수 있다: 마감 알림(종), 검색·필터, 추천 공고, 저장(내 스크랩). 메뉴·공고 목록 등은 그림일 뿐이다.
// 누를 수 있는 곳은 작은 점이 숨 쉬듯 빛나고, 올리면 테두리와 이름이 뜬다 (.am-hot, .am-dot 스타일은 같이 쓴다)
const HOT = { F1: "검색·필터", F2: "공고 저장", F3: "마감 알림", F4: "추천 공고" };

function Hot({ id, onPick, disabled, className = "", children }) {
  return (
    <button type="button" className={`am-hot ${className}`} onClick={() => onPick(id)} disabled={disabled}
            aria-label={`${HOT[id]} 결과 보기`} data-label={HOT[id]}>
      {children}
      <i className="am-dot" aria-hidden="true" />
    </button>
  );
}

const POSTS = [
  ["2026 겨울 대학생 서포터즈 모집", "대외활동 · 마케팅", "D-9"],
  ["청년 창업 아이디어 공모전", "공모전 · 기획", "D-15"],
  ["데이터 분석 체험형 인턴", "인턴 · IT", "D-6"],
  ["지역 상생 봉사단 2기", "대외활동 · 봉사", "D-21"],
];

export default function WebMock({ onPick, disabled = false }) {
  return (
    <div className="wm-window" aria-label="공고 사이트 화면">
      <div className="wm-chrome" aria-hidden="true">
        <span className="wm-lights"><i /><i /><i /></span>
        <span className="wm-tab">공고모아 · 대외활동·공모전·인턴</span>
        <span className="wm-url">gonggomoa.example</span>
      </div>

      <div className="wm-page">
        <div className="wm-top">
          <b className="wm-logo">공고모아</b>
          <span className="wm-nav" aria-hidden="true"><i className="on">대외활동</i><i>공모전</i><i>인턴</i><i>채용</i></span>
          <Hot id="F3" onPick={onPick} disabled={disabled} className="wm-bell-hot">
            <span className="am-bell" />
            <span className="am-toast">스크랩한 공고 마감 <em>D-1</em></span>
          </Hot>
          <span className="wm-me" aria-hidden="true" />
        </div>

        <div className="wm-body">
          <div className="wm-main">
            <Hot id="F1" onPick={onPick} disabled={disabled} className="wm-search-hot">
              <span className="am-search">관심 있는 공고를 검색해 보세요</span>
              <span className="am-chips"><i>분야 ▾</i><i>지역 ▾</i><i>대상 ▾</i><i>활동 기간 ▾</i><i>마감순 ▾</i></span>
            </Hot>

            <Hot id="F4" onPick={onPick} disabled={disabled} className="wm-rec-hot">
              <span className="am-sec">이번 주 추천 공고</span>
              <span className="am-cards wm-cards">
                {["대학생 서포터즈", "SW 아이디어 공모전", "하계 인턴십", "브랜드 기자단"].map((t, i) => (
                  <i key={t} className={`c${i % 3}`}><b>{t}</b><small>D-{[5, 12, 3, 8][i]}</small></i>
                ))}
              </span>
            </Hot>

            <div className="wm-list" aria-hidden="true">
              <span className="am-sec">전체 공고</span>
              {POSTS.map(([t, tag, d]) => <span key={t} className="wm-post"><b>{t}</b><small>{tag}</small><em>{d}</em></span>)}
            </div>
          </div>

          <aside className="wm-side">
            <Hot id="F2" onPick={onPick} disabled={disabled} className="wm-save-hot">
              <span className="am-sec">내 스크랩 <small>3</small></span>
              {["대학생 마케터 3기", "환경 공모전", "IT 기업 체험형 인턴"].map(t => (
                <span key={t} className="am-row">{t}<em>★</em></span>
              ))}
            </Hot>
            <div className="wm-ad" aria-hidden="true"><b>이번 달 인기 분야</b><span>마케팅 · IT · 디자인</span></div>
          </aside>
        </div>
      </div>
    </div>
  );
}
