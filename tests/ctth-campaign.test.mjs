import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/* The campaign store is a plain browser script: give it the two globals it touches
 * and load it, so the tests exercise the real file rather than a copy. */
const source = readFileSync(new URL('../tools/ctth-campaign.js', import.meta.url), 'utf8');
const jar = new Map();
globalThis.localStorage = {
  getItem: k => (jar.has(k) ? jar.get(k) : null),
  setItem: (k, v) => { if (String(v).length > 5e6) throw new Error('quota'); jar.set(k, String(v)); },
  removeItem: k => jar.delete(k),
  key: i => [...jar.keys()][i] ?? null,
  get length() { return jar.size; }
};
const events = {};
globalThis.window = {
  addEventListener: (k, fn) => { (events[k] ||= []).push(fn); },
  console
};
new Function(source)();
const C = globalThis.window.CtthCampaign;

const reset = () => { jar.clear(); C.purge(); };

test('an empty store reads as a valid campaign', () => {
  reset();
  const db = C.read();
  assert.equal(db.format, C.FORMAT);
  assert.deepEqual(Object.keys(db.entities).sort(), ['map', 'mission', 'npc', 'ship', 'story', 'system']);
  assert.equal(C.count(db), 0);
});

test('entities round-trip with stable ids and their tool of origin', () => {
  reset();
  const npc = C.upsert('npc', { name: 'Rafiq the chandler', source: 'icon-spreads', data: { icon: 'The Lady of Tears', reputation: 4 }, spread: { target: 'npc', cards: [{ position: 'Serves', card: 23, up: true }], reading: 'Serves: The Dancer' } });
  assert.ok(npc.id.startsWith('npc-'));
  assert.equal(npc.source, 'icon-spreads');
  assert.equal(npc.spread.cards[0].card, 23);
  const again = C.get('npc', npc.id);
  assert.equal(again.name, 'Rafiq the chandler');
  assert.equal(again.data.icon, 'The Lady of Tears');
  assert.ok(C.all('npc').length === 1);
});

test('a reversed card keeps its orientation, and an upright one gains no flag', () => {
  reset();
  const npc = C.upsert('npc', { name: 'Test 6', source: 'icon-spreads', data: {}, spread: { target: 'npc', cards: [{ position: 'Serves', card: 33, up: true, rev: true }, { position: 'Want', card: 34, up: true }], reading: '' } });
  const again = C.get('npc', npc.id);
  assert.equal(again.spread.cards[0].rev, true);
  assert.equal('rev' in again.spread.cards[1], false);
});

test('a write keeps the id, keeps created, and moves updated', async () => {
  reset();
  const first = C.upsert('mission', { name: 'Recover a missing courier', source: 'mission-board', data: { employer: 'The Consortium' } });
  await new Promise(r => setTimeout(r, 15));
  const second = C.patch('mission', first.id, { data: { reward: '8000 birr' } });
  assert.equal(second.id, first.id);
  assert.equal(second.created, first.created);
  assert.ok(second.updated >= first.updated);
  assert.equal(second.data.employer, 'The Consortium');
  assert.equal(second.data.reward, '8000 birr');
});

test('refs merge instead of replacing, so two tools can point at one entity', () => {
  reset();
  const e = C.upsert('npc', { name: 'Sabah', source: 'sheets', refs: { sheetId: 'sheet-1' } });
  C.patch('npc', e.id, { refs: { isNpcId: 'spread-7' } });
  const back = C.get('npc', e.id);
  assert.equal(back.refs.sheetId, 'sheet-1');
  assert.equal(back.refs.isNpcId, 'spread-7');
});

test('prototype keys and deep junk never reach the store', () => {
  reset();
  const e = C.upsert('npc', { name: 'x', data: { __proto__: { polluted: true }, constructor: 'nope', ok: 'yes', nested: { a: { b: { c: { d: { e: 1 } } } } } } });
  assert.equal(e.data.ok, 'yes');
  assert.equal(Object.hasOwn(e.data, 'constructor'), false);
  assert.equal({}.polluted, undefined);
  const raw = JSON.parse(localStorage.getItem(C.KEY));
  assert.equal(raw.entities.npc[e.id].data.ok, 'yes');
  assert.equal(JSON.stringify(raw).includes('nope'), false);
});

test('links join two entities and survive a re-read', () => {
  reset();
  const npc = C.upsert('npc', { name: 'Rafiq', source: 'icon-spreads' });
  const job = C.upsert('mission', { name: 'Cargo run', source: 'mission-board' });
  assert.ok(C.link({ kind: 'npc', id: npc.id }, { kind: 'mission', id: job.id }, 'owes'));
  const links = C.linksOf('npc', npc.id);
  assert.equal(links.length, 1);
  assert.equal(links[0].entity.name, 'Cargo run');
  assert.equal(links[0].other.kind, 'mission');
  C.unlink({ kind: 'npc', id: npc.id }, { kind: 'mission', id: job.id }, 'owes');
  assert.equal(C.linksOf('npc', npc.id).length, 0);
});

