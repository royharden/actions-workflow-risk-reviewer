import { expect, it } from 'vitest';
import { cases, fixture, uncertain } from '../scripts/pr-cases';
import { hasherNode } from '../scripts/hasher-node';
import { reconstruct } from '../src/pr/diff';
import { createDesk } from '../src/pr/review';

it.each(cases)('maps changed lines: %s', async (_, pr, expected) => {
  const desk = createDesk(() => pr, {}, hasherNode);
  const view = await desk.review();
  expect(view.holds).toEqual([]);
  expect(view.drafts.map(d => [d.rule,d.line])).toEqual(expected);
  expect(desk.comments()).toEqual([]);
});
it.each(uncertain.map((pr,i) => [i,pr] as const))('holds uncertain case %d', async (_, pr) => {
  const actor = {};
  const desk = createDesk(() => pr, actor, hasherNode);
  const view = await desk.review();
  expect(view.holds.length).toBeGreaterThan(0);
  for (const draft of view.drafts) expect(() => view.approve(actor,draft)).toThrow();
  expect(desk.comments()).toEqual([]);
});
it('binds exact approved bytes and retries only once', async () => {
  const actor = {};
  const desk = createDesk(() => cases[8][1], actor, hasherNode);
  const view = await desk.review();
  const [a,b] = view.drafts;
  expect(() => view.approve({},a)).toThrow();
  expect(() => view.post(a)).toThrow();
  view.approve(actor,a);
  expect(() => view.post(b)).toThrow();
  expect(() => view.post({...a,body:'replacement'})).toThrow();
  expect(() => view.post({...a,line:9})).toThrow();
  expect(desk.comments()).toHaveLength(0);
  expect(view.post(a)).toBe('posted');
  expect(view.post(a)).toBe('duplicate');
  desk.comments().pop();
  expect(desk.comments()).toEqual([a]);
  expect(Object.isFrozen(a)).toBe(true);
});
it('fails closed on drift, false success and unavailable source', async () => {
  const actor = {};
  const pr = {...cases[0][1]};
  let offline = false;
  const desk = createDesk(() => { if (offline) throw Error(); return pr; }, actor, hasherNode);
  const v = await desk.review();
  const d = v.drafts[0];
  v.approve(actor,d);
  offline = true;
  expect(() => v.post(d)).toThrow();
  offline = false;
  pr.patch = pr.patch.replace('v2','v3');
  expect(() => v.post(d)).toThrow('Stale');
  pr.head = 'd'.repeat(40);
  expect(() => v.approve(actor,d)).toThrow('Stale');
  expect(desk.comments()).toEqual([]);
});
it('rejects forged metadata, context, coordinates and extra files', () => {
  const pr = cases[0][1];
  for (const change of [{approved:true}, {path:'../file.yml'}, {patch:pr.patch.replace('ok','no')},
    {patch:pr.patch.replace('+7','+8')}, {patch:pr.patch+pr.patch}, {patch:pr.patch.replace('-7','-7,2')}])
    expect(() => reconstruct({...pr,...change})).toThrow();
});
it('holds newly relevant unchanged runner lines when the trigger changes', async () => {
  const before = cases[0][1].before.replace('pull_request','push').replace('ubuntu-latest','self-hosted');
  const pr = fixture('@@ -1 +1 @@\n-on: push\n+on: pull_request\n',before.trimEnd().split('\n'));
  const v = await createDesk(() => pr, {}, hasherNode).review();
  expect(v.holds.join(' ')).toContain('no added primary line');
  expect(v.drafts).toEqual([]);
});
