import type { RuleId } from '../src/core/finding';
import type { PullRequest } from '../src/pr/diff';

const rows = ['on: pull_request', 'permissions: {}', 'jobs:', '  build:',
  '    runs-on: ubuntu-latest', '    steps:', '      - run: echo ok'];
const path = '.github/workflows/check.yml';
const mutable = '      - uses: example/tool@v2';
function replace(n: number, value: string) {
  return '@@ -'+n+' +'+n+' @@\n-'+rows[n-1]+'\n+'+value+'\n';
}
export function fixture(hunks: string, source = rows): PullRequest {
  return { number: 25, base: 'a'.repeat(40), head: 'b'.repeat(40), path,
    before: source.length ? source.join('\n')+'\n' : '',
    patch: '--- '+(source.length ? 'a/'+path : '/dev/null')+'\n+++ b/'+path+'\n'+hunks };
}
const pin = replace(7, mutable);
const write = replace(2, 'permissions: write-all');
const privileged = ['on: pull_request_target', ...rows.slice(1,6),
  '      - uses: actions/checkout@'+'f'.repeat(40), '        with:',
  '          ref: ${{ github.event.pull_request.head.sha }}'];
export const cases: [string, PullRequest, [RuleId, number][]][] = [
  ['mutable', fixture(pin), [['unpinned-uses',7]]],
  ['write', fixture(write), [['excessive-permissions',2]]],
  ['runner', fixture(replace(5,'    runs-on: self-hosted')), [['self-hosted-on-untrusted-trigger',5]]],
  ['title', fixture(replace(7,'      - run: echo ${{ github.event.pull_request.title }}')), [['template-injection',7]]],
  ['scope', fixture('@@ -2,0 +3,2 @@\n+env:\n+  TOKEN: ${{ secrets.EXAMPLE }}\n'), [['secrets-exposure',4]]],
  ['head', fixture('@@ -0,0 +1,9 @@\n+'+privileged.join('\n+')+'\n', []), [['privileged-trigger-checkout',7]]],
  ['context', fixture('@@ -7 +7,2 @@\n '+mutable+'\n+      - run: echo ok\n', [...rows.slice(0,6),mutable]), []],
  ['safe', fixture(replace(7,'      - run: echo ready')), []],
  ['two hunks', fixture(write+pin), [['excessive-permissions',2],['unpinned-uses',7]]],
];
export const uncertain = [
  fixture(replace(7,'      - run: echo ${{ steps.prepare.outputs.title }}')),
  fixture(replace(1,'on: workflow_call')+replace(7,'      - run: echo ${{ inputs.title }}')),
  fixture(replace(5,'    runs-on: ${{ inputs.runner }}')+pin),
  fixture(replace(7,'      - run: [')),
];