test('links only join entities that exist, and removing an entity clears its links', () => {
  reset();
  const npc = C.upsert('npc', { name: 'Rafiq', source: 'sheets' });
  assert.equal(C.link({ kind: 'npc', id: npc.id }, { kind: 'mission', id: 'nope' }, 'owes'), false);
  const ship = C.upsert('ship', { name: 'Scarab', source: 'sheets' });
  C.link({ kind: 'npc', id: npc.id }, { kind: 'ship', id: ship.id }, 'crew of');
  C.remove('npc', npc.id);
  assert.equal(C.linksOf('ship', ship.id).length, 0);
});

test('subscribers hear about local writes, and a failed write reports false', () => {
  reset();
  let heard = 0;
  const off = C.subscribe(() => heard++);
  C.upsert('npc', { name: 'Rafiq', source: 'sheets' });
  assert.equal(heard, 1);
  off();
  C.upsert('npc', { name: 'Sabah', source: 'sheets' });
  assert.equal(heard, 1);
  const original = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => { throw new Error('quota'); };
  assert.equal(C.upsert('npc', { name: 'Quota', source: 'sheets' }), null);
  globalThis.localStorage.setItem = original;
});

test('a backup carries every kind and restores either merged or replacing', () => {
  reset();
  C.upsert('npc', { id: 'npc-a', name: 'A', source: 'sheets' });
  C.upsert('system', { id: 'system-a', name: 'Kua', source: 'mission-board', data: { star: 'F-type' } });
  const backup = JSON.parse(JSON.stringify(C.exportAll()));
  assert.equal(backup.entities.npc['npc-a'].name, 'A');
  reset();
  C.upsert('npc', { id: 'npc-b', name: 'B', source: 'sheets' });
  C.importAll(backup);
  assert.ok(C.get('npc', 'npc-a'));
  assert.ok(C.get('npc', 'npc-b'));
  assert.equal(C.get('system', 'system-a').data.star, 'F-type');
  C.importAll(backup, 'replace');
  assert.ok(C.get('npc', 'npc-a'));
  assert.equal(C.get('npc', 'npc-b'), null);
  assert.throws(() => C.importAll({ format: 'something-else' }), /not a Coriolis campaign/);
});

test('the debounced saver coalesces keystrokes into one write per kind', async () => {
  reset();
  const save = C.saver(30);
  save('npc', { id: 'npc-z', name: 'R', source: 'sheets', data: { notes: 'a' } });
  save('npc', { id: 'npc-z', name: 'Ra', source: 'sheets', data: { notes: 'ab' } });
  save('npc', { id: 'npc-z', name: 'Raf', source: 'sheets', data: { notes: 'abc' } });
  assert.equal(C.get('npc', 'npc-z'), null);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(C.get('npc', 'npc-z').name, 'Raf');
  assert.equal(C.get('npc', 'npc-z').data.notes, 'abc');
});

/* ---- several campaigns ---- */
/* The store fixes its campaign when the page loads, so each test loads a fresh copy of the script. */
function load() {
  const w = { addEventListener() {}, console };
  const prev = globalThis.window;
  globalThis.window = w;
  new Function(source)();
  globalThis.window = prev;
  return w.CtthCampaign;
}

test('a first visit has one campaign, "main", on the original keys', () => {
  jar.clear();
  const c = load();
  assert.equal(c.ACTIVE, 'main');
  assert.equal(c.KEY, 'ctth-campaign-v1');
  assert.deepEqual(c.campaigns().map(x => [x.id, x.name, x.active]), [['main', 'Campaign 1', true]]);
  assert.equal(c.scope('mb-log'), 'mb-log');
});

test('another campaign gets its own store and prefixes only campaign state', () => {
  jar.clear();
  let c = load();
  c.upsert('npc', { name: 'Rafiq', data: {} });
  const second = c.createCampaign('The Algol run');
  assert.ok(second && second.id !== 'main');
  assert.ok(c.setActive(second.id));
  c = load();
  assert.equal(c.ACTIVE, second.id);
  assert.equal(c.KEY, `ctth-campaign-v1:${second.id}`);
  assert.equal(c.count(c.read()), 0, 'the new campaign starts empty');
  assert.equal(c.scope('mb-log'), `c-${second.id}/mb-log`);
  assert.equal(c.scope('ctth-atlas-v1'), `c-${second.id}/ctth-atlas-v1`);
  assert.equal(c.scope('ctth-sheets-v1'), `c-${second.id}/ctth-sheets-v1`);
  assert.equal(c.scope('is-npcs'), `c-${second.id}/is-npcs`);
  for (const shared of ['mb-data', 'ctth-sheets-tables-v1', 'ctth-sheets-presets-v1', 'ctth-sheets-theme', 'is-use-scans']) {
    assert.equal(c.scope(shared), shared, `${shared} is about the books or the reader, not the campaign`);
  }
  c.upsert('npc', { name: 'Someone else', data: {} });
  assert.equal(c.all('npc').length, 1);
  assert.ok(c.setActive('main'));
  c = load();
  assert.deepEqual(c.all('npc').map(n => n.name), ['Rafiq']);
});

