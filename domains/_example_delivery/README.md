# 배달앱 가짜 예시 (공고 서비스가 아닌 분야)

- 작성: 2026-12-08
- 전부 가짜다. 실제 응답도, 실제 AI 답도, 실제 서비스도 아니다. 배달앱A, 배달앱B는 지어낸 이름이다
- 공고 서비스가 아닌 분야의 입력을 스크립트가 받는지 보려고 만들었다. `docs/새분야_적용가이드.md` 0단계의 "다른 분야의 가짜 예시" 자리다

## 다시 돌리기

```
python -X utf8 domains/_example_delivery/make_example.py
```

- 리포 루트에서 돌린다. 이 PC에서 19~25초 걸렸다
- 표준 라이브러리와 `scripts/` 안의 스크립트만 쓴다. API 키, 네트워크가 필요 없다
- 임시 폴더에서 돌리고 끝나면 지운다. 이 폴더의 출력 파일만 새로 쓴다
- 시드가 고정이라 다시 돌려도 출력이 같다. 두 번 돌려 7개 출력 파일이 바이트 단위로 같은 것을 확인했다 (2026-12-08)

## 이 예시가 보여 주는 것

- 다른 분야의 입력(기능 2개, 가짜 서비스 2개, 다른 "써본 적" 문항 제목, 새 코드북, 다른 대체 수단 값)을 사람 쪽 스크립트, AI 이유 판정 스크립트, 계산기가 끝까지 받는다
- 거친 단계와 결과 (전부 종료 코드 0)
  - `form_to_sheet.py count`, `make`, `params`: `--q-used "최근 6개월 안에 배달앱을 써보신 적이 있나요?"`로 통과
  - `form_to_sheet.py import --free-extras`: 통과
  - `extract_reasons.py`: 가짜 원시 응답 240개에서 기능을 못 가린 줄 0
  - `reason_sheet.py make`, `import --free-extras`: 통과
  - `score_reasons.py`: 통과 (서비스를 합친 칸)
- 두 옵션이 실제로 필요하다는 것도 같이 남겼다 (`summary.json`의 `checks`)
  - `--q-used`를 빼면 `make`가 공고 서비스 문항 칸을 찾다가 종료 코드 4로 멈춘다
  - `--free-extras`를 빼면 alt_means의 "다른 배달앱"(사람 6칸), "전화 주문"(AI 21칸) 때문에 두 import가 종료 코드 4로 멈춘다
- 기능 번호를 D1, D2로 바꾼 복사본도 한 번 돌렸다. AI 실행기 입력 검사 말고는 다 통과했다. 이 예시는 실행기에 맞춰 F1, F2를 쓴다

## 이 예시가 보여 주지 못하는 것

- AI 답이 그 분야 실제 사용자 답과 맞는지는 전혀 모른다. 사람 답도 AI 답도 시드로 뽑은 가짜라서, 아래 판정은 가짜 분포를 어떻게 정했느냐에서 나온 숫자다
- AI 실행기(`run_simulation.py`)는 돌리지 않았다. 모델을 부르는 단계라 API 키가 필요하다. 아래 "AI 쪽" 참고
- 배달앱용 질문 문구, 화면 캡처, 스냅샷, 페르소나, 사전등록, 규칙 동결은 이 예시에 없다
- 판정 규칙은 동결 전 초안(`configs/rules.draft.json`)에서 `cell_keys`만 바꾼 것이다

## 가짜 설정

- 기능: F1 가게 검색·필터, F2 리뷰 보기
- 서비스: 배달앱A=deliverya, 배달앱B=deliveryb
- 폼 응답 40줄: 동의 안 함 2, 최근 6개월 써본 적 없음 4, 응답자 34명 (배달앱A 18, 배달앱B 16)
- 4-6 보기(`options_4-6.txt`): `docs/ai-protocol/options_4-6.txt`와 같은 글자다. 공고 서비스 말이 안 들어 있어서 그대로 썼다
- 코드북(`codebook.csv`): 공통 C01~C07·C98, U01~U05·U98, 기능 코드 F1-01~F1-U02, F2-01~F2-U03. 칸은 `docs/codebook/코드북.csv`와 같고 `상태`는 "가짜"다
- 사람 이유: 데모와 같은 가정(안 쓸 이유의 60%가 공통 이유, 이유 2개 비율 0.4). C06, U04, F1-03, F2-03, F2-U03은 사람이 안 말한다고 정했다
- AI 이유: 가짜 원시 응답(`run_simulation.py`가 남기는 모양)을 만들고 추출, 판정 시트, 가짜 판정, 가져오기를 거쳤다
  - 조건 0: 페르소나 없음. 데모 `model_b`처럼 절반은 사람이 안 말하는 이유를 댄다
  - 조건 2: 페르소나 10명. 페르소나마다 자주 대는 이유가 조금씩 다르다
  - 서비스 2 x 앱·웹 x 10명 x 반복 3 = 조건마다 에피소드 120개, 합 240개

## 판정 결과 (본 칸, 서비스 합침)

