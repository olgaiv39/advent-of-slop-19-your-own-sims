const assert = require('node:assert/strict');

module.exports = async function verifyRestart(browser, url) {
  for (const mode of ['running', 'paused', 'long gap']) {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    try {
      await page.addInitScript(() => {
        let now = 1000;
        let sequence = 0;
        const queued = new Map();
        Object.defineProperty(performance, 'now', {value: () => now});
        window.requestAnimationFrame = callback => {
          queued.set(++sequence, callback);
          return sequence;
        };
        window.cancelAnimationFrame = handle => queued.delete(handle);
        window.advanceFixtureFrame = (delta, frame) => {
          now += delta;
          if (!frame) return queued.size;
          const ready = [...queued.values()];
          queued.clear();
          ready.forEach(callback => callback(now));
          return ready.length;
        };
      });
      const advance = (delta, frame = true) => page.evaluate(([ms, render]) => window.advanceFixtureFrame(ms, render), [delta, frame]);
      const checkpoint = () => page.evaluate(() => {
        window.dispatchEvent(new Event('pagehide'));
        return JSON.parse(localStorage.getItem('meanwhile-warsaw-v1')).day;
      });
      await page.goto(url);
      await page.locator('#start').click();
      assert.equal(await advance(650), 1);
      assert.equal((await checkpoint()).time, 391);
      if (mode === 'paused') await page.locator('#pause').click();
      assert.equal(await advance(mode === 'long gap' ? 90000 : 11000, false), 1);
      await page.locator('#restart').click();
      const restarted = await checkpoint();
      assert.equal(restarted.time, 390, mode + ' restart inherited elapsed time');
      assert.deepEqual(restarted.events, []);
      assert(restarted.people.every(person => person.stats.chess === 0 && person.stats.spent === 0));
      assert.equal(await advance(10), 1);
      assert.equal((await checkpoint()).time, 390, mode + ' first frame inherited a fraction');
      assert.equal(await advance(323), 1);
      assert.equal((await checkpoint()).time, 390);
      assert.equal(await advance(1), 1);
      assert.equal((await checkpoint()).time, 391);
      assert.deepEqual(errors, []);
    } finally { await page.context().close(); }
  }
};
