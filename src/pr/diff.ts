import { z } from 'zod';
import { MAX_FILE_BYTES, utf8ByteLength } from '../core/limits';

const revision = z.string().regex(/^[a-f0-9]{40}$/);
const envelope = z.object({
  number: z.number().int().positive().safe(),
  base: revision, head: revision,
  path: z.string().max(255).regex(/^\.github\/workflows\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.ya?ml$/),
  before: z.string().max(MAX_FILE_BYTES),
  patch: z.string().max(3 * MAX_FILE_BYTES),
}).strict();
export type PullRequest = z.infer<typeof envelope>;

function requireDiff(ok: boolean): asserts ok {
  if (!ok) throw new Error('Invalid or inconsistent workflow diff');
}

// One file, LF, complete lines. Both coordinate systems must agree at each hunk.
export function reconstruct(input: unknown) {
  const parsed = envelope.safeParse(input);
  requireDiff(parsed.success);
  const pr = parsed.data;
  const { before, patch, path } = pr;
  requireDiff(pr.base !== pr.head && utf8ByteLength(before) <= MAX_FILE_BYTES);
  requireDiff(!/[\r\0]/.test(before + patch) && (!before || before.endsWith('\n')) && patch.endsWith('\n'));
  const old = before.split('\n').slice(0, -1);
  const lines = patch.split('\n').slice(0, -1);
  requireDiff((lines[0] === '--- a/' + path || (!before && lines[0] === '--- /dev/null')) &&
    lines[1] === '+++ b/' + path);
  const original = new Map<number, number>();
  const added = new Set<number>();
  const out: string[] = [];
  let cursor = 0, i = 2;
  function copyLine() {
    original.set(out.length + 1, cursor + 1);
    out.push(old[cursor++]);
  }
  while (i < lines.length) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: .*)?$/.exec(lines[i++]);
    requireDiff(m !== null);
    const removed = Number(m[2] ?? 1), inserted = Number(m[4] ?? 1);
    const start = Number(m[1]) - Number(removed > 0);
    const target = Number(m[3]) - Number(inserted > 0);
    requireDiff(start >= cursor && start <= old.length);
    while (cursor < start) copyLine();
    requireDiff(out.length === target);
    let changed = false;
    while (i < lines.length && !lines[i].startsWith('@@')) {
      const row = lines[i++], sign = row[0], text = row.slice(1);
      requireDiff(sign === ' ' || sign === '+' || sign === '-');
      if (sign === ' ') original.set(out.length + 1, cursor + 1);
      if (sign !== '+') requireDiff(old[cursor++] === text);
      if (sign !== '-') out.push(text);
      if (sign === '+') added.add(out.length);
      if (sign !== ' ') changed = true;
    }
    requireDiff(changed && cursor === start + removed && out.length === target + inserted);
  }
  requireDiff(i > 2);
  while (cursor < old.length) copyLine();
  const after = out.length ? out.join('\n') + '\n' : '';
  requireDiff(after !== before && utf8ByteLength(after) <= MAX_FILE_BYTES);
  return { pr, after, added, original };
}
