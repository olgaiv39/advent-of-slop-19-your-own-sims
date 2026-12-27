import test from 'node:test';
import assert from 'node:assert/strict';
import { actions, command, createDay, friendships, highlight, location, midnight, people, start, tick } from '../src/world.ts';
import { restore } from '../src/save.ts';

function play(seed) {
  const day = createDay(seed);
  const routes = day.people.map(() => new Set());
  const activities = day.people.map(() => new Set());
  while (day.time < midnight) {
    tick(day);
    for (const person of day.people) {
      routes[person.id].add(location(person));
      activities[person.id].add(person.task?.id);
    }
  }
  return { day, routes, activities };
}

test('all four autonomous neighbours work, travel, and experience distinct routines', () => {
  const { day, routes, activities } = play(16122026);
  assert.equal(day.time, midnight);
  assert.ok(routes.every(route => route.size >= 4 && route.has('street')));
  assert.ok(activities.every(tasks => tasks.size >= 6 && tasks.has('work')));
  assert.ok(day.people.every(p => p.stats.work > 100 && p.work >= people[p.id].target && highlight(day, p.id)));
  assert.ok(day.people[1].stats.chess > 0);
});

test('recorded relationships, memories and spending follow completed actions', () => {
  const { day } = play(16122026);
  assert.ok(friendships(day).length >= 2);
  assert.ok(day.events.some(e => e.cast.length === 2));
  for (const p of day.people) {
    assert.equal(p.money + p.stats.spent, people[p.id].balance);
    assert.ok(p.money >= 0);
    assert.ok(p.stats.company <= midnight - start);
    assert.ok(p.memory.length <= 4);
    assert.ok(Object.values(p.needs).every(n => n >= 0 && n <= 100));
  }
});

test('an instruction overrides one task; travel and the purchase complete for that character', () => {
  const day = createDay(19);
  const [marta, leon] = day.people;
  tick(day);
  assert.ok(command(day, marta, 'coffee'));
  assert.equal(location(marta), 'home', 'She still has to put on a coat and reach the entrance');
  assert.equal(marta.money, people[0].balance);
  let rodeTram = false;
  while (marta.stats.coffees === 0 && day.time < 540) {
    tick(day);
    rodeTram ||= location(marta) === 'street';
  }
  assert.ok(rodeTram && day.time < 540);
  assert.equal(marta.venue, 'cafe');
  assert.ok(marta.stats.spent >= actions.coffee.fee);
  assert.ok(leon.done.wake);
  marta.money = 0;
  assert.equal(command(day, marta, 'coffee'), false);
});

test('same seed reproduces the day; different seeds vary events', () => {
  const first = play(19).day;
  assert.deepEqual(first, play(19).day);
  assert.notDeepEqual(first.events, play(2026).day.events);
});

test('a saved day resumes with the same future and rejects invalid saves', () => {
  const day = createDay(84);
  for (let i = 0; i < 380; i++) tick(day);
  const copy = restore(JSON.parse(JSON.stringify(day)));
  assert.ok(copy);
  for (let i = 0; i < 500; i++) { tick(day); tick(copy); }
  assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(day)));
  assert.equal(restore({ version: 1, time: 9999 }), null);
});
