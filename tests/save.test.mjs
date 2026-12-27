import test from 'node:test';
import assert from 'node:assert/strict';
import { actions, command, createDay, midnight, tick } from '../src/world.ts';
import { decodeSave, restore } from '../src/save.ts';
import { walkable } from '../src/home.ts';
import { readFileSync } from 'node:fs';

const json = value => JSON.parse(JSON.stringify(value));

test('corrupt current routine and invalid queue are recovered without losing other residents', () => {
  const day = createDay(84);
  for (let i = 0; i < 30; i++) tick(day);
  const zofia = day.people[2];
  zofia.task = null;
  assert.ok(command(day, zofia, 'remote'));
  const damaged = json(day);
  delete damaged.people[2].task.indoor.current;
  damaged.people[2].home.queue = ['bogus', 'stretch'];
  const restored = restore(damaged);
  assert.ok(restored);
  assert.equal(restored.people[2].task, null);
  assert.deepEqual(restored.people[2].home.queue, ['stretch']);
  for (const id of [0, 1, 3]) assert.deepEqual(json(restored.people[id]), json(day.people[id]));
  assert.doesNotThrow(() => tick(restored));
});

test('pinned v1 midday checkpoint round trips and continues deterministically', () => {
  const raw = readFileSync(new URL('./fixtures/v1-midday.json', import.meta.url), 'utf8');
  const opened = decodeSave(raw);
  assert.equal(opened.kind, 'valid');
  assert.deepEqual(json(opened.checkpoint), JSON.parse(raw));
  const a = opened.checkpoint.day;
  const b = decodeSave(JSON.stringify(opened.checkpoint)).checkpoint.day;
  while (a.time < midnight) { tick(a); tick(b); }
  assert.deepEqual(json(a), json(b));
});

test('pinned v1 meal cleanup migrates relief exactly once across reload and interruption', () => {
  const raw = readFileSync(new URL('./fixtures/v1-meal-cleanup.json', import.meta.url), 'utf8');
  const previous = JSON.parse(raw).day.people[2];
  const migrated = decodeSave(raw);
  assert.equal(migrated.kind, 'repaired');
  assert.equal(migrated.replacementRequired, false);
  const reopened = decodeSave(JSON.stringify(migrated.checkpoint));
  assert.equal(reopened.kind, 'valid');
  const zofia = reopened.checkpoint.day.people[2];
  assert.equal(zofia.needs.hunger, Math.max(0, previous.needs.hunger - 61));
  assert.equal(zofia.home.dishes, 1);
  assert.ok(command(reopened.checkpoint.day, zofia, 'coffee'));
  tick(reopened.checkpoint.day);
  assert.equal(zofia.done.breakfast, undefined);
  assert.equal(zofia.home.dishes, 1);
  assert.ok(zofia.needs.hunger > 5 && zofia.needs.hunger < 30);
});

test('root and envelope distinguish missing, malformed, incompatible and recoverable records', () => {
  assert.equal(decodeSave(null).kind, 'missing');
  assert.equal(decodeSave('{"day":').kind, 'corrupt');
  assert.equal(decodeSave('{"day": {"version": 2}}').kind, 'unsupported');
  const day = createDay(19);
  day.people[2].id = 3;
  assert.equal(decodeSave(JSON.stringify({ day })).kind, 'corrupt');
  day.people[2].id = 2;
  const saved = decodeSave(JSON.stringify({day, choice: 9, speed: 8}));
  assert.equal(saved.kind, 'repaired');
  assert.equal(saved.replacementRequired, true);
  assert.equal(saved.checkpoint.choice, 0);
  assert.equal(saved.checkpoint.speed, 1);
});

test('unknown participants, malformed history, numeric bounds and unsafe props are repaired individually', () => {
  const day = createDay(19);
  day.time = 820;
  const zofia = day.people[2];
  zofia.venue = 'books';
  assert.ok(command(day, zofia, 'call', 3));
  zofia.task.partner = 9;
  zofia.plans = [{ time: 825, expires: 850, at: 'books', with: 9 }];
  day.events = [{ time: 820, title: 'Synthetic', detail: 'Synthetic', venue: 'home', weight: 3 }];
  delete zofia.needs.energy;
  zofia.needs.social = -1;
  zofia.goal = 'false';
  zofia.stats.chess = -2;
  zofia.home.art = 1e9;
  zofia.home.dishes = 1e9;
  day.rng = 0;
  const restored = restore(json(day));
  const repaired = restored.people[2];
  assert.equal(repaired.task, null);
  assert.deepEqual(repaired.plans, []);
  assert.deepEqual(restored.events, []);
  assert.equal(repaired.needs.energy, createDay(19).people[2].needs.energy);
  assert.equal(repaired.needs.social, createDay(19).people[2].needs.social);
  assert.equal(repaired.goal, false);
  assert.equal(repaired.stats.chess, 0);
  assert.equal(repaired.home.art, 0);
  assert.equal(repaired.home.dishes, 0);
  assert.equal(restored.rng, 19);
  assert.doesNotThrow(() => tick(restored));
});

