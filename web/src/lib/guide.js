// 내 분야에 적용하기 (#/build) 단계 내용. docs/새분야_적용가이드.md와 같은 순서·같은 명령이다.
// 가이드 문서를 고치면 여기도 같이 고친다. 명령은 각 스크립트 맨 위 사용법에서 옮겼다
export const REPO = "https://github.com/sunwookang0314-stack/simtrust";
// 12/6 가이드 문서는 아직 feat/apply-domain 브랜치에만 있다. master에 합치면 blob/master로 열린다
const blob = path => `${REPO}/blob/master/${path}`;
const tree = path => `${REPO}/tree/master/${path}`;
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
    todo: "실제 데이터를 모으기 전에, 가짜 데이터로 흐름이 내 컴퓨터에서 끝까지 도는지 봐요. 사람 쪽과 계산기는 API 없이 돌아요.",
    files: [
      { name: "개발 환경 준비", href: blob("docs/개발환경.md") },
      { name: "가짜 사람 데이터 설명", href: blob("experiments/demo_sample/README.md") },
    ],
    cmd: [
      "python experiments/demo_sample/make_demo_sample.py",
      "python scripts/use_provider.py gemini   # 무료, 연습용",
      "python scripts/run_simulation.py --service fake --platform app --condition 2 --repeat 1 --seed 1 --config configs/simulation.dev.json --limit-personas 1",
    ],
    ours: "가짜 공고 서비스 화면과 가짜 응답자 31명으로 같은 흐름을 먼저 돌렸어요.",
  },
  {
    no: 1, group: "prep", title: "분야와 기능 정하기",
    todo: "점검할 서비스와 기능을 정해요. 기능은 이름만 듣고 알아볼 수 있는 단위로 정해요. 기능이 많을수록 사람이 더 필요해요.",
    files: [{ name: "features.txt", href: blob("docs/ai-protocol/features.txt") }],
    ours: "공고 서비스 2개(링커리어, 캠퍼스픽) × 기능 4개, 앱·웹 둘 다.",
    tool: "features",
  },
  {
    no: 2, group: "prep", title: "화면 준비",
    todo: "서비스·플랫폼마다 기능이 보이는 화면을 캡처하고, 캡처마다 보이는 글자와 배치만 적은 설명을 붙여요.",
    files: [
      { name: "스냅샷 견본 snapshot.json", href: blob("experiments/runner_dev/snapshots/fake/app/snapshot.json") },
      { name: "화면 설명 쓰는 규칙", href: blob("docs/ai-protocol/AI_제시_프로토콜.md") },
    ],
    ours: "링커리어·캠퍼스픽 앱과 웹 화면을 따로 캡처했어요.",
  },
  {
    no: 3, group: "prep", title: "AI에게 할 질문",
    todo: "AI에게 하는 질문을 사람 설문과 같은 문구로 맞춰요. 문구가 다르면 두 답을 견줄 수 없어요.",
    files: [{ name: "질문 파일 6개", href: tree("docs/ai-protocol/questions") }],
    ours: "설문 4장 문구를 글자 그대로 옮겼어요.",
  },
  {
    no: 4, group: "prep", title: "사람 설문 만들기",
    todo: "구글폼 설문을 만들어요. 첫 페이지에 '응답을 외부 AI에 보내지 않는다'는 동의 문구를 넣고, 지인에게 파일럿을 먼저 돌려요. 문항 구조는 그대로 두고 서비스·기능 이름만 바꾸는 걸 권해요.",
    files: [
      { name: "설문 문항과 설계", href: blob("docs/form-b/SimTrust-폼B-v2-초안.md") },
      { name: "폼 만드는 스크립트 (.gs)", href: blob("docs/form-b/SimTrust-폼B-v2-생성.gs") },
    ],
    ours: "응답 60명, 동의 57명, 이유를 견준 사람 31명.",
  },
  {
    no: 5, group: "prep", title: "코드북 만들기",
    todo: "사람이 말한 이유를 종류별로 묶는 코드표를 만들어요. 사람 답과 AI 답에 같은 표를 쓰고, 본 응답을 정리하기 전에 고정해요.",
    files: [
      { name: "코드북 빈 양식", href: blob("docs/codebook/코드북_양식.csv") },
      { name: "코딩 규칙", href: blob("docs/codebook/코딩규칙.md") },
    ],
    ours: "이유 33개. 어느 기능에나 하는 말(공통), 그 기능을 봐야 나오는 말(기능), 그 밖의 말로 나눴어요.",
  },
  {
    no: 6, group: "prep", title: "규칙과 인원 먼저 정하기", key: true,
    todo: "판정 규칙과 칸마다 필요한 사람 수를 결과를 보기 전에 정하고 동결해요. 사람을 몇 명 모을 수 있는지 먼저 따져 보고, 모자라면 기능 수를 줄여요.",
    files: [
      { name: "판정 규칙 rules.v1.json", href: blob("configs/rules.v1.json") },
      { name: "필요 인원 시뮬레이션", href: blob("experiments/sample_size_sim/README.md") },
      { name: "사전등록 문서 틀", href: blob("docs/measurement/사전등록_v1.md") },
    ],
    cmd: ["python experiments/sample_size_sim/simulate.py --pilot \"p_nouse=0.42,common=0.71,p_two=0.35\" --rules <내 규칙 JSON> --out <결과 JSON>"],
    ours: "목표 80명을 정했는데 31명밖에 못 모아서, 대부분의 칸이 '자료 부족'으로 끝났어요.",
  },
  {
    no: 7, group: "collect", title: "사람 응답 모아 정리",
    todo: "설문 응답을 CSV로 받아 정리 시트를 만들고, 두 사람이 따로 코드를 붙인 뒤 갈린 줄을 맞춰요. 응답 원문이 든 파일은 git에 안 올라가는 곳에 둬요.",
    files: [{ name: "form_to_sheet.py", href: blob("scripts/form_to_sheet.py") }],
    cmd: [
      "python scripts/form_to_sheet.py count  --responses <응답 CSV> --service-map \"폼 보기 이름=서비스ID\"",
      "python scripts/form_to_sheet.py make   --responses <응답 CSV> --service-map \"...\" --out private/coding",
      "python scripts/form_to_sheet.py import --sheet <채운 시트> --codebook <코드북 CSV> --out private/coding",
    ],
    ours: "두 사람 일치도 kappa 0.765 (116줄).",
  },
  {
    no: 8, group: "collect", title: "AI 돌리기",
    todo: "API 키를 .env에 넣고(비용은 본인 부담) 조건마다 AI에게 화면을 보여 주며 질문해요. 조건 0은 페르소나 없음, 1은 나이·직업만, 2는 페르소나 그대로예요.",
    files: [
      { name: "실행 설정 견본", href: blob("configs/simulation.dev.json") },
      { name: "페르소나 40명", href: blob("experiments/personas_nemotron_korea/README.md") },
    ],
    cmd: [
      "python scripts/use_provider.py openai",
      "python scripts/run_simulation.py --service <서비스ID> --platform app --condition 2 --repeat <N> --seed 1 --config <내 설정 JSON>",
      "python scripts/extract_reasons.py --raw <raw_responses.jsonl> --out <폴더>",
    ],
    ours: "gpt-5-mini 하나로 조건 0·1·2, 페르소나 40명.",
  },
  {
    no: 9, group: "collect", title: "AI 이유 판정",
    todo: "AI 이유를 한 줄씩 꺼낸 시트를 만들어요. 판정자는 어느 조건 답인지 모르게 섞고, 두 사람이 따로 코드를 붙인 뒤 맞춰요.",
    files: [{ name: "reason_sheet.py", href: blob("scripts/reason_sheet.py") }, { name: "judge_xlsx.py", href: blob("scripts/judge_xlsx.py") }],
    cmd: [
      "python scripts/reason_sheet.py make  --extracted <extracted_X.jsonl> --out <폴더>",
      "python scripts/judge_xlsx.py merge   --sheet <sheet_X.csv> --coder1 <판정자1 xlsx> --coder2 <판정자2 xlsx> --codebook <코드북 CSV> --out <폴더>",
      "python scripts/judge_xlsx.py final   --merged <merged_X.csv> --reconciled <맞춘 xlsx> --codebook <코드북 CSV> --out <폴더>",
      "python scripts/reason_sheet.py import --sheet <sheet_final_X.csv> --key <key_X.csv> --codebook <코드북 CSV> --out <폴더>",
    ],
    ours: "안 쓸 이유 2차 판정 kappa 0.637 (62줄).",
  },
  {
    no: 10, group: "judge", title: "계산기로 판정",
    todo: "사람 코드와 AI 코드를 넣으면 칸마다 판정이 나와요. cells(칸별 판정), reasons(이유별 사람 수), metrics(기록) 세 파일이 생겨요.",
    files: [{ name: "판정 이름의 정의", href: blob("docs/measurement/판정계산기.md") }],
    cmd: ["python scripts/score_reasons.py --human <사람 코드 CSV> --ai <AI 코드 CSV> --rules <동결한 규칙 JSON> --codebook <코드북 CSV> --out <폴더>"],
    ours: "본 판정 12칸 중 판정이 난 칸은 1칸이었어요.",
  },
  {
    no: 11, group: "judge", title: "결과 보기와 내기",
    todo: "계산기가 만든 cells 파일을 아래에 넣으면 결과 지도처럼 그려져요. 내 분야 결과를 SimTrust에 보태려면 집계 파일만 깃허브 PR로 내요.",
    files: [{ name: "우리 결과 파일", href: tree("experiments/main_results") }],
    ours: "공고 서비스 결과가 이 사이트의 결과 지도예요.",
    tool: "results",
  },
];

// 원칙 셋 (가이드 문서 '지키는 원칙 셋')
export const RULES = [
  { title: "응답 원문은 내 컴퓨터에", text: "외부 AI에도, 저장소에도 넣지 않아요. 밖으로 내는 건 집계 숫자뿐이에요." },
  { title: "규칙은 결과보다 먼저", text: "결과를 보고 기준을 바꾸면 원하는 판정을 고를 수 있게 돼요." },
  { title: "모델은 하나로", text: "조건마다 다른 모델을 쓰면 비교가 무효예요. 무료 모델은 연습에만 써요." },
];

// PR로 낼 것 / 내면 안 되는 것 (가이드 11단계)
export const SUBMIT = {
  yes: ["기능 목록", "질문 파일", "설문 문항", "코드북", "동결한 규칙", "계산기 출력 (cells · reasons · metrics)", "사전등록 문서"],
  no: ["응답 원문", "정리 시트", "사람 코드 CSV", "AI 원시 응답", "판정 시트"],
};
