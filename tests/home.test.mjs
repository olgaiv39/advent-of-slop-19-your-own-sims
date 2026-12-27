import test from 'node:test';
import assert from 'node:assert/strict';
import { anchors, createHome, homeView, houseSteps, layout, positionOf, route, runRoutine, startRoutine, visitingBathroom, walkable } from '../src/home.ts';
import { command, createDay, location, midnight, tick } from '../src/world.ts';
import { restore } from '../src/save.ts';

test('every furniture approach connects to every other approach without crossing a solid', () => {
  for (const from of Object.keys(anchors)) for (const to of Object.keys(anchors)) {
    const path = route(positionOf(from), to);
    assert.ok(path, `${from} to ${to}`);
    assert.deepEqual(path.points.at(-1), positionOf(to));
    for (let i=1; i<path.points.length; i++) {
      const a=path.points[i-1], b=path.points[i];
      for(let j=0;j<=12;j++) {
        const f=j/12;
        assert.ok(walkable([a[0]*(1-f)+b[0]*f,a[1]*(1-f)+b[1]*f]), `${from} to ${to} crosses a solid`);
      }
    }
  }
  assert.deepEqual(layout.furniture.bed.slice(2), [1.6,2]);
});

test('each resident can complete a private household day, including shower, food, workspace and bedtime', () => {
  const d=createDay(16122026);
  const observed=d.people.map(()=>new Set());
  d.people.forEach(p=>{p.home.stay=true;assert.equal(homeView(p.home,undefined,d.time).pose,'sleep');});
  while(d.time<midnight){
    tick(d);
    for(const p of d.people){
      const pose=homeView(p.home,p.task?.indoor,d.time).pose;
      observed[p.id].add(pose);
      assert.equal(location(p),'home');
      assert.ok(walkable(p.home.position), `${p.id} stuck at ${d.time} on ${p.home.position}`);
      if(pose==='shower') assert.ok(visitingBathroom(p.home));
    }
  }
  for(const p of d.people){
    for(const action of ['wake','shower','breakfast','outfit','dinner']) assert.ok(p.done[action], `Resident ${p.id}: ${action}`);
    for(const pose of ['sleep','walk','sit','eat','carry','rise','wash','phone']) assert.ok(observed[p.id].has(pose), `Resident ${p.id}: ${pose}`);
    assert.ok(observed[p.id].has('type') || observed[p.id].has('draw'));
    assert.equal(p.task.id,'sleep');
    assert.equal(p.home.outfit,'sleepwear');
    assert.equal(p.home.lights,false);
    assert.ok(p.stats.work>120);
  }
});

test('coffee fills, travels, empties and persists across a saved routine', () => {
  const d=createDay(19), p=d.people[1];
  p.home.inBed=false;
  assert.ok(command(d,p,'coffeeHome'));
  assert.ok(command(d,p,'breakfast'));
  assert.deepEqual(p.home.queue,['breakfast']);
  let sawFull=false, sawPartial=false, saved;
  while(p.stats.coffees===0 && d.time<520) {
    tick(d);
    if(p.home.cup===3 && !saved){sawFull=true;saved=restore(JSON.parse(JSON.stringify(d)));}
    if(p.home.cup===2)sawPartial=true;
  }
  assert.ok(sawFull && sawPartial && saved);
  assert.equal(p.home.cupAt,'desk');
  assert.equal(p.stats.coffees,1);
  while(saved.time<d.time) tick(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(saved)),JSON.parse(JSON.stringify(d)));
});

test('interrupting a meal before eating keeps the original hunger and dishes state', () => {
  const d=createDay(36), p=d.people[0];
  p.home.inBed=false;
  p.needs.hunger=67;
  assert.ok(command(d,p,'breakfast'));
  for(let i=0;i<5;i++)tick(d);
  assert.ok(command(d,p,'coffee'));
  for(let i=0;i<21;i++)tick(d);
  assert.ok(p.needs.hunger>=67);
  assert.equal(p.home.dishes,0);
  assert.equal(p.done.breakfast,undefined);
});

test('the shower closes the bathroom, finishes and opens it when leaving', () => {
  const h=createHome(); h.inBed=false;
  const r=startRoutine(h,houseSteps('shower',0,h,14,500),500);
  let privacy=false, result='active';
  for(let t=501; t<555 && result==='active';t++){
    result=runRoutine(h,r,t);
    privacy ||= visitingBathroom(h);
  }
  assert.ok(privacy);
  assert.equal(result,'finished');
  assert.equal(h.doors.bath,true);
});

test('an original-release save gains valid apartment state', () => {
  const d=JSON.parse(JSON.stringify(createDay(10)));
  d.time=517;
  d.people.forEach(p=>{delete p.home;});
  const restored=restore(d);
  assert.ok(restored.people.every(p=>!p.home.inBed&&walkable(p.home.position)));
});
