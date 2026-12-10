// SimTrust 폼 B(사용 경험 설문) 자동 생성 스크립트
// 사용법: script.google.com → 새 프로젝트 → 기본 코드(function myFunction)를 지우고 이 코드 전체 붙여넣기
//        → 함수 선택에서 createSurvey → 실행 (배포 버튼은 누르지 않는다)
// 실행이 끝나면 아래 "실행 로그"에 편집 링크와 응답 링크가 찍힌다. 폼은 내 구글 드라이브에도 생긴다.
// 다시 실행하면 폼이 새로 하나 더 생긴다. 예전 폼은 구글 드라이브에서 지운다.

// 응답자에게 보이는 마감일과 문의처. 대괄호 없이 적는다 (대괄호가 있으면 실행이 멈춘다)
const DEADLINE = '2026-10-31';
const CONTACT = 'sunwookang0314@gmail.com';

// 기억을 끌어내는 도입 질문 보기. 두 서비스에서 실제로 찾는 것들
const PURPOSES = [
  '대외활동·서포터즈',
  '공모전',
  '인턴·채용 공고',
  '동아리·학회',
  '합격 후기·자소서',
  '커뮤니티 글',
  '기타',
];

// 불편했던 곳 체크박스 보기. 두 서비스 화면을 직접 보고 실제 메뉴 이름에 맞춰 고칠 것
const PAIN_AREAS = [
  '가입·로그인',
  '관심 분야 설정',
  '공고 검색·필터',
  '공고 목록 보기',
  '공고 상세 내용 확인',
  '저장(스크랩)',
  '알림',
  '기타',
  '불편했던 곳 없음',
];

function createSurvey() {
  // 자리표시자를 안 채운 채로 만들면 설명에 "[마감일]"이 그대로 찍히니 미리 막는다
  if (DEADLINE.includes('[') || CONTACT.includes('[')) {
    throw new Error('맨 위 DEADLINE과 CONTACT를 대괄호 없이 채워주세요.');
  }

  // ── 안내·동의 (첫 페이지) ──
  const form = FormApp.create('대외활동·공모전·취업 공고 서비스 사용 경험 설문');
  form.setDescription(
    '안녕하세요. 한성대학교 오픈소스 프로젝트 팀 SimTrust입니다.\n\n' +
    '대외활동·공모전·취업 공고 서비스를 쓰면서 불편했던 점을 모으고 있습니다. ' +
    '응답은 연구에만 쓰고, 이름이나 연락처는 받지 않습니다. ' +
    '원문은 공개하지 않고 익명으로 정리한 결과만 공개합니다.\n\n' +
    '중간에 그만두셔도 괜찮습니다.\n\n' +
    `소요 시간 5분 안팎 / 마감 ${DEADLINE} / 문의 ${CONTACT}`
  );
  form.setProgressBar(true);
  // 제출 버튼을 누른 뒤에 뜨는 문구
  form.setConfirmationMessage('응답해주셔서 감사합니다.');

  // 동의 안 하면 바로 제출(종료)
  const consent = form.addMultipleChoiceItem()
    .setTitle('설문 참여에 동의하시나요?')
    .setRequired(true);
  consent.setChoices([
    consent.createChoice('동의합니다', FormApp.PageNavigationType.CONTINUE),
    consent.createChoice('동의하지 않습니다', FormApp.PageNavigationType.SUBMIT),
  ]);

  // ── 기본 정보 ──
  form.addPageBreakItem().setTitle('기본 정보');

  form.addMultipleChoiceItem()
    .setTitle('학년')
    .setRequired(true)
    .setChoiceValues(['1학년', '2학년', '3학년', '4학년', '졸업유예', '졸업', '기타']);

  form.addMultipleChoiceItem()
    .setTitle('전공 계열')
    .setRequired(true)
    .setChoiceValues(['인문', '사회', '경영·경제', '공학', '자연', '예체능', '기타']);

  // 분기 없이 확인용으로만 쓴다
  form.addMultipleChoiceItem()
    .setTitle('대외활동·공모전·취업 공고를 찾아보신 적이 있나요?')
    .setRequired(true)
    .setChoiceValues(['있다', '없다']);

  // 체크박스는 구글폼에서 분기를 못 건다. 정보용으로만 쓰고, 분기는 다음 섹션 객관식으로 한다
  // 서비스를 여러 개 섞은 건 뭘 조사하는지 티가 덜 나게 하려는 것
  form.addCheckboxItem()
    .setTitle('최근 6개월 안에 써보신 서비스를 모두 골라주세요.')
    .setRequired(true)
    .setChoiceValues([
      '링커리어', '에브리커리어(캠퍼스픽)', '위비티', '캐치', '씽굿', '올콘',
      '사람인', '잡코리아', '기타', '없음',
    ]);

  // ── 서비스 선택 (분기) ──
  form.addPageBreakItem()
    .setTitle('서비스 선택')
    .setHelpText('여기서부터는 서비스 한 곳에 대해서만 여쭙니다. 최근 6개월 기준입니다.');

  // 보기마다 이동할 섹션을 걸어야 해서, 섹션들을 다 만든 뒤에 보기를 채운다
  const pick = form.addMultipleChoiceItem()
    .setTitle('해당하는 것을 골라주세요.')
    .setRequired(true);

  // ── 캠퍼스픽·링커리어 섹션 (정답지용) ──
  const campuspickPage = addServiceSection(form, '에브리커리어(캠퍼스픽)', '캠퍼스픽');
  const linkareerPage = addServiceSection(form, '링커리어', '링커리어');

  // ── 다른 서비스 섹션 (문서의 섹션 7. 정답지 아님, 분야 자료용) ──
  const otherPage = form.addPageBreakItem()
    .setTitle('다른 서비스')
    .setHelpText('주로 쓰신 서비스에 대해 여쭙니다. 최근에 썼던 때를 떠올리며 답해주세요.');

  form.addTextItem()
    .setTitle('주로 쓰신 서비스는 무엇인가요?')
    .setHelpText('쓰신 서비스가 없다면 "없음"이라고 적어주세요.')
    .setRequired(true);

  // "없음"이라고 답한 사람도 넘어갈 수 있게 필수로 걸지 않는다
  form.addCheckboxItem()
    .setTitle('그 서비스에서 주로 무엇을 찾으셨나요?')
    .setChoiceValues(PURPOSES);

  form.addParagraphTextItem().setTitle('그 서비스에서 불편했던 점은 무엇인가요?');
  form.addParagraphTextItem().setTitle('그 서비스에 원했던 점이 있나요?');

  // ── 마무리 섹션 (문서의 섹션 6. 맨 끝에 둬야 자동으로 제출된다) ──
  // 여기서 "감사합니다"를 띄우면 끝난 줄 알고 제출 전에 탭을 닫는 사람이 생긴다
  const endPage = form.addPageBreakItem()
    .setTitle('마무리')
    .setHelpText('아래 [제출] 버튼을 눌러야 응답이 저장됩니다.');

  // 분기 연결: 서비스 선택 보기 → 각 섹션
  // "둘 다 썼다면"은 덜 찬 쪽에 붙인다. 운영하면서 한쪽이 먼저 차면 편집 화면에서 옮긴다
  pick.setChoices([
    pick.createChoice('캠퍼스픽을 써봤다 (둘 다 썼다면 이것을 선택)', campuspickPage),
    pick.createChoice('링커리어만 써봤다', linkareerPage),
    pick.createChoice('둘 다 안 써봤다', otherPage),
  ]);

  // setGoToPage는 "이 구분선 바로 앞 섹션이 끝나면 어디로 갈지"를 정한다
  // 캠퍼스픽 다음 구분선(링커리어)에 걸면 → 캠퍼스픽 끝나고 마무리로 바로 간다
  linkareerPage.setGoToPage(endPage);
  // 링커리어 다음 구분선(다른 서비스)에 걸면 → 링커리어 끝나고 마무리로 바로 간다
  otherPage.setGoToPage(endPage);
  // 다른 서비스 다음은 원래 마무리라서 따로 안 건다

  Logger.log('편집 링크: ' + form.getEditUrl());
  Logger.log('응답 링크(이걸 뿌리면 된다): ' + form.getPublishedUrl());
}

