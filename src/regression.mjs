import { answered, unknown, invalid } from './lib.mjs'
import { S, inText } from './reader.mjs'

const results = { ...S.list(S.obj({ name: S.text, result: S.one('pass', 'fail', 'not_run') })), type: ['array', 'null'] }
const review = { ...S.obj({ verdict: S.one('pass', 'fail', 'inconclusive'), regression_found: { type: ['boolean', 'null'] }, summary: S.text, failing_tests: S.list(S.text), missing: S.list(S.text) }), type: ['object', 'null'] }
const conflict = { ...S.obj({ run: S.one('baseline', 'current'), total: S.text }), type: ['object', 'null'] }
const compares = f => f.topic === 'test_comparison' && f.baseline?.length > 0 && f.current?.length > 0

function run(f) {
  const { topic, baseline, current, review: judged } = f
  if (topic === 'other') return invalid('This service checks for regressions in tests, code changes and regression models; the question is about something else.')
  if (!compares(f) && judged && judged.verdict !== 'inconclusive') return answered(judged.summary,
    { regression_found: topic === 'model_evaluation' ? null : judged.verdict === 'pass' ? false : judged.regression_found, verdict: judged.verdict, summary: judged.summary, failing_tests: judged.failing_tests },
    'the facts supplied in the question', "a language model's review of the facts in the question")
  if (topic !== 'test_comparison') return unknown(judged?.summary ?? 'The question does not give enough facts for a verdict.', judged?.missing ?? ['the facts to be checked'])
  if (!baseline?.length && !current?.length) return unknown('No test results were supplied, and this service cannot run a private suite, so no regression verdict is possible.', ['baseline test results', 'current test results'])
  if (!baseline?.length) return unknown('Only the current results were supplied. Without a baseline a failure cannot be called a regression.', ['baseline test results'])
  if (!current?.length) return unknown('Only the baseline results were supplied, so nothing shows how the tests behave now.', ['current test results'])
  const b = new Map(baseline.map(t => [t.name, t.result])), c = new Map(current.map(t => [t.name, t.result]))
  const pick = f => [...b].filter(([n, r]) => f(r, c.get(n) ?? 'not_run')).map(([n]) => n)
  const failing = pick((x, y) => x === 'pass' && y === 'fail'), still = pick((x, y) => x === 'fail' && y === 'fail'), fixed = pick((x, y) => x === 'fail' && y === 'pass'), notRun = pick((x, y) => x !== 'not_run' && y === 'not_run')
  const fresh = [...c].filter(([n, r]) => r === 'fail' && !b.has(n)).map(([n]) => n)
  const names = l => `(${l.join(', ')})`
  // A stated total is a conflict only if its numbers really differ from the results listed for that run.
  const said = f.conflict?.total.match(/\d+/g)?.map(Number), listed = [...(f.conflict?.run === 'baseline' ? b : c).values()]
  const conflict = said && ['pass', 'fail'].some(r => { const n = listed.filter(x => x === r).length; return n > 0 && !said.includes(n) }) ? f.conflict.total.trim() : null
  const also = [still.length && `${still.length} already failing ${names(still)}`, fixed.length && `${fixed.length} fixed ${names(fixed)}`, fresh.length && `${fresh.length} failing with no baseline ${names(fresh)}`, notRun.length && `${notRun.length} not run this time ${names(notRun)}`].filter(Boolean)
  const summary = `${failing.length ? `Regression: ${failing.length} test${failing.length > 1 ? 's' : ''} that passed before now fail ${names(failing)}.` : 'No regression: nothing that passed before fails now.'}${also.length ? ` Also: ${also.join('; ')}.` : ''}${conflict ? ` The stated total "${conflict}" does not match the tests listed.` : ''}`
  return answered(summary,
    { regression_found: failing.length > 0, verdict: failing.length ? 'fail' : 'pass', summary, failing_tests: failing, still_failing: still, fixed_tests: fixed, new_failures: fresh, not_run: notRun, conflict, compared: { baseline: b.size, current: c.size } },
    'the results supplied in the question', 'supplied test results')
}

