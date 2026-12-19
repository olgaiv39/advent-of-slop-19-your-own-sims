import { createHome, enterHome, homeView, houseSteps, leaving, runRoutine, startRoutine } from './home.ts';
import type { HomeState, Routine } from './home.ts';

export type Venue = 'home' | 'cafe' | 'office' | 'street' | 'books' | 'gallery';
export type Need = 'energy' | 'hunger' | 'mood' | 'social' | 'creative';
type PersonId = 0 | 1 | 2 | 3;
type Scores = Record<Need, number>;

export const start = 390;
export const midnight = 1440;
export const minutesPerSecond = 3;
export const venues: Record<Venue, { name: string; short: string; address: string; color: string }> = {
  home: { name: 'The apartments', short: 'Home', address: 'POWIŚLE · WARSAW', color: '#b67660' },
  cafe: { name: 'Przerwa Coffee', short: 'Coffee shop', address: 'SOLEC · WARSAW', color: '#ac7752' },
  office: { name: 'The shared studio', short: 'Studio', address: 'ŚRÓDMIEŚCIE · WARSAW', color: '#597f7c' },
  street: { name: 'The tram stop', short: 'Tram stop', address: 'CENTRUM · WARSAW', color: '#77878d' },
  books: { name: 'The Margin Bookshop', short: 'Bookshop', address: 'MOKOTOWSKA · WARSAW', color: '#80765c' },
  gallery: { name: 'Winter Light Gallery', short: 'Gallery', address: 'POWIŚLE · WARSAW', color: '#997d89' },
};

export const people = [
  { name: 'Marta', age: 32, role: 'Architect', color: '#af6245', skin: '#d49b76', hair: '#533628', figure: 'bun', job: 'office', ambition: 'Finish the design presentation', pastime: 'Visit the winter exhibition', hobby: 'art', target: 3, drive: 1.24, sociable: 0.88, curiosity: 1.04, balance: 123 },
  { name: 'Leon', age: 35, role: 'Software engineer', color: '#478184', skin: '#d5a788', hair: '#373437', figure: 'glasses', job: 'office', ambition: 'Resolve the technical problem', pastime: 'Play a game of chess', hobby: 'chess', target: 3, drive: 1.2, sociable: 0.72, curiosity: 0.9, balance: 145 },
  { name: 'Zofia', age: 29, role: 'Illustrator', color: '#80688f', skin: '#bf825d', hair: '#3e2f32', figure: 'curls', job: 'home', ambition: 'Finish the illustration commission', pastime: 'Find inspiration at the gallery', hobby: 'art', target: 3, drive: 0.97, sociable: 1.37, curiosity: 1.25, balance: 92 },
  { name: 'Adam', age: 38, role: 'Bookshop owner', color: '#757b4f', skin: '#e3b590', hair: '#664932', figure: 'beard', job: 'books', ambition: 'Prepare the literary evening', pastime: 'Reconnect with a friend', hobby: 'chat', target: 3, drive: 1.08, sociable: 1.23, curiosity: 1.1, balance: 117 },
] as const;

