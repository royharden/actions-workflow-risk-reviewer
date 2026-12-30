import { readFileSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { createDesk } from '../src/pr/review';
import { hasherNode } from './hasher-node';
import { cases } from './pr-cases';

async function main() {
  const [file, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error();
  if (!file) throw new Error();
  const demo = file === '--simulate';
  function read() {
    if (demo) return cases[8][1];
    const info = statSync(file);
    if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error();
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const reviewer = {};
  const desk = createDesk(read, reviewer, hasherNode);
  const review = await desk.review();
  console.log('Drafts:', review.drafts.length, 'Outside diff:', review.offDiff);
  if (review.holds.length) {
    console.log('Manual review required', review.holds);
    process.exitCode = 2;
    return;
  }
  const reader = demo ? null : createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const [i, draft] of review.drafts.entries()) {
      console.log('#'+draft.number, draft.head, draft.path+':'+draft.line, draft.body);
      if (demo) {
        console.log(i === 0 ? 'Simulated reviewer approves first draft' : 'Simulated reviewer skips');
        if (i !== 0) continue;
      } else if (await reader!.question('Type approve to post locally, or Enter to skip > ') !== 'approve') continue;
      review.approve(reviewer, draft);
      console.log(review.post(draft));
    }
    console.log('Local sink', JSON.stringify(desk.comments(), null, 2));
  } finally { reader?.close(); }
}
main().catch(() => { console.error('Review stopped. Check input and reload the current revision.'); process.exitCode = 1; });
