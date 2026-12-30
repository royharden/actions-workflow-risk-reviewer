import { expect, it } from 'vitest';
import { scanOne, yaml } from './helpers';

it.each([
  ['pull_request', 'ubuntu-latest', '${{ steps.prepare.outputs.title }}', 'step output'],
  ['workflow_call', 'ubuntu-latest', '${{ inputs.title }}', 'caller input'],
  ['pull_request', '${{ inputs.runner }}', 'ok', 'dynamic'],
])('labels unresolved coverage on %s / %s / %s', async (event, runner, value, label) => {
  const result = await scanOne(yaml('on: '+event, 'permissions: {}', 'jobs:', '  build:',
    '    runs-on: '+runner, '    steps:', '      - run: echo '+value));
  expect(result.status).toBe('complete');
  expect(result.coverageNotes.join(' ')).toContain(label);
});

it('labels invalid YAML as unreviewed', async () => {
  expect((await scanOne('jobs: [')).status).toBe('error');
});
