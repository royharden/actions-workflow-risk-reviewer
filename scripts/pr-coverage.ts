import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scanText } from '../src/core/scan';
import { evaluate } from './eval';
import { createDesk } from '../src/pr/review';
import { fixture } from './pr-cases';
import { hasherNode } from './hasher-node';

// Preserve the frozen labels and do not replace the browser report.
const report = await evaluate([]);
assert.ok(report.coverage.every(c => c.matchesExpected));
console.table(report.rows.filter(r => r.split === 'heldout' && r.tool === 'rules').map(r => {
  assert.ok(r.metrics);
  const {tp,fp,fn} = r.metrics;
  return {rule:r.rule,tp,fp,fn};
}));
for (const file of ['dev/d17-push-contexts.yml','heldout/h22-pr-title-injection.yml']) {
  const text = readFileSync('fixtures/workflows/'+file, 'utf8').replace(/\r\n/g,'\n');
  const scan = await scanText(file, text, hasherNode);
  assert.ok(scan.coverageNotes.some(note => note.includes('step output provenance unresolved')), file);
  const lines = text.trimEnd().split('\n');
  const pr = fixture('@@ -0,0 +1,'+lines.length+' @@\n+'+lines.join('\n+')+'\n', []);
  const actor = {};
  const desk = createDesk(() => pr,actor,hasherNode);
  const review = await desk.review();
  assert.ok(review.holds.some(h => h.includes('provenance')));
  for (const d of review.drafts) assert.throws(() => review.approve(actor,d));
  assert.equal(desk.comments().length,0);
  console.log(file,'manual review required');
}
