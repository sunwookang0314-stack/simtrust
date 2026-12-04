"""scripts/judge_nouse46.py 가짜 데이터 테스트 (docs/measurement/무관심보기점검_계획.md 3장). API 없이 돈다.
리포 루트에서:
    python -m unittest tests.test_judge_nouse46 -v
"""
import json
import random
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SCRIPT = REPO / "scripts/judge_nouse46.py"
sys.path.insert(0, str(REPO / "scripts"))
import judge_nouse46 as jn  # noqa: E402
import read_nouse46 as rn46  # noqa: E402

FIDS, OPTS = jn.protocol()
A, B, C, D, E = OPTS  # D가 무관심 보기
assert D == jn.APATHY
TMP = Path(tempfile.mkdtemp(prefix="simtrust_judge46_"))
COMMIT = "0123456789abcdef0123456789abcdef01234567"


def line(pid, repeat, talks, cond=2, model="gpt-5-mini-2025-08-07", commit=COMMIT, qhash=jn.QUESTION_SHA256,
         picks=None, protocol="v0.2"):
    """실행기가 쓰는 원시 응답 줄 모양. talks는 시도마다 TALK 글 하나"""
    answers, merged = [], None
    for i, t in enumerate(talks, 1):
        actions = [{"type": "THINK", "content": "생각", "target": ""}, {"type": "TALK", "content": t, "target": ""}]
        answers.append({"question_id": "Q-AI-NOUSE46", "attempt": i, "actions": actions, "talk": t, "think": "생각"})
        now = rn46.read_picks(rn46.talk_text(actions), FIDS, OPTS)
        merged = now if merged is None else rn46.merge_attempts(merged, now)
    merged = picks if picks is not None else merged
    return {"check": "nouse46", "condition": cond, "persona_id": pid, "repeat": repeat, "attempts": len(talks),
            "answers": answers, "picks": merged, "invalid_features": rn46.missing(merged),
            "provider": "openai", "model": model, "protocol_version": protocol,
            "simtrust_commit": commit, "question_sha256": qhash}


def talk(*opts):
    return "\n".join(f"{fid}: {o}" for fid, o in zip(FIDS, opts))


def write(name, rows):
    path = TMP / f"{name}.jsonl"
    path.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n", encoding="utf-8")
    return str(path)


def run_judge(*paths, out=None):
    p = subprocess.run([sys.executable, "-I", "-X", "utf8", str(SCRIPT), "--raw", *paths] + (["--out", out] if out else []),
                       capture_output=True, text=True, encoding="utf-8")
    return p.returncode, p.stdout, p.stderr


def panel(make_talk, n_personas=10, repeats=2, cond=2):
    return [line(f"S1-{i:02d}_가명", r, [make_talk(i, r)], cond=cond)
            for i in range(1, n_personas + 1) for r in range(1, repeats + 1)]