export const actions = {
  wake: { label: 'Wake up', doing: 'Waking up', place: 'home', minutes: 9, fee: 0, icon: '◐' },
  wash: { label: 'Wash hands', doing: 'Washing hands', place: 'home', minutes: 6, fee: 0, icon: '╱' },
  teeth: { label: 'Brush teeth', doing: 'Brushing teeth', place: 'home', minutes: 7, fee: 0, icon: '╱' },
  groom: { label: 'Use the mirror', doing: 'Getting ready at the mirror', place: 'home', minutes: 9, fee: 0, icon: '◇' },
  bathroom: { label: 'Use the bathroom', doing: 'In the bathroom', place: 'home', minutes: 10, fee: 0, icon: '◇' },
  coffeeHome: { label: 'Make a hot drink', doing: 'Making a hot drink', place: 'home', minutes: 24, fee: 2, icon: '◒' },
  remote: { label: 'Work from home', doing: 'Working from home', place: 'home', minutes: 65, fee: 0, icon: '▰' },
  readHome: { label: 'Read at home', doing: 'Reading at home', place: 'home', minutes: 34, fee: 0, icon: '◫' },
  chessHome: { label: 'Study a chess position', doing: 'Studying a chess position', place: 'home', minutes: 29, fee: 0, icon: '◈' },
  sketch: { label: 'Sketch at the easel', doing: 'Sketching at the easel', place: 'home', minutes: 28, fee: 0, icon: '▱' },
  tidy: { label: 'Make the bed', doing: 'Making the bed', place: 'home', minutes: 6, fee: 0, icon: '◐' },
  dishes: { label: 'Wash the dishes', doing: 'Washing dishes', place: 'home', minutes: 11, fee: 0, icon: '◒' },
  plants: { label: 'Water the plant', doing: 'Watering the plant', place: 'home', minutes: 9, fee: 0, icon: '✦' },
  window: { label: 'Look out the window', doing: 'Looking out the window', place: 'home', minutes: 13, fee: 0, icon: '◫' },
  stretch: { label: 'Take a stretch break', doing: 'Stretching', place: 'home', minutes: 8, fee: 0, icon: '◇' },
  breakfast: { label: 'Make breakfast', doing: 'Making breakfast', place: 'home', minutes: 25, fee: 5, icon: '◒' },
  shower: { label: 'Take a shower', doing: 'Taking a shower', place: 'home', minutes: 14, fee: 0, icon: '╱' },
  outfit: { label: 'Choose an outfit', doing: 'Choosing an outfit', place: 'home', minutes: 9, fee: 0, icon: '◇' },
  work: { label: 'Work on a project', doing: 'Working on a project', place: 'job', minutes: 68, fee: 0, icon: '▰' },
  meeting: { label: 'Attend a meeting', doing: 'In a project meeting', place: 'job', minutes: 29, fee: 0, icon: '◫' },
  coffee: { label: 'Have a coffee', doing: 'Having a coffee', place: 'cafe', minutes: 26, fee: 14, icon: '◒' },
  lunch: { label: 'Buy lunch', doing: 'Having lunch', place: 'cafe', minutes: 34, fee: 26, icon: '◒' },
  tram: { label: 'Take a tram', doing: 'Waiting for a tram', place: 'street', minutes: 15, fee: 4, icon: '═' },
  art: { label: 'Visit the exhibition', doing: 'Looking at the exhibition', place: 'gallery', minutes: 54, fee: 18, icon: '▱' },
  read: { label: 'Read a book', doing: 'Reading a book', place: 'books', minutes: 36, fee: 0, icon: '◫' },
  chess: { label: 'Play chess', doing: 'Playing chess', place: 'books', minutes: 43, fee: 0, icon: '◈' },
  call: { label: 'Call a friend', doing: 'Calling a friend', place: 'here', minutes: 17, fee: 0, icon: '◔' },
  invite: { label: 'Invite someone', doing: 'Sending an invitation', place: 'here', minutes: 8, fee: 0, icon: '✦' },
  music: { label: 'Listen to music', doing: 'Listening to music', place: 'home', minutes: 28, fee: 0, icon: '♪' },
  dinner: { label: 'Cook dinner', doing: 'Cooking dinner', place: 'home', minutes: 43, fee: 11, icon: '◒' },
  rest: { label: 'Have a rest', doing: 'Resting for a while', place: 'home', minutes: 31, fee: 0, icon: '◐' },
  sleep: { label: 'Go to sleep', doing: 'Asleep', place: 'home', minutes: 160, fee: 0, icon: '☾' },
  event: { label: 'Host the literary evening', doing: 'Hosting the literary evening', place: 'books', minutes: 53, fee: 0, icon: '◫' },
  meet: { label: 'Meet a friend', doing: 'Meeting a friend', place: 'here', minutes: 34, fee: 0, icon: '◈' },
} as const;
export type Action = keyof typeof actions;
export type Task = { id: Action; start: number; end: number; at: Venue; from?: Venue; partner?: PersonId; indoor?: Routine };
export type Moment = { time: number; title: string; detail: string; venue: Venue; cast: PersonId[]; weight: number };
type Plan = { time: number; expires: number; at: Venue; with: PersonId };
export type Resident = {
  id: PersonId; venue: Venue; task: Task | null; needs: Scores; money: number; work: number;
  home: HomeState; goal: boolean; done: Partial<Record<Action, number>>; memory: Moment[]; plans: Plan[];
  stats: { spent: number; coffees: number; books: number; chess: number; work: number; company: number };
};
export type Day = {
  version: 1; seed: number; rng: number; time: number; people: Resident[]; events: Moment[];
  ties: Record<string, number>; initialTies: Record<string, number>; recent: Record<string, number>;
  flags: Record<string, boolean>; weather: 'Clear' | 'Light snow';
};

