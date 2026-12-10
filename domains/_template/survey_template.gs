// SimTrust 새 분야 설문 생성 스크립트(양식). docs/form-b/SimTrust-폼B-v2-생성.gs에서 분야마다 다른 값만 위 상수로 뺐다
// 사용법: script.google.com → 새 프로젝트 → 기본 코드(function myFunction)를 지우고 이 코드 전체 붙여넣기
//        → 함수 선택에서 createSurvey → 실행 (배포 버튼은 누르지 않는다)
// 실행이 끝나면 아래 "실행 로그"에 편집 링크와 응답 링크가 찍힌다. 폼은 내 구글 드라이브에도 생긴다.
// 다시 실행하면 폼이 새로 하나 더 생긴다. 예전 폼은 구글 드라이브에서 지운다.
//
// 고치는 곳은 아래 "분야마다 바꾸는 값"뿐이다. 그 밑 createSurvey 안의 문항 제목과 보기는
// scripts/form_to_sheet.py가 응답 CSV를 문항 제목으로 읽어서 한 글자도 바꾸면 안 된다
// (Q_CONSENT, Q_SERVICE, Q_PLATFORM, Q_STATE, Q_WHY_USE, Q_QUIT, Q_NEVER, Q_WHY_NOT과 그 보기).
// 써본 적을 묻는 문항(USED_TITLE)만 제목이 분야마다 달라서 form_to_sheet.py --q-used로 넘긴다.

// ── 분야마다 바꾸는 값 ──

// 폼 제목
const FORM_TITLE = '<<채울 것: 분야 서비스를 부르는 말 (예: 음식 배달 앱)>> 사용 경험 설문';
// 첫 페이지 설명에 들어가는 분야 이름. questions/START.txt 첫머리와 같은 말을 쓴다
const DOMAIN = '<<채울 것: 분야 서비스를 부르는 말 (예: 음식 배달 앱)>>';
// 첫 페이지 인사에 쓰는 조사하는 사람이나 팀 이름
const TEAM = '<<채울 것: 조사하는 사람이나 팀 이름>>';
// 응답자에게 보이는 문의처
const CONTACT = '<<채울 것: 문의 이메일>>';
// 걸리는 시간. 파일럿에서 잰 시간으로 고친다
const DURATION = '<<채울 것: 걸리는 시간 (예: 8~10분)>>';

// 2-6. 써본 적을 묻는 분기 문항 제목. 이 문장을 그대로 form_to_sheet.py --q-used 값과 questions/Q-AI-USED6M.txt 첫 줄에 쓴다
const USED_TITLE = '최근 6개월 안에 <<채울 것: 분야 서비스를 부르는 말과 조사 (예: 음식 배달 앱을)>> 써보신 적이 있나요?';

// 4-3·4-5·4-6 기능 행. features.txt의 이름과 한 글자도 다르면 안 된다. 순서도 F1, F2 … 순서대로 둔다
// AI에게도 이 이름 그대로 준다. 서비스마다 메뉴 이름이 다르면 일반 이름 뒤에 괄호로 예시를 붙인다
const FEATURES = [
  '<<채울 것: F1 기능 이름>>',
  '<<채울 것: F2 기능 이름>>',
];

// 3-1·3-2 서비스 보기. form_to_sheet.py --service-map에 "보기=서비스ID"로 넣는 왼쪽 값이다
// 비교할 서비스 말고 같은 분야 서비스를 몇 개 섞으면 뭘 조사하는지 티가 덜 난다
const SERVICES = [
  '<<채울 것: 서비스 보기 1>>',
  '<<채울 것: 서비스 보기 2>>',
];

