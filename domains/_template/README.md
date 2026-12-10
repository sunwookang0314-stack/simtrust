# 새 분야 양식 (`domains/_template/`)

SimTrust를 다른 분야(예: 배달앱)에 쓸 때 복사해서 채우는 빈 양식이다. 단계별 설명은 [`docs/새분야_적용가이드.md`](../../docs/새분야_적용가이드.md)에 있다.

## 채우는 법

- 폴더를 통째로 복사한다: `domains/_template/` → `domains/<분야id>/` (`<분야id>`는 영문 소문자와 밑줄, 예: `food_delivery`)
- `<<채울 것: 설명>>`을 전부 내 분야 값으로 바꾼다. `<<분야id>>`는 위 폴더 이름으로 바꾼다
- 다 바꿨는지는 `grep -rn --exclude=README.md "<<" domains/<분야id>`가 아무것도 안 찍는지로 본다 (이 README는 설명이라 뺀다)
- 기능을 늘리면 `features.txt`, `survey_template.gs`의 `FEATURES`, 코드북, `manifest.json`에 F3, F4 …를 같이 더한다

## 파일과 읽는 곳

- `features.txt`: 기능 목록. 한 줄에 `F1|기능 이름`
  - `run_simulation.py`가 설정의 `{protocol_dir}/features.txt`로 읽는다
  - `form_to_sheet.py`에는 `--features domains/<분야id>/features.txt`로 넘긴다 (안 넘기면 우리 팀 파일을 읽는다)
- `options_4-6.txt`: 안 써본 이유 보기(폼 4-6). 분야 말이 없어서 원본 그대로다
  - `run_simulation.py`가 `{protocol_dir}/options_4-6.txt`로 읽는다. `form_to_sheet.py`, `extract_reasons.py`에는 `--options`로 넘긴다
- `questions/`: AI에게 하는 질문. `run_simulation.py`가 `{protocol_dir}/questions/<ID>.txt`로 읽는다
  - `{service_name}`, `{platform_label}`, `{features}`, `{options_4_6}`은 실행기가 채우는 자리라 지우지 않는다. `Q-4-7.txt`, `Q-AI-USED6M.txt`에는 `{...}` 자리를 넣으면 안 된다
  - 채울 곳은 `START.txt`, `Q-4-7.txt`, `Q-AI-USED6M.txt`, `Q-AI-NOUSE46.txt`에만 있다. 나머지는 원본 그대로다
  - `Q-AI-USED6M.txt`는 `--check used6m`, `Q-AI-NOUSE46.txt`는 `--check nouse46`에서만 읽는다
- `survey_template.gs`: 사람 설문(구글폼)을 만드는 앱스 스크립트. 맨 위 "분야마다 바꾸는 값"만 고친다
  - script.google.com에 붙여 넣고 `createSurvey`를 실행한다. 스크립트가 읽는 파일은 아니다
  - 그 밑의 문항 제목과 보기는 `form_to_sheet.py`가 응답 CSV 칸 이름으로 찾아서 고치면 안 된다
- `snapshot.json`: 서비스 하나 x 플랫폼 하나의 화면 묶음. `run_simulation.py`가 `{snapshot_root}/<--service>/<--platform>/snapshot.json`으로 읽는다
  - 이 설정 양식대로면 `domains/<분야id>/snapshots/<서비스ID>/app/snapshot.json`이다. 이 폴더의 `snapshot.json`을 그 자리로 옮기고, 서비스·플랫폼이 더 있으면 복사해 늘린다
  - 화면이 여럿이면 `screens`에 `S2`, `S3` …를 더한다. `missing_features`에는 그 서비스에 없는 기능 ID를 넣는다 (예: `["F2"]`)
- `코드북_양식.csv`: 이유 코드표. 공통·기타·제외 코드 14개(`C01`~`C07`, `C98`, `U01`~`U05`, `U98`)는 우리 코드북 v1.0(`docs/codebook/코드북.csv`)에서 옮겼다
  - `U02`·`C07`·`U05` 정의와 여러 예시에 원래 분야 말이 있어서 그 칸만 `<<채울 것>>`으로 비웠다. 나머지 정의는 그대로 써 본다 (가이드 5단계 표)
  - 기능 코드(`F1-01`, `F1-U01` …)는 파일럿 답을 보고 채운다
  - `--codebook`으로 넘긴다: `form_to_sheet.py import`·`params`, `reason_sheet.py import`, `judge_xlsx.py`, `score_reasons.py`
  - `scope`(공통·기능·기타·제외)는 꼭 채운다. 기타·제외 코드는 [`docs/codebook/코딩규칙.md`](../../docs/codebook/코딩규칙.md)를 보고 더한다
