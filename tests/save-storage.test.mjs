import test from 'node:test';
import assert from 'node:assert/strict';
import { createDay } from '../src/world.ts';
import { createSaveStorage, saveKey } from '../src/save-storage.ts';

const checkpoint = (seed, time = 390) => ({ day: { ...createDay(seed), time }, choice: 0, speed: 1 });
function memory(raw = null) {
  return {
    raw, denyGetter: false, denyRead: false, denyWrite: false,
    session() {
      const adapter = createSaveStorage(() => {
        if (this.denyGetter) throw new Error('Storage disabled');
        return this;
      });
      return { adapter, opened: adapter.load() };
    },
    getItem(key) {
      assert.equal(key, saveKey);
      if (this.denyRead) throw new Error('Read failed');
      return this.raw;
    },
    setItem(key, value) {
      assert.equal(key, saveKey);
      if (this.denyWrite) throw new Error('Write failed');
      this.raw = value;
    },
  };
}

for (const failure of ['denyGetter', 'denyRead']) {
  test(`${failure} followed by recovery does not erase existing progress`, () => {
    const contents = JSON.stringify(checkpoint(77, 530));
    const store = memory(contents);
    store[failure] = true;
    const {adapter, opened} = store.session();
    assert.equal(opened.kind, 'unavailable');
    assert.equal(adapter.write(checkpoint(3)), 'unavailable');
    store[failure] = false;
    assert.equal(adapter.write(checkpoint(3)), 'conflict');
    assert.equal(store.raw, contents);
    assert.equal(store.session().opened.checkpoint.day.time, 530);
  });
}

test('failed write retains prior bytes and a later retry can complete', () => {
  const contents = JSON.stringify(checkpoint(77));
  const store = memory(contents);
  const {adapter} = store.session();
  store.denyWrite = true;
  assert.equal(adapter.write(checkpoint(77, 510)), 'unavailable');
  assert.equal(store.raw, contents);
  store.denyWrite = false;
  assert.equal(adapter.write(checkpoint(77, 510)), 'saved');
  assert.equal(JSON.parse(store.raw).day.time, 510);
});

test('two loaded sessions detect newer external progress and cancelled replacement is inert', () => {
  const store = memory(JSON.stringify(checkpoint(77, 530)));
  const a = store.session().adapter;
  const b = store.session().adapter;
  assert.equal(a.write(checkpoint(77, 542)), 'saved');
  assert.equal(b.check(), 'conflict');
  assert.equal(b.write(checkpoint(77, 533)), 'conflict');
  assert.equal(b.write(checkpoint(12), () => false), 'cancelled');
  assert.equal(JSON.parse(store.raw).day.time, 542);
  assert.equal(b.write(checkpoint(12), () => true), 'saved');
  assert.equal(JSON.parse(store.raw).day.seed, 12);
  assert.equal(a.write(checkpoint(77, 543)), 'conflict');
});

test('a save changed while the confirmation is open is preserved', () => {
  const store = memory(JSON.stringify(checkpoint(77, 530)));
  const { adapter } = store.session();
  const external = JSON.stringify(checkpoint(77, 546));
  assert.equal(adapter.write(checkpoint(12), () => { store.raw = external; return true; }), 'conflict');
  assert.equal(store.raw, external);
});

test('unsupported and corrupted saves are protected before explicit replacement', () => {
  for (const [contents, kind] of [['{"day":{"version":9}}', 'unsupported'], ['{"day":', 'corrupt']]) {
    const store = memory(contents);
    const {adapter, opened} = store.session();
    assert.equal(opened.kind, kind);
    assert.equal(adapter.write(checkpoint(3)), 'protected');
    assert.equal(store.raw, contents);
    assert.equal(adapter.write(checkpoint(3), () => false), 'cancelled');
    assert.equal(store.raw, contents);
  }
});

test('unreadable start may write when storage recovers and is confirmed empty', () => {
  const store = memory();
  store.denyRead = true;
  const {adapter} = store.session();
  store.denyRead = false;
  assert.equal(adapter.write(checkpoint(3)), 'saved');
  assert.equal(JSON.parse(store.raw).day.seed, 3);
});