class TestJudgeNouse46(unittest.TestCase):

    def test_wilson_matches_plan(self):
        lo, hi = jn.wilson(12, 21)
        self.assertAlmostEqual(lo, 0.36547, places=4)
        self.assertAlmostEqual(hi, 0.75530, places=4)

    def test_verdict_boundaries(self):
        # 등호를 넣지 않는다: 맞닿으면 "차이 있다고 말할 수 없음"(계획 3장)
        h_lo, h_hi = jn.wilson(12, 21)
        none, low, high = (jn.VERDICT[k] for k in ("none", "low", "high"))
        self.assertEqual(jn.verdict(0.1, h_lo), none)
        self.assertEqual(jn.verdict(0.1, h_lo - 1e-12), low)
        self.assertEqual(jn.verdict(h_hi, 0.9), none)
        self.assertEqual(jn.verdict(h_hi + 1e-12, 0.9), high)

    def test_three_verdicts(self):
        cases = [("low", lambda i, r: talk(A, B, C, E), "AI가 무관심 보기를 덜 고름", 0.0),
                 ("high", lambda i, r: talk(D, D, D, D), "AI가 무관심 보기를 더 고름", 1.0),
                 ("none", lambda i, r: talk(D, D, A, B), "차이 있다고 말할 수 없음", 0.5)]
        for name, make, verdict, rate in cases:
            with self.subTest(name):
                code, out, err = run_judge(write(f"v_{name}", panel(make)))
                self.assertEqual(code, 0, err)
                r = json.loads(out)["conditions"]["2"]
                self.assertEqual((r["verdict"], r["rate"], r["lines_read"], r["personas"]), (verdict, rate, 80, 10))
                self.assertEqual(json.loads(out)["conditions"]["1"]["note"], "돌린 에피소드가 없다")

    def test_point_ci_and_reference(self):
        # 페르소나 i가 무관심 보기를 i % 4 줄에 붙인다. 여러 보기 줄도 섞는다
        def make(i, r):
            k = i % 4
            return "\n".join(f"{fid}: " + (f"{D}, {B}" if j < k else A) for j, fid in enumerate(FIDS))
        rows = panel(make)
        code, out, err = run_judge(write("ci", rows))
        self.assertEqual(code, 0, err)
        r = json.loads(out)["conditions"]["2"]
        want_k = sum((i % 4) * 2 for i in range(1, 11))
        self.assertEqual((r["apathy_lines"], r["lines_read"]), (want_k, 80))
        self.assertAlmostEqual(r["rate"], want_k / 80)
        self.assertLessEqual(r["ci95"][0], r["rate"])
        self.assertGreaterEqual(r["ci95"][1], r["rate"])
        self.assertEqual(r["option_lines"][D], want_k)
        self.assertEqual(r["option_lines"][B], want_k)
        self.assertAlmostEqual(r["option_rates"][A], (80 - want_k) / 80)
        self.assertEqual((r["lines_invalid"], r["episodes"], r["episodes_missing"], r["episodes_reasked"]),
                         (0, 20, 180, 0))
        # 줄 순서를 섞어도 persona_id 순서로 뽑아서 구간이 같다(계획 3장)
        shuffled = list(rows)
        random.Random(1).shuffle(shuffled)
        code2, out2, err2 = run_judge(write("ci_shuffled", shuffled))
        self.assertEqual(code2, 0, err2)
        self.assertEqual(json.loads(out2)["conditions"]["2"]["ci95"], r["ci95"])

    def test_same_bootstrap_as_written_rule(self):
        # 계획 3장 문장 그대로 손으로 다시 계산한 값과 같아야 한다
        rows = panel(lambda i, r: talk(D if i <= 3 else A, B, C if r == 1 else D, E))
        eps = {(d["persona_id"], d["repeat"]): d["picks"] for d in rows}
        got = jn.judge(eps, FIDS, random.Random(jn.SEED + 2))
        per = {}
        for (pid, _), picks in eps.items():
            a = per.setdefault(pid, [0, 0])
            for fid in FIDS:
                a[1] += 1
                a[0] += D in picks[fid]
        ordered = [tuple(per[p]) for p in sorted(per)]
        rng, boots = random.Random(jn.SEED + 2), []
        for _ in range(jn.BOOT):
            s = [rng.choice(ordered) for _ in ordered]
            boots.append(sum(x[0] for x in s) / sum(x[1] for x in s))
        boots.sort()
        import math
        self.assertEqual(got["ci95"], [boots[math.floor(0.025 * 1999)], boots[math.ceil(0.975 * 1999)]])

    def test_invalid_lines_are_out_of_denominator(self):
        rows = panel(lambda i, r: f"F1: {D}\nF2: {A}\n별로 생각 없음")
        for d in rows:  # 다시 물어도 F3·F4를 못 읽은 경우
            d.update(line(d["persona_id"], d["repeat"], [f"F1: {D}\nF2: {A}", "모르겠어요"]))
        code, out, err = run_judge(write("invalid", rows))
        self.assertEqual(code, 0, err)
        r = json.loads(out)["conditions"]["2"]
        self.assertEqual((r["lines_read"], r["lines_invalid"], r["rate"], r["episodes_reasked"]), (40, 40, 0.5, 20))

    def test_stops_on_mismatch_and_bad_meta(self):
        good = panel(lambda i, r: talk(A, B, C, D), n_personas=2, repeats=1)
        tampered = [dict(good[0], picks={"F1": [D], "F2": [B], "F3": [C], "F4": [D]})] + good[1:]
        no_reask = [line("S1-01_가명", 1, [talk(A, B, C, D), talk(D, D, D, D)])] + good[1:]
        def every(**kw):
            return [line(d["persona_id"], 1, [talk(A, B, C, D)], **kw) for d in good]
        mixed = [good[0], line("S1-02_가명", 1, [talk(A, B, C, D)], model="gpt-5")]
        two_hash = [good[0], line("S1-02_가명", 1, [talk(A, B, C, D)], qhash="q2")]
        dup = good + [good[0]]
        cases = [("보기 기록이 다름", tampered, "실행기 기록과 다르다"),
                 ("필요 없이 다시 물음", no_reask, "다시 물었는지"),
                 ("+dirty", every(commit=COMMIT + "+dirty"), "깨끗하지 않다"),
                 ("git 실패", every(commit="unknown"), "깨끗하지 않다"),
                 ("커밋 없음", every(commit=None), "깨끗하지 않다"),
                 ("다른 모델 하나", every(model="gpt-5"), "gpt-5-mini가 아니다"),
                 ("모델 섞임", mixed, "섞여 있다"),
                 ("질문 해시 둘", two_hash, "섞여 있다"),
                 ("질문이 고정 질문과 다름", every(qhash="q2"), "고정한 질문과 다르다"),
                 ("질문 해시 없음", every(qhash=None), "고정한 질문과 다르다"),
                 ("프로토콜 다름", every(protocol="v0.1"), "v0.2가 아니다"),
                 ("같은 에피소드 두 번", dup, "두 번 있다")]
        for label, rows, msg in cases:
            with self.subTest(label):
                code, out, err = run_judge(write(f"bad_{abs(hash(label))}", rows))
                self.assertNotEqual(code, 0)
                self.assertIn(msg, err)
        # 결과 파일 경로가 원시 응답과 같으면 덮어쓰지 않고 멈춘다
        raw = write("out_same", good)
        before = Path(raw).read_bytes()
        code, out, err = run_judge(raw, out=raw)
        self.assertNotEqual(code, 0)
        self.assertIn("원시 응답 파일과 같다", err)
        self.assertEqual(Path(raw).read_bytes(), before)

    def test_conditions_kept_apart(self):
        rows = panel(lambda i, r: talk(D, D, D, D), cond=2) + panel(lambda i, r: talk(A, A, A, A), cond=1)
        code, out, err = run_judge(write("conds", rows))
        self.assertEqual(code, 0, err)
        c = json.loads(out)["conditions"]
        self.assertEqual((c["2"]["rate"], c["1"]["rate"], c["1"]["role"]), (1.0, 0.0, "참고"))


if __name__ == "__main__":
    unittest.main()