- `rules_template.json`: 판정 규칙. 값은 `configs/rules.v1.json`(우리 본 판정 동결 규칙)과 같고 `frozen`만 `false`다
  - `score_reasons.py --rules`로 넘긴다 (안 넘기면 `configs/rules.draft.json`). `experiments/sample_size_sim/simulate.py --rules`에도 쓴다
  - 사람 결과를 보기 전에 값을 정하고 `frozen`을 `true`로, `frozen_at`에 날짜를 적는다. `false`면 계산기가 `--allow-draft` 없이 돌지 않는다
  - `note`와 `_`로 시작하는 키는 계산기가 판정에 안 쓰는 설명이다
- `simulation_template.json`: AI 실행 설정. `run_simulation.py --config`로 넘긴다 (안 넘기면 `configs/simulation.json`)
  - `protocol_dir`이 이 폴더(`domains/<분야id>`)를 가리켜서 위 기능·보기·질문 파일을 그대로 읽는다
  - 서비스·플랫폼은 설정 키가 아니라 `--service`, `--platform`으로 넘긴다. 모델은 `config.ini`의 MODEL에서 읽는다 (`python scripts/use_provider.py openai`). `_service`, `_platform`, `_model`은 적어 두는 칸이다
  - 원시 응답·캐시·기록은 `runs/`, 캡처는 `private/`에 둔다. 둘 다 git에 안 올라간다
- `manifest.json`: 결과 화면 분야 목록(`data/domains.json`의 `domains` 배열)에 넣는 한 항목. `domains.json`은 웹 담당 미리보기 사이트에만 있고, 팀 저장소 코드는 이 파일을 아직 읽지 않는다
  - `scale` 칸은 따옴표 없는 숫자로 바꾼다. `minHumans`는 규칙의 `min_humans`와 같게 둔다
  - `allFeatures`는 조건 하나에서 모든 기능에 대한 AI 답을 더한 수다. 어느 서비스에 없는 기능(`missing_features`)이 있으면 `perFeature` x 기능 수보다 작다
  - `conditions`에서 돌리지 않은 조건(예: 조건 1을 안 돌렸으면 `c1`)은 지운다
  - 계산기 출력 `cells_*.csv`, `reasons_*.csv`는 `cells.csv`, `reasons.csv`로 이름만 바꿔 이 폴더에 둔다. 웹으로 옮기는 건 웹 담당이 한다

## 글자를 맞출 곳

- 기능 이름: `features.txt` = `survey_template.gs`의 `FEATURES` (순서도 같게)
- 써본 적 문항: `survey_template.gs`의 `USED_TITLE` = `questions/Q-AI-USED6M.txt` 첫 줄 = `form_to_sheet.py --q-used` 값
- 4-7 예시 두 줄: `survey_template.gs`의 `WHY_NOT_EXAMPLES` = `questions/Q-4-7.txt` 예시 줄
- 분야 이름: `survey_template.gs`의 `DOMAIN` = `questions/START.txt` 첫머리
- 서비스: 폼 `SERVICES` 보기 = `--service-map` 왼쪽, `snapshot.json`의 `service` = `--service-map` 오른쪽 = `--service`

## 채우는 순서

1. `features.txt` (기능부터 정한다)
2. `questions/`
3. `survey_template.gs` → 파일럿 사본을 먼저 돌린다
4. `코드북_양식.csv` (파일럿 답을 보고)
5. `rules_template.json` → 본 응답을 모으기 전에 동결한다
6. `snapshot.json`, `simulation_template.json` → AI 실행
7. `manifest.json` (결과가 나온 뒤)

## 양식으로 못 바꾸는 곳

- `run_simulation.py --check nouse46`과 `scripts/judge_nouse46.py`는 기능이 F1~F4 넷일 때만 돈다. `judge_nouse46.py`는 `docs/ai-protocol/`을 고정으로 읽는다
- `scripts/judge_used6m.py`(`--check used6m` 판정)는 페르소나 ID가 `S1`, `S2`, `J`, `W`로 시작할 때만 돈다(8행 `CELL_GROUP`, 우리 4칸 패널). 사람 쪽 숫자를 세는 `count_human.py`는 응답 원본을 가진 폼 주인의 로컬 스크립트라 저장소에 없다
- `scripts/reason_sheet.py`의 `alt_means`·`subtype` 값 목록과 "subtype은 F4만" 검사는 원래 분야용이다. 두 칸을 비우거나 `import --free-extras`로 검사를 끈다
- 설문 첫 페이지 약속(응답 원문을 외부 AI에 안 보냄)은 지킨다. 응답 원문, 정리 시트, 사람 코드 CSV는 저장소에 넣지 않는다