const ids = [0, 1, 2, 3] as const;
const actionIds = Object.keys(actions) as Action[];
const clamp = (n: number) => Math.min(100, Math.max(0, n));
const key = (a: PersonId, b: PersonId) => [a, b].sort().join('-');
const name = (id: PersonId) => people[id].name;
export const location = (person: Resident) => person.task?.from === undefined ? person.venue : 'street';
export function activity(person: Resident, time?: number) {
  const task = person.task;
  if (task?.from !== undefined) return 'Taking the tram';
  if (!task) return person.venue === 'home' && person.home.inBed ? 'Asleep' : 'Between things';
  const phase = task.indoor?.current;
  if (!phase) return actions[task.id].doing;
  if (time !== undefined && time < phase.arrive) {
    if (phase.carry) return phase.label;
    if (['basin','shower','toilet'].includes(phase.destination)) return 'Heading to the bathroom';
    if (['coffee','fridge','counter'].includes(phase.destination)) return 'Heading to the kitchen';
    if (phase.destination === 'bed') return 'Walking to the bedroom';
    if (phase.destination === 'desk') return 'Heading to the workspace';
  }
  return phase.label;
}
export function publicPosition(p: Resident, venue: Venue, at: number) {
  const action = p.task?.id;
  const travelling = p.task?.from !== undefined;
  const f = p.task ? Math.min(1, Math.max(0, (at - p.task.start) / (travelling ? Math.max(1, p.task.end - p.task.start) : 6))) : 1;
  const t = f * f * (3 - 2 * f);
  if (travelling) return { x: .18 + t * .6, y: .87 + Math.sin(f * Math.PI) * .035 + p.id * .021 };
  const shared: Partial<Record<Venue, Partial<Record<Action, readonly [number, number]>>>> = {
    cafe: { coffee: [.79,.7], lunch: [.34,.78] }, office: { work: [.72,.73], meeting: [.33,.78] },
    street: { tram: [.74,.84] }, books: { chess: [.72,.73], read: [.34,.86], event: [.34,.86] },
    gallery: { art: [.55,.8] },
  };
  const anchor = action ? shared[venue]?.[action] : undefined;
  const x = anchor ? anchor[0] + (p.id - 1.5) * .056 : .42 + p.id * .095;
  const y = anchor ? anchor[1] + p.id * .018 : .79 + (p.id % 2) * .065;
  return { x: x * t + (.28 + p.id * .11) * (1 - t), y: y * t + .91 * (1 - t) };
}
export const timeText = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
export const mood = (n: number) => n >= 78 ? 'Bright' : n >= 58 ? 'At ease' : n >= 37 ? 'Preoccupied' : 'Low';

export function createDay(seed: number): Day {
  const ties = { '0-1': 21, '0-2': 49, '0-3': 24, '1-2': 17, '1-3': 36, '2-3': 42 };
  return {
    version: 1, seed: seed >>> 0, rng: seed >>> 0 || 1, time: start, weather: 'Clear',
    ties: { ...ties }, initialTies: ties, recent: {}, flags: {}, events: [],
    people: ids.map(id => ({
      id, venue: 'home', task: null, home: createHome(id === 1 && (seed & 2) === 2), money: people[id].balance, work: 0, goal: false, done: {}, memory: [],
      plans: id === 0 || id === 2 ? [{ time: 733, expires: 795, at: 'cafe', with: id === 0 ? 2 : 0 }] : [],
      needs: { energy: 79 + id * 3, hunger: 37 + id * 4, mood: 64 + id * 3, social: 58 - id * 2, creative: 54 + id * 4 },
      stats: { spent: 0, coffees: 0, books: 0, chess: 0, work: 0, company: 0 },
    })),
  };
}

function roll(day: Day) {
  let x = day.rng;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  day.rng = x >>> 0;
  return day.rng / 4294967296;
}

function moment(day: Day, title: string, detail: string, venue: Venue, cast: PersonId[], weight = 1) {
  const entry = { time: day.time, title, detail, venue, cast, weight };
  day.events.push(entry);
  for (const id of cast) day.people[id]!.memory = [...day.people[id]!.memory.slice(-3), entry];
}

function bond(day: Day, a: Resident, b: Resident, value: number) {
  const pair = key(a.id, b.id);
  day.ties[pair] = Math.min(100, (day.ties[pair] ?? 10) + value);
  a.needs.mood = clamp(a.needs.mood + value * 0.7);
  b.needs.mood = clamp(b.needs.mood + value * 0.7);
  a.needs.social = clamp(a.needs.social + value);
  b.needs.social = clamp(b.needs.social + value);
}

function venueFor(person: Resident, id: Action): Venue {
  const place = actions[id].place;
  if (place === 'job') {
    if (person.home.stay || (person.id === 1 && id === 'work')) return 'home';
    return people[person.id].job;
  }
  return place === 'here' ? person.venue : place;
}

export function available(day: Day, person: Resident, id: Action) {
  if (day.time >= midnight || person.money < actions[id].fee || id === 'meet') return false;
  const t = day.time;
  if (id === 'wake') return person.venue === 'home' && person.home.inBed && person.task?.id !== 'wake';
  if (id === 'sleep') return t >= 1140;
  if (id === 'tidy') return !person.home.bedMade;
  if (id === 'dishes') return person.home.dishes > 0 || person.home.cup === 1;
  if (id === 'sketch') return person.id === 2;
  if (id === 'coffeeHome') return t < 1230 && t - (person.done.coffeeHome ?? -1000) > 85;
  if (id === 'chess') return t >= 780 && t < 1340;
  if (id === 'art') return t >= 660 && t < 1240;
  if (id === 'event') return person.id === 3 && person.work >= people[3].target && t >= 1050 && t < 1300 && !person.done.event;
  if (id === 'read') return t >= 525 && t < 1320;
  if (id === 'work' || id === 'meeting' || id === 'remote') return t < 1240;
  if (id === 'lunch' || id === 'coffee') return t < 1260;
  if (id === 'invite' || id === 'call') return t >= 495 && t < 1320;
  return true;
}