// 2-1. 응답자 상태. 페르소나를 응답자 구성 비율대로 고를 때 쓴다. 대상 집단에 맞는 보기로 바꾼다
// (원본의 대상 집단 전용 기본 정보 문항 둘은 뺐다. 필요하면 같은 꼴로 더한다)
const STATUS_TITLE = '<<채울 것: 상태 문항 제목 (예: 현재 하시는 일)>>';
const STATUS_CHOICES = [
  '<<채울 것: 상태 보기 1>>',
  '<<채울 것: 상태 보기 2>>',
];
// 2-4. 출생연도 드롭다운 범위. 대상 나이에 맞게 고친다 (FROM이 가장 늦은 해, TO보다 이르면 "○년 이전")
const BIRTH_YEAR_FROM = 2008;
const BIRTH_YEAR_TO = 1960;

// 4-1. 도입 질문: 쓴 목적을 떠올리게 해서 기억을 깨운다. 분야에 맞는 목적을 보기로 쓴다
const PURPOSE_TITLE = '주로 무엇을 하려고 쓰셨나요?';
const PURPOSES = [
  '<<채울 것: 목적 보기 1>>',
  '<<채울 것: 목적 보기 2>>',
  '기타',
];
// 4-2. 도입 질문: 가장 최근 장면 하나를 꺼내게 한다. 분석할 때는 심각도 대용으로도 쓴다
const RECENT_TITLE = '가장 최근에 쓰셨을 때, 하려던 걸 하셨나요?';
const RECENT_CHOICES = [
  '바로 했다',
  '좀 헤매다가 했다',
  '못 하고 나왔다',
  '딱히 하려던 건 없었다 (그냥 둘러봤다)',
  '기억나지 않는다',
];

// 서술 문항 예시. FEATURES에 없는 기능으로 든다
// 같은 기능을 예시로 들면 사람과 AI가 예시 이유를 따라 써서 일치율이 부푼다
// 4-4 예시 (계속 쓰는 이유): "가장 최근에 언제, 뭘 하려고"가 들어가게 쓴다
const WHY_USE_EXAMPLES = [
  '<<채울 것: 예시 1. 표에 없는 기능 이름: 가장 최근에 뭘 하려고 썼고 덕분에 뭐가 편했는지 한두 문장>>',
  '<<채울 것: 예시 2. 같은 꼴로 한 줄 더>>',
];
// 4-7 예시 (안 쓰는 이유). questions/Q-4-7.txt 예시 두 줄과 글자까지 같아야 한다 (AI에게 같은 문구를 준다)
const WHY_NOT_EXAMPLES = [
  '<<채울 것: 예시 1. 표에 없는 기능 이름: 써봤다가 안 쓰게 된 때 뭐가 걸렸는지 한두 문장>>',
  '<<채울 것: 예시 2. 표에 없는 기능 이름: 안 써봤고 대신 지금 어떻게 하는지 한두 문장>>',
];
// 4-8 불편했던 점, 4-9 바뀌었으면 하는 점 예시
const PAIN_EXAMPLE = '<<채울 것: 어느 화면에서, 뭘 하려다가, 뭐가 불편했는지 한두 문장>>';
const CHANGE_EXAMPLE = '<<채울 것: 위 불편이 어떻게 바뀌면 좋을지 한 문장>>';

// ── 여기부터는 고치지 않는다 ──

// "없음" 아니면 15자 이상만 받는다. "편해서" 한 마디로 끝나는 답을 막으려는 장치
const MIN_TEXT_PATTERN = '^\\s*(없음|없어요|없습니다)\\.?\\s*$|^[\\s\\S]{15,}$';
const MIN_TEXT_ERROR = '한두 마디보다 조금만 더 적어주세요. 없으면 "없음"이라고 적어주세요.';

