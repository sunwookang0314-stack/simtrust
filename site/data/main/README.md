# 본실험 판정 결과 (한눈에 보기 `#/quick`가 읽음)

- 출처: `experiments/main_results/score_use_seonwoo/` (본 판정, 12/2 23:28 계산, PR #58). 12/4 그대로 복사
  - `cells.csv` = `cells_all_20261202T232819.csv` (sha256 `07f66200…`)
  - `reasons.csv` = `reasons_all_20261202T232819.csv` (sha256 `aee0385f…`)
- 본 판정 칸(안 쓸 이유)은 강선우 코드·양정우 코드로 계산한 것이 같다(`docs/measurement/결과_v1.md` 4장). 쓰는 이유(참고 칸)는 강선우 코드 쪽이다
- AI는 gpt-5-mini 한 모델, 조건 0(페르소나 없음)·1(나이·직업만)·2(페르소나 그대로). 사람은 8개 서비스를 합친 31명
- 칸별 판정표·이유표만 있다. 응답 원문, 판정 시트, 사람 코드 파일은 넣지 않는다
- 화면 판정(`web/src/lib/verdict.js` `verdictV1`)과 이 파일의 `verdict` 칸은 main 칸 전부에서 같다 (12/4 확인)
