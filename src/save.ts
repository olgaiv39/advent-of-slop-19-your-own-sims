import { clearSegment, createHome, enterHome, getUpStep, houseSteps, layout, maxRoutePoints, positionOf, route, routePosition, snapDistance, travelMinutes, walkable } from './home.ts';
import type { HomeState, Phase, Point, Routine, Step } from './home.ts';
import { actions, consumeMeal, createDay, homeQueueLimit, ids, midnight, people, start, taskTiming, venues } from './world.ts';
import type { Action, Day, Moment, PersonId, Resident, Task, Venue } from './world.ts';

type Repair = () => void;
export type Checkpoint = { day: Day; choice: PersonId; speed: 1 | 2 | 5 };
export type OpenSave =
  | { kind: 'valid'; checkpoint: Checkpoint }
  | { kind: 'repaired'; checkpoint: Checkpoint; replacementRequired: boolean }
  | { kind: 'missing' | 'unsupported' | 'corrupt' | 'unavailable' };

const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const known = <T extends object>(table: T, value: unknown): value is Extract<keyof T, string> =>
  typeof value === 'string' && Object.hasOwn(table, value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const within = (value: unknown, min: number, max: number): value is number => finite(value) && value >= min && value <= max;
const integer = (value: unknown, min: number, max: number): value is number => within(value, min, max) && Number.isInteger(value);
const uint32 = (value: unknown): value is number => integer(value, 0, 0xffffffff);
const personId = (value: unknown): value is PersonId => integer(value, 0, ids.length - 1);
const timeAt = (value: unknown, minute: number): value is number => integer(value, start, minute);
const bool = (value: unknown): value is boolean => typeof value === 'boolean';
const point = (value: unknown): Point | undefined =>
  Array.isArray(value) && value.length === 2 && finite(value[0]) && finite(value[1]) ? [value[0], value[1]] : undefined;
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Routes can snap less than .015 units to a grid point at phase entry.
const snapTolerance = snapDistance + 1e-8;
const queuedAction = (value: unknown): value is Action => known(actions, value) && value !== 'wake' &&
  (actions[value].place === 'home' || actions[value].place === 'job');

function recovered<T>(value: T | undefined, fallback: T, repair: Repair): T {
  if (value !== undefined) return value;
  repair();
  return fallback;
}

function readHome(value: unknown, fallback: HomeState, owner: PersonId, minute: number, repair: Repair): HomeState {
  const h = record(value);
  if (!h) return recovered(undefined, fallback, repair);
  const position = point(h.position);
  const facing = point(h.facing);
  const doors = record(h.doors);
  const queue: Action[] = [];
  for (const id of list(h.queue)) {
    if (queuedAction(id) && (id !== 'sketch' || owner === 2) && !queue.includes(id)) queue.push(id);
    if (queue.length === homeQueueLimit) break;
  }
  if (!Array.isArray(h.queue) || queue.length !== h.queue.length) repair();
  return {
    position: recovered(position && walkable(position) ? position : undefined, fallback.position, repair),
    facing: recovered(facing && Math.abs(facing[0]) <= layout.width && Math.abs(facing[1]) <= layout.depth ? facing : undefined, fallback.facing, repair),
    outfit: recovered(h.outfit === 'sleepwear' || h.outfit === 'casual' || h.outfit === 'work' || h.outfit === 'winter' ? h.outfit : undefined, fallback.outfit, repair),
    inBed: recovered(bool(h.inBed) ? h.inBed : undefined, fallback.inBed, repair),
    bedMade: recovered(bool(h.bedMade) ? h.bedMade : undefined, fallback.bedMade, repair),
    dishes: recovered(integer(h.dishes, 0, 3) ? h.dishes : undefined, fallback.dishes, repair),
    cup: recovered(h.cup === 0 || h.cup === 1 || h.cup === 2 || h.cup === 3 ? h.cup : undefined, fallback.cup, repair),
    brewed: recovered(h.brewed === 0 || timeAt(h.brewed, minute) ? h.brewed : undefined, fallback.brewed, repair),
    cupAt: recovered(h.cupAt === 'coffee' || h.cupAt === 'desk' || h.cupAt === 'dining' ? h.cupAt : undefined, fallback.cupAt, repair),
    monitor: recovered(bool(h.monitor) ? h.monitor : undefined, fallback.monitor, repair),
    book: recovered(bool(h.book) ? h.book : undefined, fallback.book, repair),
    art: recovered(integer(h.art, 0, 7) ? h.art : undefined, fallback.art, repair),
    clothesOnChair: recovered(bool(h.clothesOnChair) ? h.clothesOnChair : undefined, fallback.clothesOnChair, repair),
    plant: recovered(integer(h.plant, 0, 100) ? h.plant : undefined, fallback.plant, repair),
    lights: recovered(bool(h.lights) ? h.lights : undefined, fallback.lights, repair),
    doors: {
      bedroom: recovered(bool(doors?.bedroom) ? doors.bedroom : undefined, fallback.doors.bedroom, repair),
      bath: recovered(bool(doors?.bath) ? doors.bath : undefined, fallback.doors.bath, repair),
      kitchen: recovered(bool(doors?.kitchen) ? doors.kitchen : undefined, fallback.doors.kitchen, repair),
    },
    stay: recovered(bool(h.stay) ? h.stay : undefined, fallback.stay, repair),
    snooze: recovered(bool(h.snooze) ? h.snooze : undefined, fallback.snooze, repair),
    queue,
  };
}

function readMoment(value: unknown, minute: number): Moment | undefined {
  const m = record(value);
  if (!m || !timeAt(m.time, minute) || !known(venues, m.venue) || typeof m.title !== 'string' ||
      typeof m.detail !== 'string' || !integer(m.weight, 1, 5) || !Array.isArray(m.cast) ||
      m.cast.length > ids.length || !m.cast.every(personId) || new Set(m.cast).size !== m.cast.length) return;
  return { time: m.time, title: m.title, detail: m.detail, venue: m.venue, cast: m.cast, weight: m.weight };
}

function readEntries<T>(value: unknown, limit: number, decode: (entry: unknown) => T | undefined, repair: Repair): T[] {
  const source = list(value);
  const entries = source.slice(0, limit).flatMap(entry => {
    const result = decode(entry);
    return result === undefined ? [] : [result];
  });
  if (!Array.isArray(value) || entries.length !== source.length) repair();
  return entries;
}

function stepMatches(raw: unknown, step: Step) {
  const s = record(raw);
  return !!s && s.destination === step.destination && s.pose === step.pose && s.minutes === step.minutes &&
    s.finish === step.finish && s.carry === step.carry && s.label === step.label;
}

function recipeFor(raw: unknown[], action: Action | 'leave', resident: Resident, minute: number) {
  const home = resident.home;
  // These recipe choices depend on state at action start, which can change during the routine.
  const variants = action === 'work' ? Array.from({ length: taskTiming.workVariation }, (_, extra) => houseSteps(action, resident.id, home, actions.work.minutes + extra, minute))
    : action === 'wake' ? [false, true].map(snooze => houseSteps(action, resident.id, { ...home, snooze }, actions.wake.minutes, minute))
    : action === 'coffeeHome' ? ([0, 1, 2] as const).map(cup => houseSteps(action, resident.id, { ...home, cup, brewed: minute - 36 }, actions.coffeeHome.minutes, minute))
    : [houseSteps(action, resident.id, home, action === 'leave' ? 0 : actions[action].minutes, minute)];
  for (const steps of variants) {
    if (steps[0]?.pose !== 'sleep' && raw.length === steps.length + 1) {
      const withWake = [getUpStep(), ...steps];
      if (withWake.every((step, i) => stepMatches(raw[i], step))) return withWake;
    }
    if (raw.length === steps.length && steps.every((step, i) => stepMatches(raw[i], step))) return steps;
  }
}

function readPhase(raw: unknown, step: Step, earliest: number, minute: number, position: Point | undefined) {
  const phase = record(raw);
  const path = record(phase?.route);
  if (!phase || !path || !stepMatches(phase, step) || !integer(phase.start, earliest, minute) ||
      !finite(path.length) || path.length < 0 || !Array.isArray(path.points) || path.points.length < 1 || path.points.length > maxRoutePoints) return;
  const points: Point[] = [];
  let length = 0;
  let needsConnectorRepair = false;
  const visited = new Set<string>();
  for (const entry of path.points) {
    const next = point(entry);
    if (!next || !walkable(next) || visited.has(next.join(','))) return;
    visited.add(next.join(','));
    const previous = points.at(-1);
    if (previous) {
      if (!clearSegment(previous, next, 0)) return;
      needsConnectorRepair ||= !clearSegment(previous, next);
      length += distance(previous, next);
    }
    points.push(next);
  }
  if (Math.abs(length - path.length) > 1e-8 || distance(points.at(-1)!, positionOf(step.destination)) > snapTolerance ||
      phase.arrive !== phase.start + travelMinutes(path.length) || phase.end !== phase.arrive + step.minutes || phase.end <= minute) return;
  const shortest = route(points[0]!, step.destination);
  if (!shortest || !needsConnectorRepair && length > shortest.length + snapTolerance) return;
  const current: Phase = { ...step, start: phase.start, arrive: phase.arrive, end: phase.end, route: { points, length: path.length } };
  const expected = routePosition(current, minute).point;
  if (position && walkable(position) && distance(expected, position) > snapTolerance) return;
  return { current, expected, needsConnectorRepair };
}

function readTask(raw: unknown, resident: Resident, minute: number, position: Point | undefined, repair: Repair, migrate: Repair): Task | null {
  if (raw === null) return null;
  const task = record(raw);
  if (!task || !known(actions, task.id) || !known(venues, task.at) || !timeAt(task.start, minute) ||
      !Number.isInteger(task.end) || typeof task.end !== 'number' || task.end <= minute) return recovered(undefined, null, repair);
  const { id, at, start: began, end } = task;
  const place = actions[id].place;
  const partner = task.partner;
  if ((place !== 'here' && !(place === 'job' ? at === 'home' || at === people[resident.id].job : at === place)) ||
      (partner !== undefined && (!personId(partner) || partner === resident.id || !['call', 'invite', 'meet'].includes(id))) ||
      (id === 'meet' && (partner === undefined || !['books', 'gallery', 'cafe'].includes(at))) ||
      (id === 'event' && resident.id !== 3) || (id === 'sketch' && resident.id !== 2)) return recovered(undefined, null, repair);

  const base = { id, at, start: began, end, ...(partner === undefined ? {} : { partner }) };
  if (task.from !== undefined) {
    const travel = end - began;
    return task.indoor === undefined && known(venues, task.from) && task.from === resident.venue && task.from !== at &&
      travel >= taskTiming.transitMinimum && travel < taskTiming.transitMinimum + taskTiming.transitVariation + taskTiming.transitDelay
      ? { ...base, from: task.from } : recovered(undefined, null, repair);
  }

  if (task.indoor === undefined) {
    // Pre-apartment v1 records used timed tasks at home. They remain valid on subsequent saves.
    const nominalEnd = began + actions[id].minutes;
    const minEnd = Math.min(midnight, nominalEnd);
    const validEnd = end === minEnd ||
      id === 'work' && end > minEnd && end <= Math.min(midnight, nominalEnd + taskTiming.workVariation - 1) ||
      id === 'coffee' && end === Math.min(midnight, nominalEnd + taskTiming.espressoDelay);
    return at === resident.venue && validEnd ? base : recovered(undefined, null, repair);
  }

  const indoor = record(task.indoor);
  const steps = indoor && Array.isArray(indoor.steps) ? recipeFor(indoor.steps, at === 'home' ? id : 'leave', resident, began) : undefined;
  if (resident.venue !== 'home' || !steps || !indoor || !integer(indoor.index, 0, steps.length - 1)) return recovered(undefined, null, repair);
  const index = indoor.index;
  const earliest = began + steps.slice(0, index).reduce((sum, step) => sum + step.minutes, 0);
  const phase = readPhase(indoor.current, steps[index]!, earliest, minute, position);
  const consumed = at === 'home' && (id === 'breakfast' || id === 'dinner') &&
    steps.slice(0, index).some(step => step.finish === 'dirty');
  if (!phase || (end !== phase.current.end && end !== Math.min(midnight, phase.current.end)) ||
      (indoor.mealServed !== undefined && !(indoor.mealServed === true && consumed))) return recovered(undefined, null, repair);

  let current = phase.current;
  if (!position || !walkable(position)) {
    resident.home.position = walkable(phase.expected) ? phase.expected :
      current.route.points.reduce((best, point) => distance(phase.expected, point) < distance(phase.expected, best) ? point : best);
    repair();
  }
  if (phase.needsConnectorRepair) {
    // An older connector could clip the clearance margin. Plan from the resident's
    // current legal position without repeating earlier phases or their effects.
    const remaining = route(resident.home.position, current.destination);
    if (!remaining) return recovered(undefined, null, repair);
    if (minute < current.arrive) {
      const arrive = minute + travelMinutes(remaining.length);
      current = { ...current, route: remaining, start: minute, arrive, end: arrive + current.minutes };
    } else {
      current = { ...current, route: { points: [phase.expected], length: 0 }, start: current.arrive };
    }
    migrate();
  }
  const routine: Routine = { steps, index, current };
  const first = steps[0]!;
  const waking = (first.pose === 'sleep' || first.finish === 'wake') &&
    !steps.slice(0, index).some(step => step.finish === 'wake');
  const asleep = waking || current.pose === 'sleep' && minute > current.start && minute >= current.arrive;
  if (resident.home.inBed !== asleep) {
    resident.home.inBed = asleep;
    repair();
  }
  if (consumed && (id === 'breakfast' || id === 'dinner')) {
    if (indoor.mealServed === true) routine.mealServed = true;
    else { consumeMeal(resident, id, routine); migrate(); }
  }
  return { ...base, end: current === phase.current ? end : current.end, indoor: routine };
}

function readResident(raw: Record<string, unknown>, fallback: Resident, minute: number, repair: Repair, migrate: Repair): Resident {
  const maxTicks = minute - start;
  const venue = recovered(known(venues, raw.venue) ? raw.venue : undefined, 'home', repair);
  if (raw.home === undefined) fallback.home = createHome();
  if (minute > start || raw.task) enterHome(fallback.home);
  const home = readHome(raw.home, fallback.home, fallback.id, minute, raw.home === undefined ? migrate : repair);
  const needs = record(raw.needs);
  for (const key of Object.keys(fallback.needs) as (keyof Resident['needs'])[]) {
    const value = needs?.[key];
    fallback.needs[key] = recovered(within(value, 0, 100) ? value : undefined, fallback.needs[key], repair);
  }
  const stats = record(raw.stats);
  const balance = people[fallback.id].balance;
  const money = recovered(integer(raw.money, 0, balance) ? raw.money : undefined,
    integer(stats?.spent, 0, balance) ? balance - stats.spent : balance, repair);
  if (stats?.spent !== balance - money) repair();
  const counts = { ...fallback.stats, spent: balance - money };
  for (const key of ['coffees', 'books', 'chess', 'work', 'company'] as const) {
    const value = stats?.[key];
    // Older v1 chess could credit a bystander once for each other player's completion.
    const cap = key === 'chess' ? maxTicks * ids.length : maxTicks;
    counts[key] = recovered(integer(value, 0, cap) ? value : undefined, 0, repair);
  }
  const completed = record(raw.done);
  if (!completed) repair();
  const done: Resident['done'] = {};
  for (const [id, at] of Object.entries(completed ?? {})) {
    if (known(actions, id) && timeAt(at, minute)) done[id] = at;
    else repair();
  }
  const plans = readEntries(raw.plans, midnight - start, entry => {
    const plan = record(entry);
    if (!plan || !timeAt(plan.time, midnight) || !integer(plan.expires, plan.time, midnight) ||
        !known(venues, plan.at) || !['books', 'gallery', 'cafe'].includes(plan.at) ||
        !personId(plan.with) || plan.with === fallback.id) return;
    return { time: plan.time, expires: plan.expires, at: plan.at, with: plan.with };
  }, repair);
  const resident: Resident = { id: fallback.id, venue, home, money, stats: counts, needs: fallback.needs, done, plans,
    task: null, memory: readEntries(raw.memory, 4, item => readMoment(item, minute), repair),
    work: recovered(within(raw.work, 0, maxTicks * 1.55) ? raw.work : undefined, 0, repair),
    goal: recovered(bool(raw.goal) ? raw.goal : undefined, false, repair),
  };
  resident.task = readTask(raw.task, resident, minute, point(record(raw.home)?.position), repair, migrate);
  if (raw.task && !resident.task) {
    home.doors.bath = true;
    home.monitor = false;
  }
  if (!resident.task?.indoor && !route(home.position, 'entry')) {
    home.position = positionOf(home.inBed ? 'bed' : 'entry');
    repair();
  }
  return resident;
}

const flagNames = new Set(['delay', 'machine', 'flow', 'window', 'book', ...ids.flatMap(id => [`plant${id}`, `art${id}`])]);

function decodeDay(value: unknown) {
  const raw = record(value);
  if (!raw || raw.version !== 1 || !uint32(raw.seed) || !timeAt(raw.time, midnight) ||
      !Array.isArray(raw.people) || raw.people.length !== ids.length) return null;
  const residents = raw.people.map(record);
  if (ids.some(id => residents[id]?.id !== id)) return null;
  let repaired = false, migrated = false;
  const repair = () => { repaired = true; };
  const migrate = () => { migrated = true; };
  const day = createDay(raw.seed);
  day.time = raw.time;
  day.rng = recovered(uint32(raw.rng) && raw.rng !== 0 ? raw.rng : undefined, day.rng, repair);
  day.weather = recovered(raw.weather === 'Clear' || raw.weather === 'Light snow' ? raw.weather : undefined, 'Clear', repair);
  const ties = record(raw.ties);
  const initial = record(raw.initialTies);
  const recent = record(raw.recent);
  if (!recent) repair();
  for (const key of Object.keys(day.ties)) {
    day.ties[key] = recovered(within(ties?.[key], 0, 100) ? ties[key] : undefined, day.ties[key]!, repair);
    day.initialTies[key] = recovered(within(initial?.[key], 0, 100) ? initial[key] : undefined, day.initialTies[key]!, repair);
    if (timeAt(recent?.[key], day.time)) day.recent[key] = recent[key];
    else if (recent && Object.hasOwn(recent, key)) repair();
  }
  const flags = record(raw.flags);
  if (!flags) repair();
  for (const [key, value] of Object.entries(flags ?? {})) {
    if (flagNames.has(key) && bool(value)) day.flags[key] = value;
    else repair();
  }
  // At most two scheduled events, one encounter per pair, and bounded per-resident
  // transition events per tick. The +1 includes command-triggered events at 06:30.
  const eventLimit = (day.time - start + 1) * (2 + 3 * ids.length + ids.length * (ids.length - 1) / 2);
  day.events = readEntries(raw.events, eventLimit, item => readMoment(item, day.time), repair);
  day.people = day.people.map(p => readResident(residents[p.id]!, p, day.time, repair, migrate));
  return { day, repaired, migrated };
}

export function restore(value: unknown): Day | null {
  return decodeDay(value)?.day ?? null;
}

export function decodeSave(raw: string | null): OpenSave {
  if (raw === null) return { kind: 'missing' };
  let envelope: Record<string, unknown> | undefined;
  try { envelope = record(JSON.parse(raw)); } catch { return { kind: 'corrupt' }; }
  const version = record(envelope?.day)?.version;
  if (integer(version, 1, Number.MAX_SAFE_INTEGER) && version !== 1) return { kind: 'unsupported' };
  const decoded = decodeDay(envelope?.day);
  if (!decoded) return { kind: 'corrupt' };
  const choice = envelope?.choice;
  const speed = envelope?.speed;
  const validSpeed = speed === 1 || speed === 2 || speed === 5;
  const checkpoint: Checkpoint = { day: decoded.day, choice: personId(choice) ? choice : 0, speed: validSpeed ? speed : 1 };
  const replacementRequired = decoded.repaired || choice !== undefined && !personId(choice) || speed !== undefined && !validSpeed;
  return replacementRequired || decoded.migrated ? { kind: 'repaired', checkpoint, replacementRequired } : { kind: 'valid', checkpoint };
}