function utility(day: Day, p: Resident, id: Action) {
  const d = people[p.id];
  const n = p.needs;
  const t = day.time;
  const age = t - (p.done[id] ?? -1000);
  const recent = age < (id === 'work' ? 12 : 110) ? 28 : 0;
  const travel = p.venue === venueFor(p, id) ? 0 : 7;
  const workHours = t >= 477 && t < 1030;
  const exhausted = n.energy < 30 ? 31 : 0;
  const atHome = p.venue === 'home';
  const morning = t < 620;
  let score: number;
  switch (id) {
    case 'wake': score = 0; break;
    case 'wash': score = !p.done.wash && p.home.dishes ? 35 + n.hunger * .18 : 8; break;
    case 'teeth': score = !p.done.teeth && !!p.done.breakfast && morning ? 66 : 9; break;
    case 'groom': score = morning && !p.done.groom ? 35 + (p.id === 0 ? 9 : 0) : 11; break;
    case 'bathroom': score = !p.done.bathroom && t > 610 ? 34 : 12; break;
    case 'coffeeHome': score = atHome ? (100 - n.energy) * .55 + (morning && !p.done.coffeeHome ? p.id === 1 || p.id === 3 ? 43 : 24 : 7) : 12; break;
    case 'remote': score = (atHome && workHours && p.work < d.target ? 61 * d.drive + (p.id === 1 ? 12 : 0) : 19) - n.hunger * .22 - exhausted; break;
    case 'readHome': score = (atHome ? 38 : 17) + (p.id === 3 ? 13 : 0) + (100 - n.creative) * .17 + (t > 1050 ? 7 : 0); break;
    case 'chessHome': score = (atHome && p.id === 1 ? 43 : 14) + (100 - n.creative) * .16; break;
    case 'sketch': score = atHome ? 46 + (100 - n.creative) * .22 : 14; break;
    case 'tidy': score = atHome && !p.home.bedMade ? (p.id === 0 ? 64 : 34) : 7; break;
    case 'dishes': score = atHome ? p.home.dishes * 16 + (p.home.cup === 1 ? 10 : 0) : 10; break;
    case 'plants': score = atHome ? (100 - p.home.plant) * (p.id === 3 ? .80 : .54) : 7; break;
    case 'window': score = atHome ? 26 + (day.weather === 'Light snow' ? 18 : 0) + (p.id === 2 ? 10 : 0) : 4; break;
    case 'stretch': score = atHome && t - (p.done.remote ?? p.done.work ?? -1000) < 70 ? 50 : 14; break;
    case 'breakfast': score = t < 570 && !p.done.breakfast ? 62 + n.hunger * 0.52 : t < 750 ? n.hunger * 0.67 : n.hunger * 0.51; break;
    case 'shower': score = t < 553 && !p.done.shower ? 53 + (100 - n.mood) * 0.13 : 11; break;
    case 'outfit': score = t < 525 && !p.done.outfit ? 42 : 5; break;
    case 'work': score = (workHours ? 55 : 15) * d.drive - (p.id === 1 && atHome ? 9 : 0) + (d.target - p.work > 0 ? 12 : -24) + n.creative * 0.055 - n.hunger * 0.21 - exhausted; break;
    case 'meeting': score = workHours && p.work < d.target && !p.done.meeting && t > 570 ? 54 * d.drive - exhausted : 3; break;
    case 'coffee': score = (100 - n.energy) * 0.57 + (t < 730 ? 15 : 2) + (p.venue === 'cafe' ? 12 : 0) - (n.hunger > 76 ? 14 : 0); break;
    case 'lunch': score = (t >= 665 && t < 945 ? 25 : 0) + n.hunger * 0.84; break;
    case 'tram': score = p.venue === 'street' && age > 250 ? 46 : 9; break;
    case 'art': score = (t > 845 && !p.goal && d.hobby === 'art' ? 60 : 21) * d.curiosity + (100 - n.creative) * 0.24 - exhausted; break;
    case 'read': score = (p.venue === 'books' ? 39 : 27) + (100 - n.creative) * 0.22 + (p.id === 3 ? 5 : 0); break;
    case 'chess': score = (d.hobby === 'chess' && !p.goal && t >= 1015 ? 77 : 25) + (p.venue === 'books' ? 14 : 0) - exhausted; break;
    case 'call': score = (100 - n.social) * 0.56 * d.sociable + (t > 990 ? 11 : 0); break;
    case 'invite': score = t > 855 && !p.done.invite ? (100 - n.social) * 0.3 + 30 * d.sociable : 6; break;
    case 'music': score = (100 - n.mood) * 0.46 + (100 - n.creative) * 0.22 + (t > 1045 ? 12 : 0); break;
    case 'dinner': score = n.hunger * 0.91 + (t >= 1030 ? 28 : (p.home.stay && t > 660 ? 4 : -35)); break;
    case 'rest': score = (100 - n.energy) * 0.72 + (n.energy < 28 ? 33 : 0); break;
    case 'sleep': score = t >= 1300 ? 145 : (100 - n.energy) * 0.64 + (t - 1140) * 0.34; break;
    case 'event': score = p.venue === 'books' ? 93 : 78; break;
    case 'meet': score = 0; break;
  }
  return score - recent - travel - (actions[id].fee && p.money < 40 ? 9 : 0);
}

