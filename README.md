# SimTrust

AI 가상 사용자(페르소나)가 서비스 기능을 왜 쓰고 왜 안 쓰는지 말한 이유를, 같은 질문에 답한 실제 사용자의 이유와 비교해서 "믿고 써도 됨 / 참고용 / 사람에게 물어볼 것"으로 판정하는 도구와 그 실험이다.

대상은 공모전·대회·인턴·취업 공고 서비스(링커리어, 에브리커리어(캠퍼스픽))의 기능 4개(공고 검색·필터, 공고 저장, 마감 알림, 추천 공고 목록)다. 사람 쪽은 폼 B v2 설문 응답, AI 쪽은 gpt-5-mini에게 서비스 화면을 보여 주고 같은 질문을 한 답이다(페르소나 없음, 나이·직업만, 페르소나 40명 그대로의 세 조건). 판정 규칙과 인원은 사전등록으로 먼저 정하고 결과를 냈다.

## 결과 (2026-12-04)

자세한 숫자와 한계는 [`docs/measurement/결과_v1.md`](docs/measurement/결과_v1.md)에 있다.

- 본 판정(안 써본 기능의 안 쓸 이유 12칸)에서 판정이 난 칸은 마감 알림 × 조건 2 하나(참고용)뿐이다. 나머지는 AI가 이유를 내지 않아 계산 불가이거나 사람이 5명 미만이라 자료 부족이다. AI가 화면을 본 두 서비스 사용자 13명만으로 판정하면 이 칸도 사람에게 물어볼 것이다
- AI 페르소나는 안 쓴다는 답을 거의 하지 않았다. 조건 2에서 "안 쓸 것 같다"고 한 (에피소드, 기능)은 640개 중 9개(1.4%)다
- 탐색 분석에서 "최근 6개월 안에 공고 서비스를 써본 적이 없다"는 답은 사람 43.9%, AI 페르소나 5.1%였다(열성 사용자 쪽으로 쏠림)
- 사람은 31명으로 사전등록 최소 인원(80명)에 못 미친다. 이 결과로 AI의 안 쓸 이유를 믿어도 되는지는 판정할 수 없었다

## 문서

| 문서 | 내용 |
|---|---|
| [`docs/새분야_적용가이드.md`](docs/새분야_적용가이드.md) | 내 분야에 적용하기: 사람·AI 데이터를 모아 판정까지 가는 단계별 안내 (뼈대) |
| [`docs/measurement/결과_v1.md`](docs/measurement/결과_v1.md) | 결과, 사전등록 7장 항목, 한계 |
| [`docs/measurement/사전등록_v1.md`](docs/measurement/사전등록_v1.md) | 합격 기준, 판정 규칙 고르는 법, 목표 인원, 변경 기록 (v1.1·v1.2 추가안은 같은 폴더) |
| [`docs/measurement/판정계산기.md`](docs/measurement/판정계산기.md) | 판정 시트와 계산기, 판정 이름의 정의 |
| [`docs/measurement/무관심재현점검_계획.md`](docs/measurement/무관심재현점검_계획.md) | 탐색 분석 계획과 실행 기록 |
| [`docs/codebook/`](docs/codebook/) | 코드북 v1.0(33개)과 코딩규칙 v1.0.1 |
| [`docs/form-b/`](docs/form-b/) | 사람 설문(폼 B v2) 문항과 설계 |
| [`docs/ai-protocol/`](docs/ai-protocol/) | AI에게 준 시작 안내, 화면, 질문 |
| [`docs/개발환경.md`](docs/개발환경.md) | 개발 환경 메모(설정 파일, 가상환경, 무료·유료 프로필, 비용) |

## 흐름

```
실행기 (scripts/run_simulation.py)            AI 원시 응답
  -> 추출기 (scripts/extract_reasons.py)       기능별 쓸/안 쓸, 이유 줄
  -> 시트 만들기 (scripts/reason_sheet.py make) 판정자용 시트 + 대응표
  -> 판정자 2명이 코드북 코드를 채움
  -> 가져오기 (scripts/reason_sheet.py import, scripts/judge_xlsx.py)  AI 코드, 두 판정자 일치도
  -> 계산기 (scripts/score_reasons.py) + 사람 코드   칸별 통과율·재현율, 판정

사람 설문 응답 -> scripts/form_to_sheet.py (count, make, import) -> 사람 코드
무관심 재현 점검 -> scripts/run_simulation.py --check used6m -> scripts/judge_used6m.py
```

각 스크립트의 사용법은 파일 맨 위 설명에 있다. 판정 규칙은 `configs/rules.v1.json`(결과를 보기 전에 동결)이다.

## 재현 범위

- 본 판정 집계(칸별 판정표, 이유표, 지표, 일치도)는 [`experiments/main_results/`](experiments/main_results/)에 있다
- 응답 원문, 판정 시트, 사람 코드 파일, AI 원시 응답은 저장소에 넣지 않는다. 폼 첫 페이지에서 응답을 외부 AI 서비스에 보내지 않는다고 약속했고, 응답자 내용이 들어 있기 때문이다. 그래서 집계 이후 단계(계산 결과 확인)만 저장소로 재현할 수 있다
- 테스트: `python -m pytest tests` (가상환경은 [`docs/개발환경.md`](docs/개발환경.md))

## 팀

- 강선우: PM, 사전등록, AI 답 판정
- 김민우: AI 실행기·추출기·판정 계산기, 사람 답 코딩
- 김승하: 코드북, 사람 답 코딩, 발표 화면
- 양정우: AI 답 판정, 문서 정리
