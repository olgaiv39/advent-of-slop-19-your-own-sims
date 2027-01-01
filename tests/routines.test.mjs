import test from 'node:test';
import assert from 'node:assert/strict';
import { command, createDay, tick } from '../src/world.ts';
import { clearSegment, positionOf, route } from '../src/home.ts';

function afternoon(time) {
  const day = createDay(29);
  day.time = time;
  for (const resident of day.people) {
    resident.home.inBed = false;
    resident.home.stay = true;
    resident.plans = [];
  }
  return day;
}

test('simultaneous chess completes once for the two active players, not a reader', () => {
  const day = afternoon(820);
  const [marta, , zofia, adam] = day.people;
  for (const resident of [marta, zofia, adam]) resident.venue = 'books';
  assert.ok(command(day, marta, 'read'));
  assert.ok(command(day, zofia, 'chess'));
  assert.ok(command(day, adam, 'chess'));
  while (day.time < 830) tick(day);
  assert.ok(command(day, marta, 'read'));
  while (day.time < 863) tick(day);
  assert.equal(marta.task.id, 'read');
  assert.equal(marta.stats.chess, 0);
  assert.equal(zofia.stats.chess, 1);
  assert.equal(adam.stats.chess, 1);
  assert.equal(zofia.done.chess, 863);
  assert.equal(adam.done.chess, 863);
  const games = day.events.filter(event => event.title === 'An unexpected chess opponent');
  assert.deepEqual(games.map(event => event.cast), [[2, 3]]);
});

test('completing the eating phase provides relief even if standing up is interrupted', () => {
  const day = afternoon(500);
  const zofia = day.people[2];
  zofia.needs.hunger = 66;
  assert.ok(command(day, zofia, 'breakfast'));
  while (zofia.task.indoor.current.pose !== 'rise' && day.time < 550) tick(day);
  assert.equal(zofia.task.indoor.current.pose, 'rise');
  assert.equal(zofia.home.dishes, 1);
  assert.ok(zofia.needs.hunger < 30);
  const hunger = zofia.needs.hunger;
  assert.ok(command(day, zofia, 'coffee'));
  tick(day);
  assert.equal(zofia.home.dishes, 1);
  assert.equal(zofia.done.breakfast, undefined);
  assert.ok(zofia.needs.hunger > hunger && zofia.needs.hunger < 30);
});

test('offset or interrupted public chess does not credit the other resident early', () => {
  const day = afternoon(820);
  const [, , zofia, adam] = day.people;
  zofia.venue = adam.venue = 'books';
  assert.ok(command(day, zofia, 'chess'));
  while (day.time < 824) tick(day);
  assert.ok(command(day, adam, 'chess'));
  while (day.time < 863) tick(day);
  assert.equal(zofia.stats.chess, 1);
  assert.equal(adam.stats.chess, 0);
  assert.equal(adam.task.id, 'chess');
  assert.ok(command(day, adam, 'rest'));
  while (day.time < 880) tick(day);
  assert.equal(adam.stats.chess, 0);
});

test('restored off-grid points connect safely around the bed and bathroom cabinet', () => {
  for (const point of [[2.347, 2.547], [4.547, 3.147]]) {
    for (const target of ['entry', 'sofa']) {
      const plan = route(point, target);
      assert.ok(plan);
      assert.deepEqual(plan.points[0], point);
      assert.deepEqual(plan.points.at(-1), positionOf(target));
      assert.ok(plan.points.slice(1).every((next, index) => clearSegment(plan.points[index], next)));
    }
  }
  assert.equal(route([2.347, 2.547], 'unknown-furniture'), null);
});

test('public chess accepts all residents inside the opening window and has no side effects outside it', () => {
  for (const [minute, open] of [[779, false], [780, true], [1339, true], [1340, false]]) {
    for (let id = 0; id < 4; id++) {
      const day = afternoon(minute);
      const resident = day.people[id];
      resident.venue = 'books';
      const previous = structuredClone(day);
      assert.equal(command(day, resident, 'chess'), open, 'resident ' + id + ', minute ' + minute);
      if (open) assert.equal(resident.task.id, 'chess');
      else assert.deepEqual(day, previous);
    }
  }
});

test('same-minute public chess adds one credit even when a participant played earlier', () => {
  const day = afternoon(820);
  const [reader, other, first, second] = day.people;
  reader.venue = first.venue = second.venue = 'books';
  first.needs.social = second.needs.social = 50;
  second.stats.chess = 1;
  second.done.chess = 800;
  assert.ok(command(day, reader, 'read'));
  assert.ok(command(day, first, 'chess'));
  assert.ok(command(day, second, 'chess'));
  while (day.time < 868) tick(day);
  assert.deepEqual(day.people.map(resident => resident.stats.chess), [0, 0, 1, 2]);
  assert.deepEqual([reader.done.chess, other.done.chess, first.done.chess, second.done.chess],
    [undefined, undefined, 863, 863]);
  assert.deepEqual(day.events.filter(event => event.title === 'An unexpected chess opponent').map(event => event.cast), [[2, 3]]);
});

test('breakfast and dinner apply nutrition once across interruption and natural cleanup', () => {
  for (const [meal, start, relief] of [['breakfast', 500, 61], ['dinner', 1060, 78]]) {
    for (const interruption of ['cook', 'eat', 'rise', null]) {
      const day = afternoon(start);
      const [,,resident, neighbor] = day.people;
      resident.needs.hunger = 85;
      assert.ok(command(day, resident, meal));
      assert.ok(command(day, neighbor, meal));
      let reductions = [];
      let replaced = false;
      while (day.time < start + 80 && (resident.task?.id === meal || neighbor.task?.id === meal)) {
        const step = resident.task?.id === meal ? resident.task.indoor.current : null;
        if (!replaced && interruption && step?.pose === interruption && step.arrive <= day.time) {
          assert.ok(command(day, resident, 'coffee'));
          replaced = true;
        }
        const hunger = resident.needs.hunger;
        tick(day);
        if (resident.needs.hunger < hunger) reductions.push(hunger - resident.needs.hunger);
      }
      const eaten = interruption === 'rise' || interruption === null;
      assert.equal(replaced, interruption !== null);
      assert.equal(resident.home.dishes, eaten ? 1 : 0);
      assert.equal(reductions.length, eaten ? 1 : 0);
      if (eaten) assert.ok(Math.abs(reductions[0] - relief) < .2);
      assert.equal(Boolean(resident.done[meal]), interruption === null);
      assert.equal(neighbor.home.dishes, 1);
      assert.ok(neighbor.done[meal]);
      const settled = resident.needs.hunger;
      for (let i = 0; i < 3; i++) tick(day);
      assert.ok(resident.needs.hunger >= settled);
      assert.equal(resident.home.dishes, eaten ? 1 : 0);
    }
  }
});