function transit(day: Day, p: Resident, id: Action, at: Venue, partner?: PersonId) {
  let duration = 11 + Math.floor(roll(day) * 9);
  if (!day.flags.delay && roll(day) < 0.19) {
    day.flags.delay = true;
    duration += 8;
    p.needs.mood = clamp(p.needs.mood - 5);
    moment(day, 'A tram runs late', `${name(p.id)} spends eight extra minutes on the platform.`, 'street', [p.id], 3);
  }
  p.task = { id, start: day.time, end: day.time + duration, at, from: p.venue, partner };
}

function begin(day: Day, p: Resident, id: Action, at: Venue, partner?: PersonId) {
  const fee = actions[id].fee;
  if (fee > p.money) return false;
  if (p.venue !== at) {
    if (p.venue === 'home') {
      const indoor = startRoutine(p.home, houseSteps('leave', p.id, p.home, 0, day.time), day.time);
      if (!indoor) return false;
      p.task = { id, start: day.time, end: indoor.current.end, at, partner, indoor };
    } else {
      transit(day, p, id, at, partner);
    }
    return true;
  }
  const time = actions[id].minutes + (id === 'work' ? Math.floor(roll(day) * 18) : 0);
  const indoor = at === 'home' ? startRoutine(p.home, houseSteps(id, p.id, p.home, time, day.time), day.time) : null;
  if (at === 'home' && !indoor) return false;
  p.money -= fee;
  p.stats.spent += fee;
  let duration = time;
  if (id === 'coffee' && !day.flags.machine && roll(day) < 0.32) {
    day.flags.machine = true;
    duration += 9;
    moment(day, 'The espresso machine sulks', `${name(p.id)} waits nine extra minutes for a coffee.`, at, [p.id], 2);
  }
  p.task = { id, start: day.time, end: Math.min(midnight, indoor?.current.end ?? day.time + duration), at, partner, indoor: indoor ?? undefined };
  return true;
}

export function command(day: Day, resident: Resident, id: Action, partner?: PersonId) {
  if (!available(day, resident, id)) return false;
  const at = venueFor(resident, id);
  if (at === 'home' && resident.venue === 'home' && resident.task?.indoor && !leaving(resident.task.indoor)
      && resident.task.id !== 'sleep' && id !== 'call' && id !== 'invite' && id !== 'wake') {
    if (resident.home.queue.length >= 5 || resident.home.queue.includes(id) || resident.task.id === id) return false;
    resident.home.queue.push(id);
    return true;
  }
  if (resident.task?.from !== undefined) resident.venue = 'street';
  if (at !== 'home') resident.home.queue = [];
  if (resident.task?.indoor) {
    resident.home.monitor = false;
    resident.home.doors.bath = true;
  }
  return begin(day, resident, id, at, partner);
}

function invite(day: Day, p: Resident, id?: PersonId) {
  const other = day.people[id ?? ids.filter(n => n !== p.id).sort((a, b) => (day.ties[key(p.id, b)] ?? 0) - (day.ties[key(p.id, a)] ?? 0))[0]!]!;
  if (other.id === p.id) return;
  const at: Venue = p.id === 3 || p.id === 1 ? 'books' : day.time >= 835 ? 'gallery' : 'cafe';
  const accepted = other.needs.energy > 32 && other.needs.hunger < 88 && other.needs.social < 92 &&
    !other.home.stay && other.needs.mood > 27 && other.task?.id !== 'sleep' && day.time < 1250 && !other.plans.some(plan => plan.expires > day.time);
  if (!accepted) {
    moment(day, 'Another time', `${name(other.id)} declines ${name(p.id)}’s invitation and keeps the time free.`, p.venue, [p.id, other.id], 2);
    return;
  }
  const time = day.time + 24;
  p.plans.push({ time, expires: time + 82, at, with: other.id });
  other.plans.push({ time, expires: time + 82, at, with: p.id });
  moment(day, 'A change of plans', `${name(p.id)} invites ${name(other.id)} to ${venues[at].name}. They make time to meet.`, p.venue, [p.id, other.id], 3);
}