// 캠퍼스픽·링커리어 섹션은 서비스 이름만 다르고 문항이 같아서 함수 하나로 만든다
// title은 섹션 제목, name은 문항 앞에 붙는 짧은 이름
// 문항 제목 앞에 [서비스명]을 붙이는 건 응답 시트에서 같은 이름의 열이 두 벌 생기지 않게 하려는 것
function addServiceSection(form, title, name) {
  // 조사("을/를")가 받침에 따라 달라지지 않게 "에서"로 문장을 만든다
  const page = form.addPageBreakItem()
    .setTitle(title)
    .setHelpText(`최근에 ${name}에서 공고를 찾아봤던 때를 떠올리며 답해주세요.`);

  form.addMultipleChoiceItem()
    .setTitle(`[${name}] 주로 어디서 쓰셨나요?`)
    .setRequired(true)
    .setChoiceValues(['앱', '웹사이트', '둘 다']);

  // 도입 질문 1: 쓴 목적을 떠올리게 해서 기억을 깨운다
  form.addCheckboxItem()
    .setTitle(`[${name}] 주로 무엇을 찾으려고 쓰셨나요?`)
    .setRequired(true)
    .setChoiceValues(PURPOSES);

  // 도입 질문 2: 최근 장면 하나를 꺼내게 한다. 분석할 때는 심각도 대용으로도 쓴다
  form.addMultipleChoiceItem()
    .setTitle(`[${name}] 가장 최근에 쓰셨을 때, 찾던 걸 찾으셨나요?`)
    .setRequired(true)
    .setChoiceValues([
      '바로 찾았다',
      '좀 헤매다가 찾았다',
      '못 찾고 나왔다',
      '딱히 찾던 건 없었다 (그냥 둘러봤다)',
      '기억나지 않는다',
    ]);

  form.addCheckboxItem()
    .setTitle(`[${name}] 불편했던 곳을 모두 골라주세요.`)
    .setRequired(true)
    .setChoiceValues(PAIN_AREAS);

  // 정답지로 쓰는 칸. 체크만 하고 서술이 없는 곳은 정답지에 안 넣는다
  form.addParagraphTextItem()
    .setTitle(`[${name}] 그곳에서 어떤 점이 불편했나요?`)
    .setHelpText(
      '헤매셨던 때가 있다면 그때 얘기를 적어주셔도 됩니다. ' +
      '구체적으로 적어주실수록 좋습니다(예를 들어 배달앱이라면 "수량 버튼이 너무 작아서 두 번 잘못 눌렀다" 정도입니다). ' +
      '위에서 "불편했던 곳 없음"을 고르셨다면 "없음"이라고 적어주세요.'
    )
    .setRequired(true);

  // 개선 칸은 정답지에 안 섞고, 가상 사용자가 낸 개선점과 비교할 때만 쓴다
  form.addParagraphTextItem().setTitle(`[${name}] 어떻게 개선됐으면 하나요?`);

  // 허위 지적 판정용 (가상 사용자가 불편하다고 한 걸 사람은 괜찮았다고 하면 허위)
  form.addParagraphTextItem().setTitle(`[${name}] 괜찮았던 점이 있나요?`);

  return page;
}
