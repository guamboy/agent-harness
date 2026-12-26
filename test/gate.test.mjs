import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { evaluate, JOBS, render, REVIEWERS } from '../scripts/gate.mjs';

const verdict = (v = 'pass', findings = []) => JSON.stringify({ verdict: v, summary: 's', findings });
function needs(changes = {}) {
  const all = Object.fromEntries(
    JOBS.map((job) => [job, { result: 'success', outputs: REVIEWERS.includes(job) ? { verdict: verdict() } : {} }]),
  );
  return { ...all, ...changes };
}
const passes = (n, enabled = 'true') => evaluate({ needs: n, enabled }).pass;

test('passes when everything explicitly passed', () => assert.equal(passes(needs()), true));

test('blocks when any job did not succeed or is missing', () => {
  for (const job of JOBS) {
    for (const result of ['failure', 'cancelled', 'skipped', undefined]) {
      assert.equal(passes(needs({ [job]: { ...needs()[job], result } })), false, `${job} ${result}`);
    }
    assert.equal(passes(needs({ [job]: undefined })), false);
  }
});

test('blocks on a failing, empty or malformed verdict', () => {
  const bad = [verdict('fail'), verdict('PASS'), '', undefined, '{', 'null', '[]', '"pass"', '{}', '{"verdict":"pass"}'];
  for (const job of REVIEWERS) {
    for (const raw of bad) {
      assert.equal(passes(needs({ [job]: { result: 'success', outputs: { verdict: raw } } })), false, `${job} ${raw}`);
    }
  }
});

test('blocks a pass that contradicts its own findings, but allows notes', () => {
  const review = (severity) => needs({ review: { result: 'success', outputs: { verdict: verdict('pass', [{ severity, problem: 'p' }]) } } });
  assert.equal(passes(review('blocking')), false);
  assert.equal(passes(review(undefined)), false);
  assert.equal(passes(review('note')), true);
});

test('blocks unless the pipeline is switched on', () => {
  for (const enabled of [undefined, '', 'false', 'TRUE']) {
    assert.equal(evaluate({ needs: needs(), enabled }).pass, false);
  }
});

test('blocks with no input at all', () => assert.equal(passes(undefined), false));

test('only code problems are fixable', () => {
  const fixable = (changes) => evaluate({ needs: needs(changes), enabled: 'true' }).fixable;
  assert.equal(fixable({}), false);
  assert.equal(fixable({ tests: { result: 'failure' } }), true);
  assert.equal(fixable({ review: { result: 'success', outputs: { verdict: verdict('fail') } } }), true);
  assert.equal(fixable({ review: { result: 'failure', outputs: {} } }), false);
});

test('report makes reviewer text inert', () => {
  const text = render({ pass: false, reasons: ['r'], findings: [{ job: 'review', severity: 'blocking', file: 'a.mjs', line: 3, problem: '@claude <img> [x](http://e)\n# hi' }] });
  assert.ok(!/@claude|<img>|\]\(|^# hi/m.test(text));
  assert.ok(text.includes('a.mjs:3'));
});

test('exit code carries the decision', () => {
  const run = (env) => spawnSync(process.execPath, ['scripts/gate.mjs'], { env: { ...process.env, ...env } }).status;
  assert.equal(run({ NEEDS: JSON.stringify(needs()), PIPELINE_ENABLED: 'true' }), 0);
  assert.equal(run({ NEEDS: JSON.stringify(needs()), PIPELINE_ENABLED: 'false' }), 1);
  assert.equal(run({ NEEDS: 'garbage', PIPELINE_ENABLED: 'true' }), 1);
});
