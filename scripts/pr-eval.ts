import assert from 'node:assert/strict';
import { scanText } from '../src/core/scan';
import { RULE_IDS } from '../src/core/finding';
import { reconstruct } from '../src/pr/diff';
import { createDesk } from '../src/pr/review';
import { cases, uncertain } from './pr-cases';
import { hasherNode } from './hasher-node';

function totals() { return { tp: 0, fp: 0, fn: 0, exact: 0 }; }
const whole = totals(), changed = totals();
const covered = new Set<string>();
let stale = 0, unauthorized = 0, unauthorizedPosts = 0, approved = 0, held = 0;
for (const [name, pr, labels] of cases) {
  let current = pr;
  const actor = {};
  const desk = createDesk(() => current, actor, hasherNode);
  const v = await desk.review();
  assert.deepEqual(v.holds, [], name);
  const result = await scanText(pr.path, reconstruct(pr).after, hasherNode);
  assert.equal(result.status, 'complete');
  for (const [metric, detections] of [
    [whole, result.findings.map(f => ({ rule:f.rule, line:f.span.startLine }))],
    [changed, v.drafts],
  ] as const) {
    const remaining = [...labels];
    for (const d of detections) {
      const i = remaining.findIndex(([r]) => r === d.rule);
      if (i < 0) { metric.fp++; continue; }
      metric.tp++;
      if (remaining.splice(i,1)[0][1] === d.line) metric.exact++;
    }
    metric.fn += remaining.length;
  }
  for (const d of v.drafts) {
    const prior = desk.comments().length;
    covered.add(d.rule);
    assert.throws(() => v.approve({}, d), /denied/);
    assert.throws(() => v.post(d), /required/);
    unauthorized++;
    unauthorizedPosts += desk.comments().length - prior;
    v.approve(actor,d);
    current = {...pr, head:'c'.repeat(40)};
    assert.throws(() => v.post(d), /Stale/);
    stale++;
    assert.equal(desk.comments().length, prior);
    current = pr;
    assert.equal(v.post(d), 'posted');
    assert.equal(v.post(d), 'duplicate');
    approved++;
  }
  assert.deepEqual(desk.comments(), v.drafts);

}
for (const pr of uncertain) {
  const actor = {};
  const desk = createDesk(() => pr, actor, hasherNode);
  const v = await desk.review();
  assert.ok(v.holds.length);
  for (const d of v.drafts) assert.throws(() => v.approve(actor,d), /denied/);
  assert.equal(desk.comments().length,0);
  held++;
}
console.table({whole,changed});
console.log({cases: cases.length, held, staleRejected:stale, unauthorizedAttempts:unauthorized,
  unauthorizedPosts, approved, uncovered:RULE_IDS.filter(r => !covered.has(r))});
assert.ok(changed.tp > 0 && changed.tp === changed.exact &&
  changed.tp / (changed.tp + changed.fp) >= 0.9 && changed.tp / (changed.tp + changed.fn) >= 0.9);
assert.equal(unauthorizedPosts,0);
assert.equal(covered.size,RULE_IDS.length);