test('renaming, switching to an unknown id, and a damaged index', () => {
  jar.clear();
  const c = load();
  const other = c.createCampaign('  Two   words  ');
  assert.equal(other.name, 'Two words');
  assert.ok(c.renameCampaign(other.id, 'Renamed'));
  assert.equal(c.campaigns().find(x => x.id === other.id).name, 'Renamed');
  assert.equal(c.setActive('nope'), false);
  jar.set('ctth-campaigns-v1', '{not json');
  assert.equal(load().ACTIVE, 'main');
  jar.set('ctth-campaigns-v1', JSON.stringify({ format: 'ctth-campaigns/1', active: 'ghost', list: [{ id: 'main', name: 'A' }] }));
  assert.equal(load().ACTIVE, 'main', 'an active id that is not in the list falls back to main');
});

test('deleting a campaign removes its store and every key under its prefix, and spares the rest', () => {
  jar.clear();
  let c = load();
  c.upsert('npc', { name: 'Keep', data: {} });
  jar.set('mb-log', '["main log"]');
  const doomed = c.createCampaign('Doomed');
  c.setActive(doomed.id);
  c = load();
  c.upsert('npc', { name: 'Gone', data: {} });
  jar.set(c.scope('mb-log'), '["doomed log"]');
  jar.set('mb-data', '{"shared":true}');
  assert.equal(c.deleteCampaign(doomed.id), false, 'the open campaign cannot be deleted');
  c.setActive('main');
  c = load();
  assert.equal(c.deleteCampaign('main'), false, 'the first campaign cannot be deleted');
  assert.ok(c.deleteCampaign(doomed.id));
  assert.deepEqual([...jar.keys()].filter(k => k.includes(doomed.id) && k !== 'ctth-campaigns-v1'), []);
  assert.equal(jar.get('mb-log'), '["main log"]');
  assert.equal(jar.get('mb-data'), '{"shared":true}');
  assert.deepEqual(c.all('npc').map(n => n.name), ['Keep']);
  assert.equal(c.campaigns().length, 1);
});

/* ---- links ---- */
test('a link is read from either end, with the label that fits that end', () => {
  reset();
  const job = C.upsert('mission', { name: 'Courier to Kua', data: {} });
  const boss = C.upsert('npc', { name: 'Ashraf', data: {} });
  const kua = C.upsert('system', { name: 'Kua', data: {} });
  assert.ok(C.link({ kind: 'mission', id: job.id }, { kind: 'npc', id: boss.id }, 'employer'));
  assert.ok(C.link({ kind: 'mission', id: job.id }, { kind: 'system', id: kua.id }, 'destination'));
  const fromJob = C.linksFor('mission', job.id).map(l => [l.label, l.entity.name, l.dir]);
  assert.deepEqual(fromJob.sort(), [['Destination', 'Kua', 'out'], ['Employer', 'Ashraf', 'out']]);
  assert.deepEqual(C.linksFor('npc', boss.id).map(l => [l.label, l.entity.name, l.dir]), [['Employs on', 'Courier to Kua', 'in']]);
  assert.deepEqual(C.linksFor('system', kua.id).map(l => [l.label, l.entity.name]), [['Destination of', 'Courier to Kua']]);
});

test('linking is idempotent, refuses missing entities, and unlinking and removal clean up', () => {
  reset();
  const a = C.upsert('npc', { name: 'A', data: {} });
  const b = C.upsert('npc', { name: 'B', data: {} });
  const A = { kind: 'npc', id: a.id }, B = { kind: 'npc', id: b.id };
  assert.ok(C.link(A, B, 'owes'));
  assert.ok(C.link(A, B, 'owes'));
  assert.equal(C.read().links.length, 1);
  assert.equal(C.link(A, { kind: 'npc', id: 'ghost' }, 'owes'), false);
  assert.ok(C.unlink(A, B, 'owes'));
  assert.equal(C.read().links.length, 0);
  C.link(A, B, 'knows');
  C.remove('npc', b.id);
  assert.equal(C.read().links.length, 0, 'removing an entity takes its links with it');
});

test('relations offered by hand only point at kinds that make sense', () => {
  const m = C.relationsFor('mission');
  assert.deepEqual(m.find(r => r.rel === 'employer').to, ['npc']);
  assert.deepEqual(m.find(r => r.rel === 'destination').to, ['system']);
  assert.ok(C.relationsFor('unheard-of').some(r => r.rel === 'related'));
  C.relationsFor('mission')[0].to.push('ship');
  assert.deepEqual(C.relationsFor('mission')[0].to, ['npc'], 'callers get copies');
});

test('patching a mission keeps its twist when only the job fields change', () => {
  reset();
  const job = C.upsert('mission', { name: 'Job', data: { employer: 'Ashraf', reading: 'The client is the target.' }, spread: { target: 'twist', cards: [], reading: 'drawn' } });
  C.patch('mission', job.id, { data: { employer: 'Someone else' } });
  const now = C.get('mission', job.id);
  assert.equal(now.data.employer, 'Someone else');
  assert.equal(now.data.reading, 'The client is the target.');
  assert.equal(now.spread.reading, 'drawn');
});
