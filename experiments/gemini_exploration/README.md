# Gemini 3.1 Flash-Lite 탐색 비교 (사전등록 v1 밖)

- 작성: 강선우, 2026-12-06
- 목적: 김민우의 Claude Haiku 4.5 비교(`feat/claude-used6m`, `experiments/claude_exploration/`)에 이어, 같은 패널로 세 번째 회사 모델을 돌려 `gpt-5-mini`의 열성 사용자 쏠림(`used6m` 5.1%)이 모델 차이인지 한 번 더 본다.
- 모델: `gemini-3.1-flash-lite` (Gemini OpenAI 호환 주소 `https://generativelanguage.googleapis.com/v1beta/openai/`)
- 코드: GitHub `master` 2047830을 그대로 꺼내 저장소 밖 폴더에서 돌렸다. 원시 응답(`runs/gemini_used6m`)은 저장소에 넣지 않는다.
- 링커리어 웹 화면 1세트는 돌리지 않았다(12/6 팀 결정). 그래서 세 모델 비교는 아래 무관심 재현 점검 하나뿐이다.

---

## 1. 무관심 재현 점검 (`--check used6m`, 조건 2, 40명 × 5회 = 200 에피소드)

`scripts/judge_used6m.py`로 본실험 `gpt-5-mini`, `Claude Haiku 4.5`와 같은 패널·질문(폼 2-6)·가중 방식으로 판정했다. `gpt-5-mini`와 `Claude Haiku 4.5` 줄은 `experiments/claude_exploration/README.md`(김민우)에서 옮겼다.

| 대상 | "없다" 비율 (가중) | 95% 구간 | 판정 |
|---|---|---|---|
| 실제 사람 (동의 57명) | **43.9%** | `31.8% ~ 56.7%` | 기준 |
| `gpt-5-mini` (조건 2) | **5.1%** | `1.4% ~ 9.8%` | 열성 사용자 쪽으로 쏠림 |
| `Claude Haiku 4.5` (조건 2) | **49.1%** | `33.9% ~ 64.7%` | 무관심층 재현됨 |
| `Gemini 3.1 Flash-Lite` (조건 2) | **47.0%** | `29.9% ~ 63.5%` | **무관심층 재현됨** |

### 묶음별 비교 ("없다" 비율)
| 묶음 | 실제 사람 | `gpt-5-mini` | `Claude Haiku 4.5` | `Gemini 3.1 Flash-Lite` |
|---|---|---|---|---|
| 재학 | 44.7% (47명) | 4.0% | 50.0% | **53.0%** |
| 졸업 | 40.0% (10명) | 10.0% | 45.0% | **19.0%** |
| 22세 이하 | 70.6% (17명) | 4.0% | 56.0% | **60.0%** |
| 23세 이상 | 32.5% (40명) | 8.0% | 44.7% | **28.0%** |

- 패널 칸별 `Gemini 3.1 Flash-Lite` "없다" 비율(각 50회): `S1(저학년) 60%`, `S2(고학년) 46%`, `J(취업 준비) 0%`, `W(직장인) 38%`.
- 200회 모두 성공했고 무효 0, 다시 물은 에피소드 0, API 실패 0이다. 답은 "있다" 128, "없다" 72.
- 같은 4칸 패널에서 `gpt-5-mini`만 5.1%로 쏠렸고, 다른 두 회사 모델은 사람 구간 안에 들어왔다.

---

## 2. 실행 방법

`.env`는 `OPENAI_BASE_URL`을 위 Gemini 주소로, `OPENAI_API_KEY`를 Gemini 키로 둔다. `config.gemini.ini`의 `MODEL=`을 `gemini-3.1-flash-lite`로 바꾼 뒤(이 브랜치에서는 그 파일을 바꾸지 않았다) 아래 순서로 돌렸다. 실행 설정은 같은 폴더의 `sim_used6m_gemini.json`이다.

```
python scripts/use_provider.py gemini
python scripts/run_simulation.py --check used6m --condition 2 --repeat 1 --seed 1 --limit-personas 1 --config experiments/gemini_exploration/sim_used6m_gemini.json
python scripts/run_simulation.py --check used6m --condition 2 --repeat 5 --seed 1 --config experiments/gemini_exploration/sim_used6m_gemini.json
python -I -X utf8 scripts/judge_used6m.py --human <human_used6m.json> --raw runs/gemini_used6m/raw_responses.used6m.jsonl
```

- 1명 시범(J-01 1회)이 본실행과 같은 에피소드라 본실행은 그 1개를 건너뛰고 199개를 돌렸다. 본실행 1133초.
- 토큰: 본실행 1,261,480(가중 없음). 시범 포함 누적 1,618,691(출력 ×8 입력 환산), 상한 1200만.
- `human_used6m.json`은 폼 소유자(강선우)가 저장소 밖에 둔 묶음 숫자 파일이다.

---

## 3. 한계
- 사전등록 v1에 포함되지 않은 탐색 비교다.
- 모델은 비용이 가장 낮은 것으로 골랐다. `gemini-2.5-flash-lite`가 가장 싸지만 새 키로는 "no longer available to new users"(404)가 나와서, 호출되는 것 중 가장 싼 `gemini-3.1-flash-lite`(100만 토큰당 입력 $0.25, 출력 $1.50, 12/6 가격표 기준)를 썼다. `config.gemini.ini` 기본값 `gemini-3.6-flash`와 다르다.
- 본실험용 `sim_used6m.json`이 강선우 PC에 없어서, 김민우 안내대로 `configs/simulation.dev.json`을 복사해 `personas_dir`(personas_v2/panel), `protocol_version`(v0.2), 출력 폴더만 바꿨다. `token_cap`도 200회가 돌도록 올렸다. 질문 순서(b), 에이전트 이름(참여자)은 dev 설정 값 그대로다.
- 출력 상한이 `gpt-5-mini`·`Claude Haiku 4.5`(2048)와 달리 8192다(`config.gemini.ini` 기본값). 잘린 답은 0건이었다. 온도는 세 설정 모두 비워 두었고 추론 강도는 모두 low다.
- 구간 폭이 34%p(29.9~63.5%)라서 "재현됨"은 사람과 구별되지 않는다는 뜻이지 사람과 같다는 뜻이 아니다.
- 전체는 통과했지만 졸업 묶음은 AI 19.0%, 사람 40.0%로 차이가 크다(사람 10명). J(취업 준비) 칸 페르소나 10명은 50번 모두 "있다"였다. 전체 비율은 재학 묶음(53.0%)이 끌어올린 값이다.
