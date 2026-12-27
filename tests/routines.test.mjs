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