function createSurvey() {
  // ── 섹션 1. 안내·동의 (첫 페이지) ──
  const form = FormApp.create(FORM_TITLE);
  form.setDescription(
    `안녕하세요. ${TEAM}입니다.\n\n` +
    `${DOMAIN}에서 어떤 기능을 왜 쓰고 왜 안 쓰는지, 쓰면서 불편했던 점은 뭐였는지 모으고 있습니다. ` +
    '응답은 연구에만 쓰고, 이름이나 연락처는 받지 않습니다. ' +
    '성별이나 출생연도 같은 기본 정보는 응답자 구성을 파악하고, 그 구성에 맞춰 비교용 AI 가상 응답자를 고르는 데 씁니다. ' +
    '응답 내용은 외부 AI 서비스에 보내지 않습니다. ' +
    '원문은 공개하지 않고 익명으로 정리한 결과만 공개합니다.\n\n' +
    '중간에 그만두셔도 괜찮습니다.\n\n' +
    `소요 시간 ${DURATION} / 문의 ${CONTACT}`
  );
  form.setProgressBar(true);
  // 설명에 "연락처는 받지 않습니다"라고 했으니 기본값에 기대지 않고 명시한다
  form.setCollectEmail(false);
  // 제출 버튼을 누른 뒤에 뜨는 문구
  form.setConfirmationMessage('응답해주셔서 감사합니다.');

  // 1-1. 동의 안 하면 바로 제출(종료)
  const consent = form.addMultipleChoiceItem()
    .setTitle('설문 참여에 동의하시나요?')
    .setRequired(true);
  consent.setChoices([
    consent.createChoice('동의합니다', FormApp.PageNavigationType.CONTINUE),
    consent.createChoice('동의하지 않습니다', FormApp.PageNavigationType.SUBMIT),
  ]);

  // ── 섹션 2. 기본 정보 ──
  // AI 가상 사용자(페르소나)를 응답자 구성 비율대로 뽑는 데 쓴다
  // 이 문항들은 비공개 파일에만 두고 공개는 비율 파일로만 한다
  form.addPageBreakItem().setTitle('기본 정보');

  // 2-1. 대상 집단 안의 구분. 기타는 직접 입력
  form.addMultipleChoiceItem()
    .setTitle(STATUS_TITLE)
    .setRequired(true)
    .setChoiceValues(STATUS_CHOICES)
    .showOtherOption(true);

  // 2-3. "응답하지 않음"은 비율 계산에서 뺀다
  form.addMultipleChoiceItem()
    .setTitle('성별')
    .setRequired(true)
    .setChoiceValues(['남성', '여성', '응답하지 않음']);

  // 2-4. 페르소나 나이 범위를 맞추는 데 쓴다. 보기가 많아서 드롭다운으로 둔다
  const birthYears = [];
  for (let y = BIRTH_YEAR_FROM; y >= BIRTH_YEAR_TO; y--) birthYears.push(y + '년');
  birthYears.push((BIRTH_YEAR_TO - 1) + '년 이전', '응답하지 않음');
  form.addListItem()
    .setTitle('출생연도')
    .setRequired(true)
    .setChoiceValues(birthYears);

  // 2-6. 분기 문항. 보기마다 이동할 섹션을 걸어야 해서, 섹션들을 다 만든 뒤에 보기를 채운다
  const used = form.addMultipleChoiceItem()
    .setTitle(USED_TITLE)
    .setRequired(true);

  // ── 섹션 3. 서비스 고르기 ──
  const servicePage = form.addPageBreakItem().setTitle('서비스 고르기');

  // 3-1. 서비스를 여러 개 섞은 건 뭘 조사하는지 티가 덜 나게 하려는 것
  form.addCheckboxItem()
    .setTitle('최근 6개월 안에 써보신 서비스를 모두 골라주세요.')
    .setRequired(true)
    .setChoiceValues(SERVICES.concat(['기타']));

  // 3-2. AI와 대조할 서비스를 고르는 기준이라 필수. 목록에 없는 서비스는 "기타"에 직접 적는다
  form.addMultipleChoiceItem()
    .setTitle('이 중 가장 자주 쓰시는 서비스 한 곳을 골라주세요.')
    .setHelpText('여기서부터는 이 서비스에 대해서만 여쭙니다.')
    .setRequired(true)
    .setChoiceValues(SERVICES)
    .showOtherOption(true);

  // 3-3. 앱/웹으로 나눠서 앱 캡처 AI·웹 캡처 AI와 각각 비교한다. "둘 다"는 두지 않는다
  form.addMultipleChoiceItem()
    .setTitle('주로 어디서 쓰시나요?')
    .setRequired(true)
    .setChoiceValues(['앱', '웹사이트']);

  // ── 섹션 4. 기능별 사용 경험 ──
  form.addPageBreakItem()
    .setTitle('기능별 사용 경험')
    .setHelpText('앞에서 고르신 서비스를 최근에 썼던 때를 떠올리며 답해주세요.');

  // 4-1. 도입 질문 1
  form.addCheckboxItem()
    .setTitle(PURPOSE_TITLE)
    .setRequired(true)
    .setChoiceValues(PURPOSES);

  // 4-2. 도입 질문 2
  form.addMultipleChoiceItem()
    .setTitle(RECENT_TITLE)
    .setRequired(true)
    .setChoiceValues(RECENT_CHOICES);

  // 4-3. 기능별 사용 상태. 필수로 걸면 행마다 답해야 넘어간다
  // "있는지 모르겠다"는 이유를 묻지 않고, 비율 자체를 기능이 눈에 안 띈다는 불편 신호로 센다
  form.addGridItem()
    .setTitle('아래 기능을 지금 어떻게 쓰고 계신가요?')
    .setRequired(true)
    .setRows(FEATURES)
    .setColumns(['자주 쓴다', '가끔 쓴다', '써봤는데 지금은 안 쓴다', '안 써봤다', '이 서비스에 있는지 모르겠다']);

  // 4-4. 쓸 이유 정답지. "가장 최근에 언제, 뭘 하려고"를 같이 물어 의견 대신 실제로 한 일을 받는다
  addMinTextParagraph(form,
    '자주 쓰거나 가끔 쓰는 기능은 왜 계속 쓰시나요?',
    [
      '위 표에서 자주 쓰거나 가끔 쓴다고 고른 기능마다 줄을 바꿔서 적어주세요.',
      '한 줄에 아래 세 가지가 들어가면 됩니다.',
      '- 기능 이름',
      '- 가장 최근에 뭘 하려고 그 기능을 썼는지',
      '- 그 기능 덕분에 뭐가 편해졌는지',
      '',
      '"편해서"처럼 한 마디로 끝내지 말고 아래처럼 적어주세요.',
      '',
      '예시 (위 표에 없는 기능으로 들었습니다)',
      ...WHY_USE_EXAMPLES,
      '',
      '계속 쓰는 기능이 없다면 "없음"이라고 적어주세요.',
    ].join('\n')
  );

  // 4-5. 써봤다가 그만둔 사람의 안 쓸 이유. 구글폼은 그리드 행 단위로 분기를 못 해서 모든 행이 보인다
  // 위 문항과 안 맞게 체크한 칸은 분석할 때 그 칸만 뺀다
  form.addCheckboxGridItem()
    .setTitle('써봤는데 지금은 안 쓰는 기능이 있다면, 안 쓰게 된 이유에 가까운 것을 골라주세요.')
    .setHelpText('위에서 "써봤는데 지금은 안 쓴다"를 고른 기능 줄만 골라주세요. 여러 개 골라도 됩니다.')
    .setRows(FEATURES)
    .setColumns(['써보니 불편해서', '나한테 필요 없어서', '다른 앱이나 방법으로 해결해서', '기타']);

  // 4-6. 한 번도 안 써본 사람의 안 쓸 이유. AI와 같은 첫인상 조건이라 AI 답과 바로 비교한다
  // 보기는 options_4-6.txt와 글자가 같아야 한다 (AI에게 한 글자도 안 바꾸고 준다)
  form.addCheckboxGridItem()
    .setTitle('한 번도 안 써본 기능이 있다면, 안 써본 이유에 가까운 것을 골라주세요.')
    .setHelpText('위에서 "안 써봤다"를 고른 기능 줄만 골라주세요. 여러 개 골라도 됩니다.')
    .setRows(FEATURES)
    .setColumns(['쓰기 번거로워 보여서', '나한테 필요 없을 것 같아서', '다른 앱이나 방법으로 해결해서', '딱히 써볼 생각을 안 해봐서', '기타']);

  // 4-7. 안 쓸 이유 정답지. 그만둔 기능은 "마지막에 뭐가 걸렸나", 안 써본 기능은 "대신 지금 어떻게 하나"
  // 제목과 설명은 questions/Q-4-7.txt와 글자가 같아야 한다
  addMinTextParagraph(form,
    '안 쓰게 됐거나 안 써본 기능이 있다면, 그 이유를 조금 더 자세히 적어주세요.',
    [
      '위 표에서 안 쓰게 됐거나 안 써봤다고 고른 기능마다 줄을 바꿔서 적어주세요.',
      '- 써봤다가 안 쓰게 된 기능: 마지막으로 썼을 때 뭐가 걸렸는지',
      '- 한 번도 안 써본 기능: 그 기능 대신 지금은 어떻게 하고 계신지',
      '',
      '예시 (위 표에 없는 기능으로 들었습니다)',
      ...WHY_NOT_EXAMPLES,
      '',
      '해당하는 기능이 없다면 "없음"이라고 적어주세요.',
    ].join('\n')
  );

  // 4-8. 불편 정답지
  form.addParagraphTextItem()
    .setTitle('계속 쓰는 기능이든 안 쓰는 기능이든, 쓰면서 불편했던 점이 있나요?')
    .setHelpText([
      '헤맸던 때가 있다면 그때 얘기를 적어주세요.',
      '어느 화면에서, 뭘 하려다가, 뭐가 불편했는지가 들어가면 됩니다.',
      '',
      '예시',
      PAIN_EXAMPLE,
      '',
      '없으면 "없음"이라고 적어주세요.',
    ].join('\n'))
    .setRequired(true);

  // 4-9. 정답지에 안 섞고, AI가 낸 고치는 법과 비교할 때만 쓴다
  form.addParagraphTextItem()
    .setTitle('어떻게 바뀌었으면 하나요?')
    .setHelpText([
      '위에 적은 불편한 점이 어떻게 바뀌면 좋을지 적어주세요.',
      '',
      '예시',
      CHANGE_EXAMPLE,
    ].join('\n'));

  // ── 섹션 5. 마무리 (맨 끝에 둬야 자동으로 제출된다) ──
  // 여기서 "감사합니다"를 띄우면 끝난 줄 알고 제출 전에 탭을 닫는 사람이 생긴다
  const endPage = form.addPageBreakItem()
    .setTitle('마무리')
    .setHelpText('아래 [제출] 버튼을 눌러야 응답이 저장됩니다.');

  // 분기 연결: 써봤다 → 서비스 고르기, 안 써봤다 → 마무리
  used.setChoices([
    used.createChoice('있다', servicePage),
    used.createChoice('없다', endPage),
  ]);

  // 2026-03-31 이후 스크립트로 만든 폼은 미게시 상태로 생겨서 응답을 안 받는다. 게시까지 해 둔다
  form.setPublished(true);

  Logger.log('편집 링크: ' + form.getEditUrl());
  Logger.log('응답 링크(이걸 뿌리면 된다): ' + form.getPublishedUrl());
  Logger.log('게시됨: ' + form.isPublished() + ' / 응답 받는 중: ' + form.isAcceptingResponses());
}

// "없음" 아니면 15자 이상만 받는 필수 서술 문항. 계속 쓰는 이유·안 쓰는 이유 두 문항에 쓴다
function addMinTextParagraph(form, title, helpText) {
  const validation = FormApp.createParagraphTextValidation()
    .setHelpText(MIN_TEXT_ERROR)
    .requireTextMatchesPattern(MIN_TEXT_PATTERN)
    .build();
  return form.addParagraphTextItem()
    .setTitle(title)
    .setHelpText(helpText)
    .setRequired(true)
    .setValidation(validation);
}