- 조건 0: 안 쓸 이유 2칸 모두 "사람에게 물어볼 것", 쓸 이유는 "참고용" 1칸, "사람에게 물어볼 것" 1칸
- 조건 2: 안 쓸 이유 "믿고 써도 됨" 1칸, "사람에게 물어볼 것" 1칸. 쓸 이유도 같다
- 그만둔 사람 칸(`nouse_quit`, 참고): 조건 0은 2칸 다 "사람에게 물어볼 것", 조건 2는 "믿고 써도 됨" 1칸, "사람에게 물어볼 것" 1칸
- 가짜라서 조건끼리 차이는 의미 없다. 계산기가 이 분야 입력으로 판정을 끝까지 낸다는 것만 본다

## 파일

- `make_example.py`: 이 폴더의 다른 파일을 전부 다시 만든다
- `features.txt`, `options_4-6.txt`, `codebook.csv`: 이 분야 입력
- `cells.csv`, `reasons.csv`: 계산기 출력(`cells_all_*`, `reasons_all_*`)을 그대로 옮기고 줄바꿈만 LF로 바꿨다. 조건 0과 2가 한 파일에 있고 `condition` 칸으로 나뉜다. 칸 뜻은 `experiments/demo_sample/README.md`와 같다
- `summary.json`: 단계별 종료 코드, 사람·AI 숫자, 조건별 판정 수, 일부러 막아 본 결과
- `manifest.json`: `web/public/data/domains.json`의 `domains` 항목 하나와 같은 모양이다. `dataDir`은 `data/domains/example_delivery/`이며, 웹 첫 화면 "검증 분야" 탭과 `#/extend` 11단계 "배달앱 예시" 버튼에서 이 예시를 바로 눌러 볼 수 있다
  - scale 숫자는 스크립트가 실제로 만든 것이다: surveyed 38(동의한 응답), humans 34(정리 시트에 든 사람), personas 10, perFeature 120(조건 하나에서 기능 하나에 대한 AI 답), episodes 240(조건 2개 합), allFeatures 240(120 x 기능 2), minHumans 5(규칙 `min_humans`)

## AI 쪽 (API를 부르지 않고 본 것)

- `run_simulation.py`에는 모델을 안 부르고 질문만 만들어 보는 모드가 없다. `--service fake`도 화면만 가짜고 모델은 실제로 부른다 (개발 설정은 무료 Gemini)
- 순서: 입력 검사(설정, 프로토콜, 스냅샷, 페르소나) -> `check_env`(552행) -> TinyTroupe 불러오기 -> 에피소드마다 `listen_and_act`로 모델 호출
- 키가 필요한 첫 단계는 `check_env`다. `OPENAI_API_KEY`가 비었거나(562행) `config.ini`가 없으면(564행) 종료 코드 2로 멈춘다
- 그래서 실행기는 돌리지 않고, 키가 필요 없는 입력 검사 함수 둘만 불렀다 (`summary.json`의 `checks`)
  - `load_protocol`: F1, F2는 통과. D1, D2는 306행 `re.fullmatch(r"F\d+", fid)` 때문에 막힌다
  - `load_nouse46_question`(무관심 보기 점검 `--check nouse46`): 기능 번호가 F1~F4 넷이어야 한다(369행). 기능 2개 분야에서는 이 점검을 못 돌린다
- `docs/ai-protocol/questions/`의 START.txt, Q-AI-USED6M.txt, Q-AI-NOUSE46.txt 1행과 Q-4-7.txt 예시에 공고 서비스 말이 들어 있다. 새 분야는 자기 질문 폴더를 만들고 실행 설정 `protocol_dir`로 가리키면 된다

## 공고 서비스에 묶인 곳 (이번에 찾은 것)

- 막는 곳
  - `scripts/run_simulation.py` 306행: 기능 번호가 `F숫자`가 아니면 실행기가 멈춘다
  - `scripts/run_simulation.py` 369행, `scripts/read_nouse46.py` 18행: 무관심 보기 점검은 F1~F4 넷만 된다
- 옵션으로 피하는 곳
  - `scripts/form_to_sheet.py` 50행 `Q_USED`: 공고 서비스 문항 제목이 기본값이다. `--q-used`로 바꾼다
  - `scripts/reason_sheet.py` 43행 `ALT_MEANS`, 156행 "subtype은 F4만": `--free-extras`로 검사를 끈다
- 그대로 써도 되는 곳 (분야 말은 없지만 바꿀 수 없다)
  - `scripts/form_to_sheet.py` 62행 4-5 보기, 59행 플랫폼 보기(앱, 웹사이트), `scripts/score_reasons.py` 74행 플랫폼(app, web)
- 화면 쪽 (해결됨)
  - `web/src/components/CellsViewer.jsx`·`Build.jsx`: CSV의 `feature_name` 또는 1단계 "기능 적어 보기"에 입력한 기능 이름을 우선 쓰고, 없으면 `F1`, `F2` ID를 그대로 쓴다("배달앱 예시"와 "우리 결과" 프리셋 버튼만 각 분야 이름표를 적용). 조건 2 기본 이름도 중립적인 "페르소나 AI"로 바꿨다