function completed(day: Day, p: Resident, task: Task) {
  const id = task.id;
  const t = day.time;
  const n = p.needs;
  const d = people[p.id];
  p.done[id] = t;
  if (id === 'wake') {
    if (!p.home.queue.length && t < 610) {
      const personal: Action[][] = [['shower', 'outfit', 'breakfast'], ['teeth', 'coffeeHome', 'breakfast', 'shower', 'outfit'],
        roll(day) < .6 ? ['sketch', 'shower', 'breakfast', 'outfit'] : ['breakfast', 'shower', 'outfit'], ['shower', 'coffeeHome', 'breakfast', 'outfit']];
      p.home.queue.push(...personal[p.id]!);
    }
    if (p.home.snooze) moment(day, 'A few extra minutes', 'Leon snoozes the alarm before checking his messages.', 'home', [1], 2);
  } else if (['wash','teeth','groom','bathroom','shower','outfit','tidy','dishes','plants'].includes(id)) {
    n.mood += id === 'shower' ? 9 : id === 'tidy' && p.id === 0 ? 7 : 3;
    if (id === 'plants' && !day.flags[`plant${p.id}`]) {
      day.flags[`plant${p.id}`] = true;
      moment(day, 'The plant needed that', `${d.name} notices the dry soil and waters the plant by the living room.`, 'home', [p.id], 2);
    }
  } else if (id === 'coffeeHome') {
    if (p.id !== 3) p.stats.coffees++;
    n.energy += p.id === 3 ? 12 : 20; n.mood += 7;
  } else if (id === 'readHome' || id === 'chessHome' || id === 'sketch' || id === 'window') {
    if (id === 'readHome') p.stats.books++;
    n.creative += id === 'window' && day.weather === 'Light snow' ? 22 : 13;
    n.mood += 7;
    if (id === 'window' && day.weather === 'Light snow' && !day.flags.window) {
      day.flags.window = true;
      moment(day, 'For a moment, only snow', `${d.name} sets everything aside to watch the snow over Warsaw.`, 'home', [p.id], 3);
    }
  } else if (id === 'stretch') {
    n.energy += 8; n.mood += 4;
  } else if (id === 'breakfast' || id === 'dinner' || id === 'lunch') {
    n.hunger -= id === 'breakfast' ? 61 : 78;
    n.mood += 5;
  } else if (id === 'work' || id === 'remote' || id === 'meeting') {
    const was = p.work;
    let amount = id === 'meeting' ? 0.64 : 1;
    if (t > 770 && t <= 960 && !day.flags.flow && n.creative > 37 && roll(day) < 0.45) {
      day.flags.flow = true;
      amount += 0.55;
      moment(day, 'An unexpectedly good afternoon', `${d.name} finds a rhythm and gets ahead on the project.`, p.venue, [p.id], 3);
    }
    p.work += amount;
    n.creative -= 9;
    n.energy -= 5;
    n.social -= id === 'meeting' ? 7 : 2;
    if (was < d.target && p.work >= d.target) {
      n.mood += 15;
      moment(day, ['Presentation, finished', 'The difficult bug gives way', 'The commission is ready', 'The chairs are finally set'][p.id]!, `${d.name} completes the main work goal for Wednesday.`, p.venue, [p.id], 5);
    }
  } else if (id === 'coffee') {
    p.stats.coffees++;
    n.energy += 24; n.mood += 8;
  } else if (id === 'rest' || id === 'sleep') {
    n.energy += id === 'sleep' ? 66 : 35;
    n.mood += 3;
  } else if (id === 'shower' || id === 'outfit' || id === 'music') {
    n.mood += id === 'outfit' ? 5 : 9;
    n.creative += id === 'music' ? 20 : 2;
  } else if (id === 'art') {
    n.creative += 35; n.mood += 12;
    if (d.hobby === 'art') p.goal = true;
    if (!day.flags[`art${p.id}`]) {
      day.flags[`art${p.id}`] = true;
      moment(day, 'A piece worth keeping in mind', `${d.name} lingers by a small study in winter light and leaves with a new idea.`, p.venue, [p.id], d.hobby === 'art' ? 5 : 3);
    }
  } else if (id === 'read') {
    p.stats.books++;
    n.creative += 22; n.mood += 7;
    if (!day.flags.book) {
      day.flags.book = true;
      moment(day, 'A book from the bottom shelf', `${d.name} discovers a paperback on Warsaw’s disappearing courtyards.`, p.venue, [p.id], 4);
    }
  } else if (id === 'chess') {
    const companion = day.people.find(o => o.id !== p.id && location(o) === 'books' && n.social < 95 && o.task?.id !== 'sleep');
    p.stats.chess++;
    n.mood += 13; n.creative += 9;
    if (p.id === 1) p.goal = true;
    if (companion) {
      bond(day, p, companion, 10);
      companion.stats.chess++;
      if (companion.id === 1) companion.goal = true;
      if (companion.id === 3 || p.id === 3) day.people[3]!.goal = true;
      if (companion.task?.id === 'chess') {
        companion.done.chess = t;
        companion.task = null;
      }
    }
    moment(day, companion ? 'An unexpected chess opponent' : 'A quiet game at the chess corner',
      companion ? `${d.name} and ${name(companion.id)} stay for a game at the back table.` : `${d.name} plays through a quiet game at the chess table.`, p.venue, companion ? [p.id, companion.id] : [p.id], companion ? 5 : 3);
  } else if (id === 'call') {
    const other = day.people[task.partner ?? ids.filter(n => n !== p.id).sort((a, b) => (day.ties[key(p.id, b)] ?? 0) - (day.ties[key(p.id, a)] ?? 0))[0]!]!;
    if (p.id !== other.id && other.task?.id !== 'sleep') {
      bond(day, p, other, 7);
      if (p.id === 3 || other.id === 3) day.people[3]!.goal = true;
      moment(day, 'A familiar voice', `${d.name} catches up with ${name(other.id)} over the phone.`, p.venue, [p.id, other.id], 3);
    }
  } else if (id === 'invite') {
    invite(day, p, task.partner);
  } else if (id === 'event') {
    n.mood += 17; n.social += 18;
    moment(day, 'After hours at The Margin', 'Adam’s literary evening takes shape between the bookcases. A passage about home keeps everyone listening.', 'books', [p.id], 5);
  } else if (id === 'meet' && task.partner !== undefined) {
    const other = day.people[task.partner]!;
    if (other.venue === p.venue && other.task?.from === undefined) {
      const pair = key(p.id, other.id);
      if (t - (day.recent[pair] ?? -100) > 40) {
        bond(day, p, other, 13);
        p.needs.creative = clamp(p.needs.creative + 9);
        other.needs.creative = clamp(other.needs.creative + 9);
        day.recent[pair] = t;
        if (p.id === 3 || other.id === 3) day.people[3]!.goal = true;
        moment(day, 'They make it after all', `${d.name} meets ${name(other.id)} at ${venues[p.venue].name}. The conversation leaves them both with fresh ideas.`, p.venue, [p.id, other.id], 5);
      }
    }
  }
  for (const k of Object.keys(n) as Need[]) n[k] = clamp(n[k]);
}

