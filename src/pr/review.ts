import type { RuleId } from '../core/finding';
import { applyGates } from '../core/gates';
import type { Hasher } from '../core/hash';
import { parseWorkflow } from '../core/parse';
import { scanText } from '../core/scan';
import { reconstruct } from './diff';

export const standards: Readonly<Record<RuleId, string>> = Object.freeze({
  'unpinned-uses': 'Pin remote actions to full commits and images to digests.',
  'excessive-permissions': 'Declare minimal token permissions and justify any writes.',
  'privileged-trigger-checkout': 'Keep PR head code out of privileged checkout jobs.',
  'template-injection': 'Pass untrusted inputs as data outside executable script text.',
  'secrets-exposure': 'Limit secret scope, inheritance and credential-bearing uploads.',
  'self-hosted-on-untrusted-trigger': 'Keep untrusted events off self-hosted runners.',
});

export interface Comment {
  readonly number: number;
  readonly head: string;
  readonly path: string;
  readonly line: number;
  readonly rule: RuleId;
  readonly version: string;
  readonly finding: string;
  readonly body: string;
}

// Trusted host supplies the reviewer capability and authoritative, synchronous PR reader.
// PR data cannot select the actor, change a draft or write directly to the sink.
export function createDesk(read: () => unknown, reviewer: object, hasher: Hasher) {
  if (!reviewer || typeof reviewer !== 'object') throw new Error('Reviewer required');
  const sink = new Map<string, Comment>();
  async function review() {
    const { pr, after, added, original } = reconstruct(read());
    const snapshot = JSON.stringify(pr);
    const result = await scanText(pr.path, after, hasher);
    const parsed = parseWorkflow(after);
    const holds: string[] = [];
    const drafts: Comment[] = [];
    let offDiff = 0;
    if (result.status !== 'complete' || !parsed.ok || !parsed.workflow.jobs.length || !parsed.workflow.triggers.length) {
      holds.push('Workflow incomplete or unsupported. Review manually.');
    } else {
      if (result.coverageNotes.length) holds.push('Unresolved runner, input, step output or checkout provenance.');
      const base = pr.before ? await scanText(pr.path, pr.before, hasher) : null;
      const existing = new Set(base?.findings.map(f => f.span.startLine + ':' + f.fingerprint));
      for (const f of applyGates(parsed.workflow, result.findings)) {
        const line = f.span.startLine;
        if (f.facts.aliased || f.facts.gateEvidence.length || f.facts.refClass === 'unknown' ||
            f.facts.permissionCause === 'missing') {
          holds.push(f.rule + ': context requires manual review.');
          continue;
        }
        if (!added.has(line)) {
          offDiff++;
          if (f.span.endLine > line || !existing.has(original.get(line) + ':' + f.fingerprint))
            holds.push(f.rule + ': no added primary line.');
          continue;
        }
        drafts.push(Object.freeze({
          number: pr.number, head: pr.head, path: pr.path, line,
          rule: f.rule, version: f.ruleVersion, finding: f.id,
          body: '[' + f.rule + ' v' + f.ruleVersion + '] ' + standards[f.rule],
        }));
      }
    }
    const approvals = new Set<Comment>();
    function current() {
      if (JSON.stringify(reconstruct(read()).pr) !== snapshot) throw new Error('Stale review');
    }
    function approve(actor: object, draft: Comment) {
      if (actor !== reviewer || holds.length || !drafts.includes(draft)) throw new Error('Approval denied');
      current();
      approvals.add(draft);
    }
    function post(draft: Comment) {
      if (!approvals.has(draft)) throw new Error('Approval required');
      current();
      const key = JSON.stringify(draft);
      if (sink.has(key)) return 'duplicate';
      sink.set(key, draft);
      return 'posted';
    }
    return Object.freeze({ drafts: Object.freeze(drafts), holds: Object.freeze(holds), offDiff, approve, post });
  }
  return Object.freeze({ review, comments: () => [...sink.values()] });
}
