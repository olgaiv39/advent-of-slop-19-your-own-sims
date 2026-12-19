const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const slug = 'advent-of-slop-19-your-own-sims';
const url = process.env.PLAY_URL || `http://127.0.0.1:4173/${slug}/`;
const capture = !process.env.PLAY_URL;
const storage = 'meanwhile-warsaw-v1';
const dimensions = bytes => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
const minute = label => Number(label.slice(0, 2)) * 60 + Number(label.slice(3));

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox'] });
  const errors = [];
  if (capture) await fs.mkdir('qa-output', { recursive: true });

  async function open(w, h, mobile = false) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, acceptDownloads: true });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
    await page.clock.install();
    const response = await page.goto(url);
    assert.ok(response.ok());
    await image(page);
    await frame(page);
    return page;
  }
  async function image(page, selector = '#scene-art') {
    await page.locator(selector).evaluate(async el => {
      await el.decode();
      if (!el.naturalWidth) throw new Error('Empty illustration');
    });
  }
  async function frame(page) {
    const info = await page.evaluate(() => ({
      width: innerWidth, actual: document.documentElement.scrollWidth,
      top: document.querySelector('.top').getBoundingClientRect().bottom
    }));
    assert.ok(info.actual <= info.width, `Horizontal overflow at ${info.width}px`);
    assert.ok(info.top <= 105);
  }
  async function state(page) {
    return await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storage);
  }
  async function freeze(page) {
    await page.clock.pauseAt(new Date(Date.now() + 2000));
  }
  async function exportImage(page) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download illustrated summary/ }).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), 'meanwhile-that-wednesday.png');
    assert.equal(await file.failure(), null);
    const bytes = await fs.readFile(await file.path());
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual(dimensions(bytes), [1600, 1200]);
    const opened = await page.evaluate(async data => {
      const png = new Image();
      png.src = 'data:image/png;base64,' + data;
      await png.decode();
      return [png.naturalWidth, png.naturalHeight];
    }, bytes.toString('base64'));
    assert.deepEqual(opened, [1600, 1200]);
    if (capture) await file.saveAs('qa-output/wednesday-summary.png');
  }

  try {
    const page = await open(1440, 900);
    assert.match(await page.title(), /Meanwhile, on a Wednesday/);
    const badge = page.locator('advent-badge');
    assert.equal(await badge.getAttribute('day'), '19');
    assert.equal(await badge.getAttribute('name'), 'Your own Sims');
    await badge.getByRole('button', { name: 'Share' }).click();
    assert.match(await badge.getByRole('link', {name:'LinkedIn'}).getAttribute('href'), /linkedin.com/);
    await page.keyboard.press('Escape');
    await freeze(page);
    if (capture) {
      await page.clock.runFor(100);
      await page.screenshot({path:'qa-output/desktop.jpg', type:'jpeg', quality:87});
      await page.setViewportSize({width:1200,height:630});
      await page.clock.runFor(140);
      await frame(page);
      await page.screenshot({path:'public/preview.png'});
      const data = await fs.readFile('public/preview.png');
      assert.deepEqual(dimensions(data),[1200,630]);
      await page.setViewportSize({width:1440,height:900});
      await page.clock.runFor(140);
    }

    for (const venue of ['cafe','office','street','books','gallery','home']) {
      await page.locator(`[data-place="${venue}"]`).click();
      await page.clock.runFor(100);
      await image(page);
      assert.match(await page.locator('#scene-art').getAttribute('src'), new RegExp(`/${venue}\\.webp`));
    }
    for (let i=1;i<=3;i++) {
      await page.locator(`[data-person="${i}"]`).click();
      await page.clock.runFor(100);
      await image(page);
      assert.match(await page.locator('#scene-art').getAttribute('src'), new RegExp(`/home-${i}\\.webp`));
    }
    await page.locator('[data-person="0"]').click();
    await page.getByRole('button',{name:/Start Wednesday/}).click();
    await page.clock.runFor(2400);
    const first = minute(await page.locator('#clock').textContent());
    assert.ok(first >= 396 && first <= 398, `1×: ${first}`);
    await page.getByRole('button',{name:'2× speed'}).click();
    await page.clock.runFor(2000);
    const second = minute(await page.locator('#clock').textContent());
    assert.ok(second - first >= 11 && second - first <= 13, `2×: ${first} → ${second}`);
    await page.getByRole('button',{name:'Pause simulation'}).click();
    const atPause = await page.locator('#clock').textContent();
    await page.clock.runFor(2000);
    assert.equal(await page.locator('#clock').textContent(),atPause);

    await page.locator('[data-person="1"]').click();
    assert.equal(await page.locator('#chosen-name').textContent(),'Leon');
    await page.locator('[data-place="cafe"]').click();
    await page.getByRole('button',{name:'Coffee counter'}).click();
    assert.match(await page.locator('#activity').textContent(),/Taking the tram|Having a coffee/);
    assert.equal((await state(page)).day.people[1].task.id,'coffee');
    await page.getByRole('button',{name:'Resume simulation'}).click();
    await page.clock.fastForward(11000);
    await page.getByRole('button',{name:'Pause simulation'}).click();
    let partial = await state(page);
    assert.ok(partial.day.people[1].stats.coffees >= 1);
    assert.ok(partial.day.people.every(p => p.stats.spent > 0 && p.money >= 0));
    await page.reload();
    await image(page);
    assert.match(await page.locator('#start').textContent(),/Resume Wednesday/);
    assert.equal(minute(await page.locator('#clock').textContent()),partial.day.time);
    await page.getByRole('button',{name:'Just watch'}).click();
    assert.equal(await page.locator('#quick').isHidden(), true);
    await page.getByRole('button',{name:'Take control'}).click();
    assert.equal(await page.locator('#quick').isVisible(), true);
    await page.evaluate(() => {
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const hiddenTime = await page.locator('#clock').textContent();
    await page.clock.fastForward(11000);
    assert.equal(await page.locator('#clock').textContent(),hiddenTime);
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await page.getByRole('button',{name:'5× speed'}).click();
    await page.clock.fastForward(75000);
    await page.getByRole('heading',{name:/Meanwhile, that Wednesday/}).waitFor();
    assert.equal(await page.locator('#clock').textContent(),'24:00');
    const end = (await state(page)).day;
    assert.equal(end.time,1440);
    assert.ok(end.events.length > 10 && end.events.some(e=>e.cast.length === 2));
    assert.ok(end.people.every(p=>p.stats.work > 0));
    assert.ok(Object.entries(end.ties).some(([key,value])=>value>end.initialTies[key]));
    assert.equal(await page.locator('#recap article').count(),4);
    assert.match(await page.locator('#encounters').textContent(),/Connections/);
    for(const e of end.people) {
      const card = page.locator('#recap article').nth(e.id);
      assert.ok((await card.textContent()).includes(`${e.stats.spent} zł`));
      assert.ok((await card.textContent()).includes(`${e.stats.work}m`));
    }
    await image(page,'.ending-top img');
    if(capture) await page.screenshot({path:'qa-output/ending.jpg', type:'jpeg',quality:88,fullPage:true});
    await exportImage(page);
    await page.getByRole('button',{name:'Replay with the same seed'}).click();
    const replay = await state(page);
    assert.equal(replay.day.seed,end.seed);
    assert.equal(replay.day.time,390);
    assert.equal(replay.day.events.length,0);
    await page.getByRole('button',{name:'5× speed'}).click();
    await page.clock.fastForward(73000);
    await page.getByRole('button',{name:/Play another Wednesday/}).click();
    assert.notEqual((await state(page)).day.seed, end.seed);
    console.log('Desktop: six venues, four homes, 1×/2×/5×, pause/visibility, instruction/travel, save/resume, spectator, relationships, midnight, restart/reseed, decoded 1600 × 1200 summary.');
    await page.close();

    const mobile = await open(390,844,true);
    await freeze(mobile);
    if(capture) await mobile.screenshot({path:'qa-output/mobile.jpg',type:'jpeg',quality:89});
    await mobile.getByRole('button',{name:/Start Wednesday/}).tap();
    await mobile.locator('[data-person="2"]').tap();
    await mobile.locator('[data-place="cafe"]').tap();
    await mobile.getByRole('button',{name:'Coffee counter'}).tap();
    await mobile.getByRole('button',{name:/City overview/}).tap();
    assert.equal(await mobile.locator('#city li button').count(),4);
    await mobile.getByRole('button',{name:'Close city overview'}).tap();
    await mobile.clock.fastForward(17000);
    await image(mobile);
    await frame(mobile);
    assert.equal(await mobile.locator('#chosen-name').textContent(),'Zofia');
    if(capture) await mobile.screenshot({path:'qa-output/mobile-play.jpg',type:'jpeg',quality:88,fullPage:true});
    await mobile.getByRole('button',{name:'5× speed'}).tap();
    await mobile.clock.fastForward(75000);
    await mobile.getByRole('heading',{name:/Meanwhile, that Wednesday/}).waitFor();
    await frame(mobile);
    if (!capture) {
      const og = await mobile.locator('meta[property="og:image"]').getAttribute('content');
      assert.equal(og,url+'preview.png');
      const response = await mobile.request.get(og);
      assert.ok(response.ok());
      assert.deepEqual(dimensions(await response.body()),[1200,630]);
    }
    await mobile.close();
    assert.deepEqual(errors,[]);
    console.log('Mobile: touch control, city overview, no horizontal overflow, full-day summary; no failed asset requests or console errors.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