export function tick(day: Day) {
  if (day.time >= midnight) return;
  day.time++;
  const t = day.time;
  if (t === 729 && roll(day) < 0.48) {
    day.weather = 'Light snow';
    day.people.forEach(p => { if (location(p) !== 'home') p.needs.mood = clamp(p.needs.mood + 4); });
    moment(day, 'Snow starts over Powiśle', 'The pavements soften. Everyone out in the city gets a small lift.', 'street', [], 3);
  }
  if (t === 711 && (day.people[0]!.work < 2 || roll(day) < 0.34)) {
    for (const id of [0, 2] as const) day.people[id]!.plans = day.people[id]!.plans.filter(plan => plan.time !== 733);
    day.people[2]!.needs.creative = clamp(day.people[2]!.needs.creative + 5);
    moment(day, 'One coffee postponed', 'Marta lets Zofia know she needs more studio time. Zofia gets an unplanned hour back.', 'cafe', [0, 2], 4);
  }
  for (const p of day.people) {
    const a = p.task;
    const pose = a?.indoor ? homeView(p.home, a.indoor, t).pose : undefined;
    const sleeping = pose === 'sleep' || (p.venue === 'home' && p.home.inBed && !a);
    const n = p.needs;
    n.energy = clamp(n.energy - (sleeping ? -0.37 : 0.082));
    n.hunger = clamp(n.hunger + (sleeping ? 0.027 : 0.188));
    n.mood = clamp(n.mood - (n.hunger > 73 ? 0.085 : 0.017));
    n.social = clamp(n.social - (sleeping ? 0 : 0.046));
    n.creative = clamp(n.creative - 0.024);
    if (t % 12 === 0) p.home.plant = Math.max(0, p.home.plant - 1);
    if (a && a.from === undefined && ['work','remote','meeting','event'].includes(a.id) &&
      (!a.indoor || pose === 'type' || pose === 'draw')) p.stats.work++;
    if (a?.indoor) {
      const result = runRoutine(p.home, a.indoor, t);
      if (result === 'active') {
        a.end = a.indoor.current.end;
      } else {
        p.task = null;
        if (result === 'finished') {
          if (leaving(a.indoor)) transit(day, p, a.id, a.at, a.partner);
          else completed(day, p, a);
        } else {
          p.home.doors.bath = true;
          p.home.monitor = false;
        }
      }
    } else if (a && t >= a.end) {
      p.task = null;
      if (a.from !== undefined) {
        p.venue = a.at;
        if (p.venue === 'home') enterHome(p.home);
        if (a.id === 'meet' || available(day, p, a.id)) begin(day, p, a.id, a.at, a.partner);
      } else {
        completed(day, p, a);
      }
    }
  }
  const together = new Set<PersonId>();
  for (const [i, a] of day.people.entries()) {
    for (const b of day.people.slice(i + 1)) {
      const place = location(a);
      if (place !== location(b) || place === 'home' || a.task?.id === 'sleep' || b.task?.id === 'sleep') continue;
      const pa = publicPosition(a, place, t), pb = publicPosition(b, place, t);
      const distance = Math.hypot(pa.x - pb.x, (pa.y - pb.y) * 0.72);
      if (distance > .24) continue;
      const pair = key(a.id, b.id);
      together.add(a.id); together.add(b.id);
      if (t % 9 !== 0 || t - (day.recent[pair] ?? -200) <= 95) continue;
      const occupied = [a, b].some(p => ['work', 'meeting', 'read', 'event', 'chess', 'lunch'].includes(p.task?.id ?? '') ||
        p.plans.some(plan => Math.abs(plan.time - t) < 18));
      const affinity = day.ties[pair] ?? 10;
      const receptive = Math.min(a.needs.social, b.needs.social) > 30 && Math.min(a.needs.mood, b.needs.mood) > 32;
      const notice = roll(day) < Math.max(.02, (.33 - distance) * 1.65 + affinity / 430);
      if (!notice) continue;
      day.recent[pair] = t;
      if (occupied || !receptive || roll(day) > affinity / 105 + (people[a.id].sociable + people[b.id].sociable) * .15) {
        if (affinity >= 24) {
          bond(day, a, b, 1);
          moment(day, 'A nod in passing', `${name(a.id)} recognises ${name(b.id)} but keeps to the current plan.`, place, [a.id, b.id]);
        }
        continue;
      }
      bond(day, a, b, 6);
      b.needs.creative = clamp(b.needs.creative + 7);
      if (a.id === 3 || b.id === 3) day.people[3]!.goal = true;
      moment(day, place === 'street' ? 'Between trams' : 'A chance encounter', `${name(a.id)} runs into ${name(b.id)} at ${venues[place].name}. A short conversation lifts both their moods.`, place, [a.id, b.id], 4);
    }
  }
  for (const id of together) day.people[id]!.stats.company++;
  if (t >= midnight) return;
  for (const p of day.people) {
    p.plans = p.plans.filter(plan => plan.expires > t);
    if (p.task || (p.venue==='home' && p.home.inBed && t>=1140)) continue;
    if (p.venue === 'home' && p.home.inBed && !p.done.wake && t < 610) {
      begin(day, p, 'wake', 'home');
      continue;
    }
    const next = p.home.queue.shift();
    if (next && available(day, p, next) && begin(day, p, next, venueFor(p, next))) continue;
    const plan = p.home.stay ? undefined : p.plans.find(plan => plan.time <= t + 15);
    if (plan && p.needs.energy > 27 && p.needs.hunger < 84) {
      p.plans = p.plans.filter(other => other !== plan);
      begin(day, p, 'meet', plan.at, plan.with);
    } else {
      const ranked = actionIds.filter(id => available(day, p, id) && (!p.home.stay || venueFor(p, id) === 'home'))
        .map(id => ({ id, score: utility(day, p, id) + roll(day) * 8 }))
        .sort((a, b) => b.score - a.score);
      if (ranked[0]) begin(day, p, ranked[0].id, venueFor(p, ranked[0].id));
    }
  }
}