export const regression = {
  effort: 'medium',
  schema: S.obj({ topic: S.one('test_comparison', 'code_change', 'model_evaluation', 'other'), baseline: results, current: results, conflict, review }),
  guide: `Service: finds regressions. It compares two runs of the same tests, judges whether a described change breaks behaviour that worked, and checks the evaluation of statistical regression models.
- topic: "test_comparison" if the question gives test, check or build results, or asks whether they got worse, even when no results are given; "code_change" if it describes a change to code, configuration, a dependency or a service and asks whether it breaks something, is safe or carries regression risk, without results of two runs; "model_evaluation" if it is about a statistical or machine-learning regression model, its metrics, data split or conclusions; "other" for anything else.
- baseline is the earlier, reference or known-good run. current is the later run, the candidate or the change under test. Each is a list of tests, or null if its per-test results are not in the question. Counts alone ("48 passed") are not per-test results. Give only results the question states. A result you worked out by tracing code never goes in a run, only in review.
- name: the test's own identifier or title as written, spelled the same in both lists, without its status, timing, percentage or bullet. Keep a path or class prefix that is joined to it (tests/test_a.py::test_x, Class.method, pkg/Test). In a breadcrumb with separators such as "›" or ">", use only the last part, unless two tests would then have the same name. If the same test ran in several environments, put the environment as written before the name, joined by ": ", in both lists. Suites, files and summary lines are not tests when they contain the individual tests.
- result: "pass" for passed, ok, green or expected failure turned pass; "fail" for failed, error, crash or timeout; "not_run" for skipped, disabled, pending, not executed, a dash or an empty cell. If a test was retried, use its final result.
- What a program does with an input ("exits 1 on X", "returns 404 for Y") is behaviour, not a test result: rejecting X can be exactly right. If the question says what should happen, "pass" is that it did, so accepting an input that should be rejected is "fail". If it does not say, give null for both runs and judge it in review. Only the exit code of a test, build or lint command itself is a result.
- Expand wording such as "all five passed" or "everything else passed" to every test it covers, using names given anywhere in the question.
- Leave a test out of a run that does not mention it, unless such wording covers it.
- conflict: if every test of a run is listed one by one and a line of totals for that same run ("3 passed, 0 failed") disagrees with those results, that run and the line copied exactly; else null. Totals that cover more tests than are listed are not a conflict.
- review: null if both runs are given test by test, or the topic is "other". Otherwise this one field is your own expert judgement of the facts in the question, worked out step by step before you answer:
  - Trace what the old and the new code return for the inputs given and for the edge cases the change touches. Recompute every metric and figure that can be recomputed. Check a model evaluation for leakage, unlike test data, a wrong reading of a metric, wrong arithmetic and results nobody could repeat.
  - verdict "fail": something that worked before now breaks or can break for realistic inputs, a required existing test fails, or the evaluation or its conclusion is not valid. "pass": the facts show behaviour is kept, or the evaluation and its conclusion hold. "inconclusive": the facts needed are not in the question, such as a build, repository or suite that is only named. If the code and the input are given, trace them and decide; that no run of the new code is reported is then no reason for "inconclusive".
  - If the program treats the same input otherwise than the baseline did, and the question neither calls that wanted nor calls the baseline wrong, the verdict is "fail": what the baseline did, rejecting an input included, is the behaviour that worked. Name the input and both behaviours, and say that it is no regression if the change was intended.
  - Do not call a failure a regression when nothing shows that it worked before; an existing test that must pass and fails is still verdict "fail". A deliberate, announced change of behaviour is not a regression by itself, but say who it affects.
  - regression_found: true if behaviour that worked is broken, false if it is kept, null if that cannot be told or the question is about a statistical model.
  - summary: two to four plain sentences, the verdict first, then the exact reason with the inputs, outputs or corrected figures, then the check or fix that settles it. State nothing as fact that is not in the question or does not follow from it.
  - failing_tests: names of tests the question says fail now, or that must fail by your trace, as written; else empty.
  - missing: what is needed when the verdict is "inconclusive"; else empty.`,
  check(f, q) {
    for (const k of ['baseline', 'current']) {
      const seen = new Map()
      for (const t of f[k] ?? []) {
        if (!inText(t.name, q) && !t.name.split(/::|[.:#›>|]|\s[/–-]\s/).every(part => part.trim() && inText(part, q))) return `${k}: "${t.name}" is not in the question`
        if (seen.has(t.name) && seen.get(t.name) !== t.result) return `${k}: "${t.name}" has two results`
        seen.set(t.name, t.result)
      }
    }
    for (const name of f.review?.failing_tests ?? []) if (!inText(name, q)) return `review: "${name}" is not in the question`
    if (f.conflict && !inText(f.conflict.total, q)) return `the total "${f.conflict.total}" is not in the question`
    if (f.review && !f.review.summary.trim()) return 'review: no summary'
    return null
  },
  // Two reviews agree if their verdicts do; their wording always differs. A comparison without any difference agrees with a review that passes.
  key: f => {
    const r = run(f), lists = ['failing_tests', 'still_failing', 'fixed_tests', 'new_failures', 'not_run'].map(k => [...(r[k] ?? [])].sort())
    if (f.topic !== 'other' && f.review && !compares(f)) return JSON.stringify([r.status, f.review.verdict])
    return JSON.stringify(compares(f) && !lists.flat().length ? [r.status, r.verdict] : [r.status, r.missing, ...lists])
  },
  run
}
