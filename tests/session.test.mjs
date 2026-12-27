import test from 'node:test';
import assert from 'node:assert/strict';
import { createDay, midnight, tick } from '../src/world.ts';
import { createSessionClock } from '../src/session-clock.ts';
import { createReportExport, downloadReport } from '../src/report.ts';

function playAt(hz, seconds) {
  const day = createDay(29);
  const clock = createSessionClock(0);
  const intervals = [13, 31, 9, 47, 18];
  let now = 0, frame = 0;
  while (now < seconds * 1000) {
    now = Math.min(seconds * 1000, hz ? ++frame * 1000 / hz : now + intervals[frame++ % intervals.length]);
    const elapsed = clock.advance(now, 1, true);
    for (let i = 0; i < elapsed; i++) tick(day);
  }
  return day;
}

test('30, 60 and 120 FPS and irregular scheduling agree at exact minute boundaries', () => {
  for (const seconds of [10, 61]) {
    const regular = playAt(60, seconds);
    assert.equal(regular.time, 390 + seconds * 3);
    for (const hz of [30, 120, 0]) assert.deepEqual(playAt(hz, seconds), regular);
  }
});

test('restart discards elapsed time and fraction while pause and resume retain only active time', () => {
  const clock = createSessionClock(0);
  assert.equal(clock.advance(400, 1, true), 1);
  assert.ok(clock.fraction > 0);
  clock.reset(10400);
  assert.equal(clock.advance(10400, 1, true), 0);
  assert.equal(clock.fraction, 0);
  assert.equal(clock.advance(10700, 1, true), 0);
  clock.rebase(90000);
  assert.equal(clock.advance(90500, 1, false), 0);
  assert.equal(clock.advance(90600, 1, true), 1);
  assert.equal(clock.advance(90550, 1, true), 0);
  assert.equal(clock.advance(90950, 1, true), 1);
});

test('long elapsed time supplies sequential minutes and the Day stops at midnight', () => {
  const day = createDay(29);
  const clock = createSessionClock(0);
  const elapsed = clock.advance(80000, 5, true);
  assert.equal(elapsed, 1200);
  for (let i = 0; i < elapsed; i++) tick(day);
  assert.equal(day.time, midnight);
});

function finished(seed, work) {
  const day = createDay(seed);
  day.time = midnight;
  day.people[2].stats.work = work;
  day.events = [{ time: 1430, weight: 5, cast: [2], venue: 'home', title: `Seed ${seed}`, detail: 'Synthetic' }];
  return day;
}

test('an in-progress report keeps a detached immutable snapshot after replay', async () => {
  const requests = [];
  const statuses = [];
  const exportReport = createReportExport(report => new Promise(resolve => requests.push({report, resolve})));
  const old = finished(84, 150);
  const pending = exportReport.run(old, state => statuses.push(state));
  old.people[2].stats.work = 0;
  old.events[0].title = 'Later mutation';
  exportReport.reset();
  const next = exportReport.run(finished(12, 72), state => statuses.push(state));
  assert.equal(requests[0].report.residents[2].stats.work, 150);
  assert.equal(requests[0].report.residents[2].highlight.title, 'Seed 84');
  assert.ok(Object.isFrozen(requests[0].report.residents[2].stats));
  assert.equal(requests[1].report.residents[2].stats.work, 72);
  requests[0].resolve();
  await pending;
  assert.deepEqual(statuses, ['working','working']);
  requests[1].resolve();
  await next;
  assert.deepEqual(statuses, ['working','working','finished']);
});

test('late export failures cannot replace newer success and current failures are reported', async () => {
  const requests = [];
  const statuses = [];
  const exportReport = createReportExport(() => new Promise((resolve, reject) => requests.push({resolve, reject})));
  const status = state => statuses.push(state);
  const old = exportReport.run(finished(84, 150), status);
  const next = exportReport.run(finished(12, 72), status);
  requests[1].resolve();
  await next;
  requests[0].reject(new Error('older decode'));
  await old;
  assert.deepEqual(statuses, ['working','working','finished']);
  const failing = exportReport.run(finished(19, 50), status);
  requests[2].reject(new Error('current encoding'));
  await failing;
  assert.deepEqual(statuses.slice(-2), ['working','failed']);
});

test('image decode rejection and null PNG encoding drive report failure', async () => {
  const before = { Image: globalThis.Image, document: globalThis.document };
  let decodeFails = true;
  let casts = 0;
  const drawing = new Proxy({}, {get: () => () => ({width: 10})});
  globalThis.Image = class {
    width = 100;
    height = 100;
    async decode() { if (decodeFails) throw new Error('test decode failed'); }
  };
  globalThis.document = {
    createElement: tag => {
      assert.equal(tag, 'canvas');
      return { getContext: () => drawing, toBlob: callback => callback(null) };
    },
  };
  try {
    const statuses = [];
    const exportReport = createReportExport(report => downloadReport(report, 'synthetic', () => { casts++; }));
    await exportReport.run(finished(84, 150), state => statuses.push(state));
    assert.deepEqual(statuses, ['working','failed']);
    assert.equal(casts, 0);
    decodeFails = false;
    await exportReport.run(finished(84, 150), state => statuses.push(state));
    assert.deepEqual(statuses.slice(-2), ['working','failed']);
    assert.equal(casts, 4);
  } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