export function highlight(day: Day, id: PersonId) {
  return day.events.filter(event => event.cast.includes(id)).sort((a, b) => b.weight - a.weight || b.time - a.time)[0];
}

export function friendships(day: Day) {
  return Object.entries(day.ties).filter(([pair, score]) => score - (day.initialTies[pair] ?? 0) >= 6).map(([pair, score]) => {
    const [a, b] = pair.split('-').map(Number) as [PersonId, PersonId];
    return { names: `${name(a)} & ${name(b)}`, gain: score - day.initialTies[pair]!, newer: day.initialTies[pair]! < 25 && score >= 33 };
  }).sort((a, b) => b.gain - a.gain);
}

export function restore(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const day = raw as Day;
  if (day.version !== 1 || !Number.isInteger(day.seed) || !Number.isInteger(day.rng) ||
    !Number.isInteger(day.time) || day.time < start || day.time > midnight ||
    !Array.isArray(day.people) || day.people.length !== people.length || !Array.isArray(day.events) ||
    !day.flags || !day.ties || !day.recent || !day.initialTies || !['Clear', 'Light snow'].includes(day.weather)) return null;
  if (day.people.some((p, i) => !p || p.id !== i || !Object.hasOwn(venues, p.venue) || !p.needs || !p.stats ||
    !p.done || !Array.isArray(p.memory) || !Array.isArray(p.plans) || !Number.isFinite(p.money) || !Number.isFinite(p.work) ||
    !Object.values(p.needs).every(Number.isFinite) || (p.task && (!Object.hasOwn(actions, p.task.id) ||
      !Object.hasOwn(venues, p.task.at) || !Number.isFinite(p.task.end))))) return null;
  for (const p of day.people) {
    // Migrate saves created before apartment routines were added.
    if (!p.home) {
      p.home = createHome();
      if (day.time > start || p.task) enterHome(p.home);
    } else if (!Array.isArray(p.home.position) || p.home.position.length !== 2 ||
      !p.home.position.every(Number.isFinite) || !Array.isArray(p.home.queue) || !p.home.doors) return null;
  }
  return day;
}
