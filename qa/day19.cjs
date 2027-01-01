const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const slug = 'advent-of-slop-19-your-own-sims';
const url = process.env.PLAY_URL || `http://127.0.0.1:4173/${slug}/`;
const capture = !process.env.PLAY_URL;
const storage = 'meanwhile-warsaw-v1';
const names = ['marta','leon','zofia','adam'];
const dim = bytes => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox'] });
  const errors = [];
  if(capture) await fs.mkdir('qa-output',{recursive:true});

  async function open(w,h,mobile=false) {
    const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.clock.install();
    const response=await page.goto(url);
    assert.ok(response.ok());
    await page.locator('#canvas').waitFor();
    await page.clock.pauseAt(new Date(Date.now()+2200));
    await page.clock.runFor(100);
    return page;
  }
  async function viewport(page) {
    const data=await page.evaluate(()=>[innerWidth, document.documentElement.scrollWidth, document.querySelector('#canvas').clientWidth]);
    assert.ok(data[0]>=data[1],`Horizontal overflow ${data.join(' ')}`);
    assert.ok(data[2]>250,`Stage too small ${data.join(' ')}`);
  }
  async function viewFile(page,path,fullPage=false) {
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.clock.runFor(64);
    if(capture) await page.screenshot({path,type:'jpeg',quality:90,fullPage});
  }
  async function snapshot(page) {
    return await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage);
  }
  async function choose(page,i,touch=false) {
    const button=page.locator(`[data-person="${i}"]`);
    if(touch) await button.tap(); else await button.click();
    await page.clock.runFor(100);
    assert.match(await page.locator('#room-name').textContent(),new RegExp(names[i],'i'));
  }
  async function settledPaint(page) {
    const painted=await page.locator('#canvas').evaluate(canvas=>{
      const c=canvas.getContext('2d');
      return c.getImageData(Math.round(canvas.width*.5),Math.round(canvas.height*.5),1,1).data[3];
    });
    assert.equal(painted,255);
  }
  async function download(page) {
    const waiting=page.waitForEvent('download');
    await page.getByRole('button',{name:/Download illustrated summary/}).click();
    const file=await waiting;
    assert.equal(file.suggestedFilename(),'meanwhile-that-wednesday.png');
    assert.equal(await file.failure(),null);
    const bytes=await fs.readFile(await file.path());
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.deepEqual(dim(bytes),[1600,1200]);
    if(capture) await file.saveAs('qa-output/wednesday-summary.png');
  }

  try {
    const page=await open(1440,900);
    const badge=page.locator('advent-badge');
    assert.equal(await badge.getAttribute('day'),'19');
    assert.equal(await badge.getAttribute('name'),'Your own Sims');
    await badge.getByRole('button',{name:'Share'}).click();
    assert.match(await badge.getByRole('link',{name:'LinkedIn'}).getAttribute('href'),/linkedin.com/);
    await page.keyboard.press('Escape');
    await viewport(page);
    for(const venue of ['cafe','office','street','books','gallery','home']){
      await page.locator(`[data-place="${venue}"]`).click();
      await page.clock.runFor(100);
      await page.locator('#scene-art').evaluate(async image=>{await image.decode();if(!image.naturalWidth)throw Error('Missing scenery');});
    }
    for(let i=0;i<4;i++){
      await choose(page,i);
      await settledPaint(page);
      assert.equal(await page.locator('#thought').textContent(),'Asleep');
      await viewFile(page,`qa-output/${names[i]}.jpg`);
    }
    await choose(page,1);
    if(capture){
      await page.setViewportSize({width:1200,height:630});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.clock.runFor(150);
      await viewport(page);
      assert.equal(await page.evaluate(()=>scrollY),0);
      await page.screenshot({path:'public/preview.png'});
      assert.deepEqual(dim(await fs.readFile('public/preview.png')),[1200,630]);
      await page.setViewportSize({width:1440,height:900});
      await page.clock.runFor(150);
    }

    await page.getByRole('button',{name:'Start Wednesday',exact:false}).click();
    for(let i=0;i<4;i++){
      await choose(page,i);
      await page.getByRole('button',{name:'Stay home today'}).click();
    }
    await choose(page,1);
    await page.getByRole('button',{name:'5× speed'}).click();
    await page.clock.runFor(290);
    await page.getByRole('button',{name:'Workspace',exact:true}).click();
    await page.getByRole('button',{name:'Make breakfast',exact:false}).first().click();
    assert.deepEqual((await snapshot(page)).day.people[1].home.queue,['remote','breakfast']);
    await page.getByRole('button',{name:'Cancel next'}).click();
    assert.deepEqual((await snapshot(page)).day.people[1].home.queue,['breakfast']);
    await page.getByRole('button',{name:'Clear queue'}).click();
    assert.deepEqual((await snapshot(page)).day.people[1].home.queue,[]);
    const watched = new Set();
    for(let i=0;i<390 && watched.size<3;i++){
      await page.clock.runFor(75);
      const activity=await page.locator('#activity').textContent();
      const poses=[['Taking a shower','privacy'],['Eating breakfast','breakfast'],['Typing at the monitors','workspace']];
      const found=poses.find(([title,key])=>activity===title&&!watched.has(key));
      if(found){
        watched.add(found[1]);
        await viewFile(page,`qa-output/${found[1]}.jpg`);
      }
    }
    assert.deepEqual([...watched].sort(),['breakfast','privacy','workspace']);
    await page.getByRole('button',{name:'Pause simulation'}).click();
    const saved=await snapshot(page);
    assert.ok(saved.day.people[1].done.breakfast);
    await page.clock.fastForward(1400);
    assert.equal((await snapshot(page)).day.time,saved.day.time);
    await page.reload();
    await page.clock.runFor(120);
    assert.match(await page.locator('#start').textContent(),/Resume Wednesday/);
    await page.getByRole('button',{name:/Resume Wednesday/}).click();
    assert.deepEqual((await snapshot(page)).day.people.map(p=>p.home),saved.day.people.map(p=>p.home));

    await page.clock.fastForward(75000);
    await page.getByRole('heading',{name:/Meanwhile, that Wednesday/}).waitFor();
    const recap=(await snapshot(page)).day;
    assert.equal(recap.time,1440);
    for(const p of recap.people){
      assert.equal(p.venue,'home');
      assert.ok(p.home.stay && p.home.inBed && p.home.outfit==='sleepwear');
      for(const done of ['wake','breakfast','shower','outfit','dinner']) assert.ok(p.done[done],`${p.id} skipped ${done}`);
      assert.ok(p.stats.work>120);
    }
    assert.equal(await page.locator('#recap article').count(),4);
    await download(page);
    await page.evaluate(() => {
      window.originalSummaryEncoding = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = callback => callback(null);
    });
    await page.getByRole('button',{name:/Download illustrated summary/}).click();
    await page.getByText('The summary could not be downloaded. Please try again.').waitFor();
    assert.ok(await page.getByRole('button',{name:/Download illustrated summary/}).isEnabled());
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = window.originalSummaryEncoding; });
    await page.getByRole('button',{name:'Replay with the same seed'}).click();
    const replay=(await snapshot(page)).day;
    assert.equal(replay.time,390);
    assert.equal(replay.seed,recap.seed);
    assert.ok(replay.people.every(p=>p.home.inBed&&!p.home.stay));
    await page.getByRole('button',{name:'5× speed'}).click();
    await page.clock.fastForward(75000);
    await page.getByRole('heading',{name:/Meanwhile, that Wednesday/}).waitFor();
    const active=(await snapshot(page)).day;
    assert.ok(active.events.some(e=>e.venue==='street'));
    assert.ok(active.events.some(e=>e.cast.length===2));
    assert.ok(Object.entries(active.ties).some(([pair,v])=>v>active.initialTies[pair]));
    console.log('Desktop verified 4 bedrooms and bathrooms, wake, walking, privacy, cooking, sitting and breakfast, remote work, clothing, queues, save/reload, four independent home days, summary and PNG. A second full day preserved city travel and social ties.');
    await page.close();

    const mobile=await open(390,844,true);
    await viewport(mobile);
    await choose(mobile,2,true);
    await viewFile(mobile,'qa-output/mobile.jpg');
    await mobile.getByRole('button',{name:'Start Wednesday',exact:false}).tap();
    await mobile.getByRole('button',{name:'Stay home today'}).tap();
    await mobile.getByRole('button',{name:'5× speed'}).tap();
    await mobile.clock.runFor(500);
    await mobile.getByRole('button',{name:'Shower enclosure',exact:true}).tap();
    assert.ok((await snapshot(mobile)).day.people[2].home.queue.includes('shower'));
    await mobile.getByRole('button',{name:/City overview/}).tap();
    assert.equal(await mobile.locator('#city li button').count(),4);
    await mobile.getByRole('button',{name:'Close city overview'}).tap();
    await mobile.clock.fastForward(13000);
    await viewport(mobile);
    assert.equal(await mobile.locator('#chosen-name').textContent(),'Zofia');
    await settledPaint(mobile);
    if(!capture){
      const og=await mobile.locator('meta[property="og:image"]').getAttribute('content');
      assert.equal(og, new URL('preview.png', process.env.PAGES_SITE_URL || url).href);
      const p=await mobile.request.get(new URL('preview.png', url).href); assert.ok(p.ok());
      assert.deepEqual(dim(await p.body()),[1200,630]);
    }
    await mobile.close();

    // Both tabs load the same synthetic checkpoint. One tab subsequently owns
    // newer bytes, which a later start and pagehide in the other must preserve.
    const shared = await browser.newContext();
    try {
      const current = await shared.newPage();
      const stale = await shared.newPage();
      current.on('pageerror', e => errors.push(e.message));
      stale.on('pageerror', e => errors.push(e.message));
      await current.goto(url);
      const fixture = JSON.parse(await fs.readFile(path.join(__dirname, '../tests/fixtures/v1-midday.json'), 'utf8'));
      await current.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [storage, fixture]);
      await current.reload();
      await stale.goto(url);
      await current.getByRole('button',{name:/Resume Wednesday/}).click();
      await current.locator('[data-person="1"]').click();
      await current.evaluate(() => {
        const pause = document.querySelector('#pause[aria-label="Pause simulation"]');
        pause?.click();
      });
      const newer = await current.evaluate(key => localStorage.getItem(key), storage);
      assert.equal(JSON.parse(newer).choice, 1);
      await stale.getByRole('button',{name:/Resume Wednesday/}).click();
      await stale.locator('#save-state').filter({
        hasText: /^Save changed in another tab · progress is in this tab$/
      }).waitFor();
      await stale.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      assert.equal(await stale.evaluate(key => localStorage.getItem(key), storage), newer);
    } finally { await shared.close(); }
    await require('./restart-timing.cjs')(browser, url);
    assert.deepEqual(errors,[]);
    console.log('Mobile verified 390 × 844 touch furniture, queues, apartment camera and city overview; no browser errors.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
