# SimTrust 오픈소스 확장 가이드 (EXTEND)

SimTrust는 **"AI 가상 사용자의 응답을 실제 사람 응답과 같은 기준으로 비교해 어디까지 믿어도 되는지 판정하는"** 오픈소스 검증 파이프라인입니다.

본실험에서는 기간 한계로 대학생 채용·공고 서비스 2종(링커리어·캠퍼스픽)의 핵심 기능 4개를 먼저 검증했지만, 파이프라인 자체는 **① 새 AI 모델·프롬프트 검증**과 **② 새 분야(도메인) 기준 데이터 확장**에 그대로 재사용할 수 있도록 설계했습니다.

---

## 어떤 용도로 확장할 수 있나요?

| 구분 | 대상 | 사람 설문 새로 필요? | 핵심 흐름 |
|---|---|---|---|
| **방법 A. 새 AI 모델·프롬프트 검증** | 다른 LLM(GPT·Claude·Gemini·로컬 모델)이나 새 페르소나를 같은 기준으로 시험하고 싶은 개발자·연구자 | **불필요** (기존 기준 데이터 재사용) | 모델 설정 → 시뮬레이션 실행 → 자동 채점 → 웹 결과 뷰어 확인 |
| **방법 B. 새 분야 기준 데이터 기여** | 커머스·금융·교육 등 새로운 도메인의 공개 벤치마크를 구축·공유하려는 팀·커뮤니티 | **1회 구축 후 공유** (PR 기여 시 해당 분야 모두 재사용) | 설문 수집 → 코드북 분류 → 동결 규칙 채점 → PR 기여 |

---

## 방법 A. 내 AI 모델·프롬프트 검증하기 (설문 추가 불필요)

이미 수집·정리된 사람 기준 데이터와 동결 규칙(`configs/rules.v1.json`)을 그대로 두고, AI 모델이나 페르소나 설정만 바꿔 신뢰도를 검증합니다.

### 1단계. 모델 공급자 및 API 키 설정
로컬 `.env` 파일에 사용할 모델의 API 키를 넣은 뒤, `scripts/use_provider.py`로 실행 설정을 전환합니다. (API 키는 로컬에서만 사용하며 절대 저장소에 커밋하지 않습니다.)

```bash
# openai 또는 gemini 선택 (claude 지원은 PR #72 기준)
python scripts/use_provider.py openai
```

### 2단계. 가상 사용자 시뮬레이션 실행
서비스·플랫폼·조건(`0`~`2`)·반복·시드를 지정해 가상 사용자 응답을 생성합니다.

```bash
# 화면 캡처 기반 기능 응답 실행 예시
python scripts/run_simulation.py --service linkareer --platform web --condition 2 --repeat 1 --seed 42

# (선택) 화면 없이 최근 6개월 미사용 점검만 빠르게 실행할 때
python scripts/run_simulation.py --check used6m --condition 2 --repeat 1 --seed 42
```

### 3단계. 동결 규칙으로 자동 채점 (`cells.csv` 생성)
판정 시트를 만든 뒤 `scripts/score_reasons.py`에 사람 코드 CSV(`--human`)와 AI 코드 CSV(`--ai`)를 넘기면 동결 규칙(`configs/rules.v1.json`) 기준으로 정밀도(맞음)·재현율(찾음)·최종 판정이 담긴 `cells.csv`와 `reasons.csv`가 생성됩니다.

```bash
python scripts/score_reasons.py --human human_codes.csv --ai ai_codes.csv --rules configs/rules.v1.json --out out/
```

### 4단계. 웹에서 결과 지도 바로 확인하기
생성된 `cells.csv` 파일을 배포 사이트의 **확장하기(`#/extend`)** 페이지에 끌어다 놓으면, 별도 서버 없이 브라우저 안에서 바로 신뢰 지도(TrustMap)로 시각화됩니다.

---

## 방법 B. 새 분야(도메인) 기준 데이터 기여하기

개인 기획자 한 명이 매번 설문을 새로 돌리는 대신, **분야별 기준 데이터(설문 양식·코드북·판정 결과)를 한 번 만들어 오픈소스 PR로 기여**하면 같은 분야의 다른 팀들이 AI 가상 사용자를 검증할 때 계속 재사용할 수 있습니다.

1. **설문 양식 복사 및 응답 수집**: [`docs/form-b/`](form-b/)와 [`docs/human-test/`](human-test/) 양식을 참고해 대상 분야의 핵심 기능 3~5개에 대한 실제 사용자 응답을 수집합니다.
   - 개인정보·원문 텍스트는 비공개(`private/`)로 보관하고, 저장소에는 집계 결과만 올립니다.
2. **이유 분류 코드북 작성**: [`docs/codebook/`](codebook/) 구조를 참고해 대상 분야의 이유 코드표를 작성하고, 두 명 이상이 독립 분류한 뒤 `scripts/judge_xlsx.py`로 시트 형식과 일치도를 점검합니다.
3. **판정 기준 동결 및 채점**: [`configs/rules.v1.json`](../configs/rules.v1.json) 기준(또는 사전등록한 도메인 규칙)으로 `scripts/score_reasons.py`를 실행해 `cells.csv`·`reasons.csv`를 생성합니다.
4. **웹 뷰어 검증 후 PR 제출**: `#/extend` 페이지에 `cells.csv`를 올려 이상이 없는지 확인한 뒤, 집계 CSV와 도메인 설명 문서를 담아 GitHub PR을 열어 주세요.

---

## 실제 확장 실증 사례 (GPT · Gemini · Claude 3사 탐색 비교)

같은 4칸 페르소나 패널(40명 · 조건 2)과 같은 링커리어 웹 화면에 모델만 교체해 실행한 탐색 비교 결과(사전등록 v1 밖)입니다.

| 실험 | 실제 대학생 | `gpt-5-mini` | `Gemini 3.1 Flash-Lite` | `Claude Haiku 4.5` |
|---|---|---|---|---|
| 화면 없이 묻기 (`used6m`, 최근 6개월 미사용) | **43.9%** *(31.8~56.7%)* | 5.1% (쏠림) | **47.0%** (재현됨) | **49.1%** (재현됨) |
| 링커리어 웹 화면 (`안 쓸 것 같다`, 160답) | *(비사용 41.4%)* | 0.6% (1/160) | 1.9% (3/160) | **17.5%+** (28/160) |

- 같은 페르소나를 써도 모델과 입력 방식(텍스트 vs 실제 화면)에 따라 결과가 크게 갈렸으며, 이는 AI 가상 사용자를 바로 믿기 전에 SimTrust로 모델·조건을 사전 검증해야 함을 보여 줍니다.

---

## 주요 재사용 파일 위치

- 실행·채점 스크립트: `scripts/use_provider.py`, `scripts/run_simulation.py`, `scripts/judge_xlsx.py`, `scripts/score_reasons.py`
- 동결 판정 규칙: `configs/rules.v1.json`
- 설문·프로토콜 문서: `docs/form-b/`, `docs/human-test/`, `docs/ai-protocol/`
- 이유 코드북: `docs/codebook/`, `web/public/data/codebook.csv`
- 웹 결과 지도 뷰어: `web/src/pages/Extend.jsx` (`#/extend`)
