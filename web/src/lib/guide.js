// 내 분야에 적용하기 (#/build) 단계 내용. docs/새분야_적용가이드.md와 같은 순서·같은 명령이다.
// 가이드 문서를 고치면 여기도 같이 고친다. 명령은 각 스크립트 맨 위 사용법에서 옮겼다
export const REPO = "https://github.com/sunwookang0314-stack/simtrust";
// 12/6 가이드 문서가 아직 master에 없어서(404) 배포 브랜치(Pages 출처)를 가리킨다. master에 합치면 "master"로 바꾼다
const BRANCH = "feat/ui-demo-v2";
// 한글 파일 이름은 미리 인코딩한다 (카카오톡 인앱 브라우저 등에서 한글 주소가 깨지는 것 막기, 12/6)
const blob = path => encodeURI(`${REPO}/blob/${BRANCH}/${path}`);
const tree = path => encodeURI(`${REPO}/tree/${BRANCH}/${path}`);
export const GUIDE_URL = blob("docs/새분야_적용가이드.md");

export const GROUPS = [
  { id: "prep", name: "준비" },
  { id: "collect", name: "모으기" },
  { id: "judge", name: "판정" },
];

// tool: 그 단계에 붙는 화면 도구 (features = 기능 적어 보기, results = 결과 파일 넣어 보기)
export const STEPS = [
  {
    no: 0, group: "prep", title: "가짜 데이터로 한 바퀴",
    todo: "실제 데이터 전에, 가짜 데이터로 끝까지 도는지 봐요.",
    files: [
      { name: "개발 환경 준비", href: blob("docs/개발환경.md") },
      { name: "가짜 사람 데이터 설명", href: blob("experiments/demo_sample/README.md") },
    ],
    cmd: [
      "python experiments/demo_sample/make_demo_sample.py",
      "python scripts/run_simulation.py --service fake --platform app --condition 2 --repeat 1 --seed 1 --config configs/simulation.dev.json --limit-personas 1",
    ],
    ours: "가짜 화면 · 가짜 응답자 31명",
  },
  {
    no: 1, group: "prep", title: "분야와 기능 정하기",
    todo: "점검할 서비스와 기능을 정해요. 기능이 많을수록 사람이 더 필요해요.",
    files: [{ name: "features.txt", href: blob("docs/ai-protocol/features.txt") }],
    ours: "공고 서비스 2개 × 기능 4개",
    tool: "features",
  },
  {
    no: 2, group: "prep", title: "화면 준비",
    todo: "기능이 보이는 화면을 캡처하고, 보이는 글자만 적은 설명을 붙여요.",
    files: [
      { name: "스냅샷 견본 snapshot.json", href: blob("experiments/runner_dev/snapshots/fake/app/snapshot.json") },
      { name: "화면 설명 쓰는 규칙", href: blob("docs/ai-protocol/AI_제시_프로토콜.md") },
    ],
    ours: "링커리어·캠퍼스픽 앱·웹 캡처",
  },
  {
    no: 3, group: "prep", title: "AI에게 할 질문",
    todo: "AI 질문을 사람 설문과 같은 문구로 맞춰요.",
    files: [{ name: "질문 파일 6개", href: tree("docs/ai-protocol/questions") }],
    ours: "설문 문구를 글자 그대로",
  },
  {
    no: 4, group: "prep", title: "사람 설문 만들기",
    todo: "우리 설문에서 서비스·기능 이름만 바꿔 구글폼을 만들어요.",
    files: [
      { name: "설문 문항과 설계", href: blob("docs/form-b/SimTrust-폼B-v2-초안.md") },
      { name: "폼 만드는 스크립트 (.gs)", href: blob("docs/form-b/SimTrust-폼B-v2-생성.gs") },
    ],
    ours: "응답 60명 중 이유를 견준 사람 31명",
  },
  {
    no: 5, group: "prep", title: "코드북 만들기",
    todo: "이유를 종류별로 묶는 표를 만들고, 본 응답 전에 고정해요.",
    files: [
      { name: "코드북 빈 양식", href: blob("docs/codebook/코드북_양식.csv") },
      { name: "코딩 규칙", href: blob("docs/codebook/코딩규칙.md") },
    ],
    ours: "이유 33개",
  },
  {
    no: 6, group: "prep", title: "규칙과 인원 먼저 정하기", key: true,
    todo: "판정 규칙과 필요한 사람 수를 결과 보기 전에 정해요. 사람이 모자라면 기능을 줄여요.",
    files: [
      { name: "판정 규칙 rules.v1.json", href: blob("configs/rules.v1.json") },
      { name: "필요 인원 시뮬레이션", href: blob("experiments/sample_size_sim/README.md") },
      { name: "사전등록 문서 틀", href: blob("docs/measurement/사전등록_v1.md") },
    ],
    cmd: ["python experiments/sample_size_sim/simulate.py --pilot \"p_nouse=0.42,common=0.71,p_two=0.35\" --rules <내 규칙 JSON> --out <결과 JSON>"],
    ours: "목표 80명, 실제 31명 → 대부분 '자료 부족'",
  },
  {
    no: 7, group: "collect", title: "사람 응답 모아 정리",
    todo: "응답 CSV로 시트를 만들고 두 사람이 따로 코드를 붙여요.",
    files: [{ name: "form_to_sheet.py", href: blob("scripts/form_to_sheet.py") }],
    cmd: [
      "python scripts/form_to_sheet.py count  --responses <응답 CSV> --service-map \"폼 보기 이름=서비스ID\"",
      "python scripts/form_to_sheet.py make   --responses <응답 CSV> --service-map \"...\" --out private/coding",
      "python scripts/form_to_sheet.py import --sheet <채운 시트> --codebook <코드북 CSV> --out private/coding",
    ],
    ours: "두 사람 일치도 kappa 0.765",
  },
  {
    no: 8, group: "collect", title: "AI 돌리기",
    todo: "API 키를 넣고(비용 본인 부담) AI에게 화면을 보여 주며 물어요.",
    files: [
      { name: "실행 설정 견본", href: blob("configs/simulation.dev.json") },
      { name: "페르소나 40명", href: blob("experiments/personas_nemotron_korea/README.md") },
    ],
    cmd: [
      "python scripts/use_provider.py openai",
      "python scripts/run_simulation.py --service <서비스ID> --platform app --condition 2 --repeat <N> --seed 1 --config <내 설정 JSON>",
      "python scripts/extract_reasons.py --raw <raw_responses.jsonl> --out <폴더>",
    ],
    ours: "gpt-5-mini · 페르소나 40명",
  },
  {
    no: 9, group: "collect", title: "AI 이유 판정",
    todo: "AI 이유도 같은 표로 두 사람이 따로 코드를 붙여요.",
    files: [{ name: "reason_sheet.py", href: blob("scripts/reason_sheet.py") }, { name: "judge_xlsx.py", href: blob("scripts/judge_xlsx.py") }],
    cmd: [
      "python scripts/reason_sheet.py make  --extracted <extracted_X.jsonl> --out <폴더>",
      "python scripts/judge_xlsx.py merge   --sheet <sheet_X.csv> --coder1 <판정자1 xlsx> --coder2 <판정자2 xlsx> --codebook <코드북 CSV> --out <폴더>",
      "python scripts/judge_xlsx.py final   --merged <merged_X.csv> --reconciled <맞춘 xlsx> --codebook <코드북 CSV> --out <폴더>",
      "python scripts/reason_sheet.py import --sheet <sheet_final_X.csv> --key <key_X.csv> --codebook <코드북 CSV> --out <폴더>",
    ],
    ours: "두 사람 일치도 kappa 0.637",
  },
  {
    no: 10, group: "judge", title: "계산기로 판정",
    todo: "사람 코드와 AI 코드를 넣으면 칸마다 판정이 나와요.",
    files: [{ name: "판정 이름의 정의", href: blob("docs/measurement/판정계산기.md") }],
    cmd: ["python scripts/score_reasons.py --human <사람 코드 CSV> --ai <AI 코드 CSV> --rules <동결한 규칙 JSON> --codebook <코드북 CSV> --out <폴더>"],
    ours: "본 판정 12칸 중 1칸 판정",
  },
  {
    no: 11, group: "judge", title: "결과 보기와 내기",
    todo: "결과 파일을 넣어 보고, 집계 파일만 PR로 보태요.",
    files: [{ name: "우리 결과 파일", href: tree("experiments/main_results") }],
    ours: "이 사이트의 결과 지도",
    tool: "results",
  },
];

// 원칙 셋 (가이드 문서 '지키는 원칙 셋')
export const RULES = [
  { title: "응답 원문은 내 컴퓨터에", text: "밖으로는 집계 숫자만" },
  { title: "규칙은 결과보다 먼저", text: "정해 두고 고정" },
  { title: "모델은 하나로", text: "무료 모델은 연습에만" },
];

// PR로 낼 것 / 내면 안 되는 것 (가이드 11단계)
export const SUBMIT = {
  yes: ["기능 목록", "질문", "설문 문항", "코드북", "규칙", "계산기 출력"],
  no: ["응답 원문", "정리·판정 시트", "사람 코드", "AI 원시 응답"],
};