test('unsafe routes, unknown steps, invalid phase progress and mixed task variants are removed', () => {
  const original = createDay(19);
  original.time = 500;
  assert.ok(command(original, original.people[2], 'remote'));
  const mutations = [
    p => { p.task.indoor.current.route.points = []; },
    p => { p.task.indoor.current.route = { points: [p.home.position, p.home.position], length: 0 }; },
    p => { p.task.indoor.steps[1].destination = 'imaginary'; },
    p => { p.task.indoor.current.end = 1000000; },
    p => { p.task.indoor.current.end = -1; },
    p => { p.task.indoor.current.pose = 'invisible'; },
    p => { p.task.indoor.current.finish = 'dirty'; },
    p => { p.task.indoor.index = p.task.indoor.steps.length; },
    p => { p.task.from = 'home'; },
    p => { p.task.indoor.mealServed = true; },
  ];
  for (const mutate of mutations) {
    const day = json(original);
    mutate(day.people[2]);
    const opened = decodeSave(JSON.stringify({day}));
    assert.equal(opened.kind, 'repaired');
    assert.equal(opened.checkpoint.day.people[2].task, null);
    assert.ok(walkable(opened.checkpoint.day.people[2].home.position));
    assert.doesNotThrow(() => tick(opened.checkpoint.day));
  }
});

test('a valid active position is retained and an invalid stored position is reconstructed from that route', () => {
  const day = createDay(83);
  day.time = 620;
  const p = day.people[2];
  p.home.inBed = false;
  assert.ok(command(day, p, 'remote'));
  tick(day);
  const before = json(p.home.position);
  assert.deepEqual(restore(json(day)).people[2].home.position, before);
  p.home.position = [-10, 1];
  const repaired = restore(json(day)).people[2];
  assert.ok(repaired.task?.indoor);
  assert.deepEqual(json(repaired.home.position), before);
  assert.ok(walkable(repaired.home.position));
  p.task = null;
  p.home.position = [1.35, 1.38];
  assert.ok(walkable(restore(json(day)).people[2].home.position));
});

test('authored home actions round trip at each active phase for all eligible residents', () => {
  const houseActions = Object.entries(actions).filter(([, a]) => a.place === 'home').map(([id]) => id);
  houseActions.push('work', 'meeting', 'call', 'invite');
  const seen = new Set();
  for (const id of houseActions) {
    for (const person of [0, 1, 2, 3]) {
      const day = createDay(19);
      day.time = id === 'sleep' ? 1140 : id === 'outfit' ? 530 : 550;
      for (const resident of day.people) {
        resident.home.stay = true;
        resident.plans = [];
      }
      const p = day.people[person];
      p.home.bedMade = false;
      p.home.dishes = 1;
      if (!command(day, p, id)) continue;
      seen.add(id);
      const phases = new Set();
      while (p.task?.id === id && day.time < midnight) {
        const index = p.task.indoor?.index;
        if (!phases.has(index)) {
          phases.add(index);
          const checkpoint = json({ day });
          const opened = decodeSave(JSON.stringify(checkpoint));
          assert.equal(opened.kind, 'valid', `${id} / ${person} / phase ${index}`);
          assert.deepEqual(json(opened.checkpoint.day.people[person]), checkpoint.day.people[person]);
        }
        tick(day);
      }
    }
  }
  assert.deepEqual([...seen].sort(), houseActions.sort());
});

test('departure, transit, public task and pre-apartment timed home task all continue across checkpoints', () => {
  const day = createDay(19);
  const marta = day.people[0];
  assert.ok(command(day, marta, 'coffee'));
  const check = () => {
    const saved = json(day);
    const opened = decodeSave(JSON.stringify({day:saved}));
    assert.equal(opened.kind, 'valid');
    assert.deepEqual(json(opened.checkpoint.day.people[0]), saved.people[0]);
  };
  assert.ok(marta.task.indoor && marta.task.at === 'cafe');
  check();
  while (marta.task.from === undefined && day.time < 450) tick(day);
  assert.equal(marta.task.from, 'home');
  check();
  while (marta.task.from !== undefined && day.time < 500) tick(day);
  assert.equal(marta.venue, 'cafe');
  assert.equal(marta.task.id, 'coffee');
  assert.equal(marta.task.indoor, undefined);
  check();

  const legacy = createDay(20);
  legacy.time = 500;
  const zofia = legacy.people[2];
  delete zofia.home;
  zofia.task = { id:'remote', at:'home', start:500, end:565 };
  const migrated = decodeSave(JSON.stringify({day:legacy}));
  assert.equal(migrated.kind,'repaired');
  assert.equal(migrated.replacementRequired,false);
  const reloaded = decodeSave(JSON.stringify(migrated.checkpoint));
  assert.equal(reloaded.kind,'valid');
  assert.equal(reloaded.checkpoint.day.people[2].task.id,'remote');
});
