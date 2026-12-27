import type { Action } from './world';

export type Point = readonly [number, number];
export type Box = readonly [number, number, number, number];
export type Clothes = 'sleepwear' | 'casual' | 'work' | 'winter';
export type Pose = 'idle' | 'walk' | 'turn' | 'sit' | 'rise' | 'sleep' | 'wake' | 'eat' | 'drink' |
  'cook' | 'type' | 'read' | 'draw' | 'talk' | 'phone' | 'carry' | 'wash' | 'shower' | 'reach' | 'stretch';
export const layout = {
  width: 12, depth: 9.2,
  walls: [
    [0, 3.40, 2.67, .13], [3.81, 3.40, 1.24, .13], [6.24, 3.40, 2.61, .13], [10.13, 3.40, 1.87, .13],
    [4.05, 0, .13, 3.44], [7, 0, .13, 3.44],
  ] as Box[],
  doors: { bedroom: [2.67, 3.47, 1.14], bath: [5.05, 3.47, 1.19], kitchen: [8.85, 3.47, 1.28] } as const,
  furniture: {
    bed: [.55, .4, 1.6, 2], bedside: [2.27, .38, .52, .60], wardrobe: [3.30, .20, .52, 1.50],
    shower: [4.38, .23, 1.08, 1.20], basin: [6.24, .23, .53, .78], toilet: [6.18, 1.76, .60, .67],
    bathCabinet: [4.32, 2.20, .45, .73], kitchen: [7.30, .22, 3.56, .68], fridge: [11.04, .23, .75, .87],
    sofa: [.44, 6.05, 2.33, 1.02], library: [.26, 4.77, .46, 1.18], stereo: [2.76, 4.81, .86, .52],
    plant: [3.18, 8.08, .45, .44], desk: [4.54, 6.12, 1.93, .76], studio: [6.76, 5.02, .65, .71],
    table: [8.50, 5.94, 1.44, 1.04], deskChair: [5.24, 6.99, .56, .39], tableChair: [8.90, 7.06, .53, .42], sideChair: [10.04, 6.12, .43, .46], hall: [11.29, 4.95, .48, 1.60],
  } satisfies Record<string, Box>,
};
export type Door = keyof typeof layout.doors;
export const anchors = {
  bed: [2.69, 1.78], wardrobe: [2.79, 1.20], basin: [6.02, 1.35], shower: [5.70, 1.40], toilet: [5.66, 2.24],
  fridge: [11.42, 1.52], counter: [9.34, 1.43], coffee: [10.55, 1.43], dining: [9.15, 7.71],
  desk: [5.52, 7.66], sofa: [1.63, 7.63], library: [1.15, 5.29], music: [3.12, 5.77],
  easel: [6.93, 6.10], plant: [3.38, 7.61], switch: [10.73, 7.43], entry: [11.18, 8.57],
  window: [3.04, 2.59], bathExit: [5.60, 3.92],
} as const satisfies Record<string, Point>;
export type Anchor = keyof typeof anchors;

const spacing = .2;
const columns = 60;
const rows = 46;
const radius = .19;
const obstacles = [...layout.walls, ...Object.values(layout.furniture)];
const obstaclesAt = (x: number, y: number) => obstacles.some(([a, b, w, h]) =>
  x > a - radius && x < a + w + radius && y > b - radius && y < b + h + radius);
export function walkable([x, y]: Point) {
  return x >= .25 && x <= layout.width - .25 && y >= .25 && y <= layout.depth - .25 && !obstaclesAt(x, y);
}
const points: Point[] = Array.from({ length: columns * rows }, (_, i) =>
  [((i % columns) + .5) * spacing, (Math.floor(i / columns) + .5) * spacing]);
const blocked = Uint8Array.from(points, p => Number(!walkable(p)));
const length = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function axisInterval(start: number, end: number, low: number, high: number): Point {
  if (start === end) return start > low && start < high ? [-Infinity, Infinity] : [Infinity, -Infinity];
  const a = (low - start) / (end - start);
  const b = (high - start) / (end - start);
  return [Math.min(a, b), Math.max(a, b)];
}

export function clearSegment(a: Point, b: Point, padding = radius) {
  return walkable(a) && walkable(b) && !obstacles.some(([x, y, w, h]) => {
    const [left, right] = axisInterval(a[0], b[0], x - padding, x + w + padding);
    const [top, bottom] = axisInterval(a[1], b[1], y - padding, y + h + padding);
    return Math.max(0, left, top) < Math.min(1, right, bottom) - 1e-10;
  });
}

const nearest = (origin: Point, connect = false) => {
  const [x, y] = origin;
  const cx = Math.floor(x / spacing), cy = Math.floor(y / spacing);
  let nearest = -1, distance = Infinity;
  for (let j = Math.max(0, cy - 3); j <= Math.min(rows - 1, cy + 3); j++) {
    for (let i = Math.max(0, cx - 3); i <= Math.min(columns - 1, cx + 3); i++) {
      const index = j * columns + i;
      const p = points[index]!;
      const dist = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (!blocked[index] && dist < distance && (!connect || clearSegment(origin, p))) {
        nearest = index;
        distance = dist;
      }
    }
  }
  return nearest;
};
const canonical = Object.fromEntries(Object.entries(anchors).map(([name, p]) => [name, points[nearest(p)]!])) as Record<Anchor, Point>;
export const positionOf = (anchor: Anchor) => canonical[anchor];
const directions: Point[] = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
export type Route = { points: Point[]; length: number };
export const maxRoutePoints = points.length + 2; // Grid nodes, an off-grid origin and an optional bend.
export const snapDistance = .015;
export const travelMinutes = (distance: number) => Math.ceil(distance / .95);

function gridEntry(from: Point): { node: number; bend?: Point } | undefined {
  const direct = nearest(from, true);
  if (direct >= 0) return { node: direct };
  // A legal imported point can sit in a narrow strip between obstacles
  // with no straight line to a grid cell. Try an axis-aligned bend before A*.
  let best: { node: number; bend: Point } | undefined;
  let shortest = Infinity;
  for (const [node, target] of points.entries()) {
    if (blocked[node]) continue;
    const cost = Math.abs(from[0] - target[0]) + Math.abs(from[1] - target[1]);
    if (cost >= shortest) continue;
    const bends: Point[] = [[from[0], target[1]], [target[0], from[1]]];
    const bend = bends.find(point => clearSegment(from, point) && clearSegment(point, target));
    if (!bend) continue;
    best = { node, bend };
    shortest = cost;
  }
  return best;
}

export function route(from: Point, target: Anchor): Route | null {
  if (!walkable(from) || !Object.hasOwn(anchors, target)) return null;
  const entry = gridEntry(from), goal = nearest(anchors[target]);
  if (!entry || goal < 0) return null;
  const start = entry.node;
  if (start === goal && length(from, points[goal]!) < snapDistance) return { points: [from], length: 0 };
  const costs = new Float32Array(points.length).fill(Infinity);
  const closed = new Uint8Array(points.length);
  const previous = new Int16Array(points.length).fill(-1);
  const open = [start];
  costs[start] = 0;
  while (open.length) {
    let pick = 0, score = Infinity;
    for (let i = 0; i < open.length; i++) {
      const node = open[i]!;
      const f = costs[node]! + length(points[node]!, points[goal]!);
      if (f < score) { score = f; pick = i; }
    }
    const here = open.splice(pick, 1)[0]!;
    if (here === goal) {
      const path: Point[] = [];
      for (let n = here; n >= 0; n = previous[n]!) path.push(points[n]!);
      path.reverse();
      if (entry.bend) path.unshift(from, entry.bend);
      else if (length(from, path[0]!) >= snapDistance) path.unshift(from);
      const simplified: Point[] = [];
      for (const p of path) {
        const a = simplified.at(-2), b = simplified.at(-1);
        if (a && b && Math.abs((b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0])) < 1e-8) simplified.pop();
        simplified.push(p);
      }
      return { points: simplified, length: simplified.reduce((sum, p, i) => sum + (i ? length(p, simplified[i - 1]!) : 0), 0) };
    }
    closed[here] = 1;
    const x = here % columns, y = Math.floor(here / columns);
    for (const [dx, dy] of directions) {
      if (x + dx < 0 || x + dx >= columns || y + dy < 0 || y + dy >= rows) continue;
      const next = here + dx + dy * columns;
      if (blocked[next] || closed[next] || (dx && dy && (blocked[here + dx] || blocked[here + dy * columns]))) continue;
      const cost = costs[here]! + (dx && dy ? Math.SQRT2 : 1) * spacing;
      if (cost + .00001 >= costs[next]!) continue;
      if (!Number.isFinite(costs[next])) open.push(next);
      costs[next] = cost;
      previous[next] = here;
    }
  }
  return null;
}

type Finish = 'wake' | 'casual' | 'work' | 'winter' | 'night' | 'dirty' | 'clear' | 'pour' | 'sip' | 'drain' |
  'computer' | 'screenOff' | 'book' | 'bookClosed' | 'drawing' | 'bedMade' | 'water' | 'privacy';
export type Step = { destination: Anchor; label: string; pose: Pose; minutes: number; finish?: Finish; carry?: 'meal' | 'cup'; };
export type Phase = Step & { route: Route; start: number; arrive: number; end: number };
export type Routine = { steps: Step[]; index: number; current: Phase; mealServed?: true };
export type HomeState = {
  position: Point; facing: Point; outfit: Clothes; inBed: boolean; bedMade: boolean; dishes: number;
  cup: 0 | 1 | 2 | 3; brewed: number; cupAt: 'coffee' | 'desk' | 'dining'; monitor: boolean; book: boolean;
  art: number; clothesOnChair: boolean; plant: number; lights: boolean;
  doors: Record<Door, boolean>; stay: boolean; snooze: boolean; queue: Action[];
};

export function createHome(snooze = false): HomeState {
  return { position: positionOf('bed'), facing: [0,-1], outfit: 'sleepwear', inBed: true, bedMade: true, dishes: 0,
    cup: 0, brewed: 0, cupAt: 'coffee', monitor: false, book: false, art: 0, clothesOnChair: false, plant: 44,
    lights: false, doors: { bedroom: true, bath: true, kitchen: true }, stay: false, snooze, queue: [] };
}

const step = (destination: Anchor, label: string, pose: Pose, minutes: number, finish?: Finish, carry?: Step['carry']): Step =>
  ({ destination, label, pose, minutes, finish, carry });
export const getUpStep = () => step('bed', 'Getting out of bed', 'wake', 3, 'wake');
const sink = (label: string, pose: Pose = 'wash', mins = 6) => step('basin', label, pose, mins);
const exitBath = () => step('bathExit', 'Leaving the bathroom', 'turn', 2);
const seated = (at: Anchor, label: string, pose: Pose, mins: number, finish?: Finish) => [
  step(at, 'Pulling out the chair', 'sit', 2), step(at, label, pose, mins, finish),
  step(at, 'Standing up', 'rise', 2),
];
const meal = (duration: number, dinner: boolean): Step[] => [
  step('fridge', 'Getting ingredients', 'reach', 4),
  step('counter', dinner ? 'Cooking dinner' : 'Making breakfast', 'cook', dinner ? 18 : 8),
  step('dining', 'Bringing the plate to the table', 'sit', 2, undefined, 'meal'),
  step('dining', dinner ? 'Eating dinner' : 'Eating breakfast', 'eat', Math.max(10, duration - (dinner ? 27 : 15)), 'dirty'),
  step('dining', 'Standing up from the table', 'rise', 2),
];

export function houseSteps(id: string, owner: number, h: HomeState, duration: number, at: number): Step[] {
  switch (id) {
    case 'wake': return [
      step('bed', h.snooze ? 'Snoozing the alarm' : 'Still asleep', 'sleep', h.snooze ? 11 : [3, 5, 12, 7][owner]!),
      step('bed', 'Sitting up in bed', 'wake', 3, 'wake'),
      step('bed', owner === 1 ? 'Checking morning messages' : 'Stretching by the bed', owner === 1 ? 'phone' : 'stretch', 4),
    ];
    case 'shower': return [step('shower', 'Taking a shower', 'shower', 10, 'privacy'),
      sink('Drying off and getting ready', 'wash', 3), exitBath()];
    case 'wash': return [sink('Washing hands'), exitBath()];
    case 'teeth': return [sink('Brushing teeth', 'wash', 5), exitBath()];
    case 'groom': return [sink('Getting ready at the mirror', 'wash', 7), exitBath()];
    case 'bathroom': return [step('toilet', 'Taking a private moment', 'wash', 5, 'privacy'), sink('Washing hands'), exitBath()];
    case 'outfit': return [step(owner === 0 && at < 600 ? 'window' : 'wardrobe', owner === 0 && at < 600 ? 'Checking the weather' : 'Choosing between outfits', 'turn', 3),
      step('wardrobe', 'Changing clothes', 'reach', 5, owner === 1 || owner === 2 ? 'casual' : 'work')];
    case 'breakfast': return meal(duration, false);
    case 'dinner': return meal(duration, true);
    case 'coffeeHome': return [
      step('coffee', h.cup === 1 ? 'Putting the empty cup away' : 'Getting a cup', 'reach', 3),
      step('coffee', h.cup > 1 && at - h.brewed > 35 ? 'Warming the forgotten cup' : owner === 3 ? 'Steeping tea' : 'Making coffee', 'cook', 5, 'pour'),
      step(owner === 1 || owner === 2 ? 'desk' : 'dining', owner === 3 ? 'Carrying a cup of tea' : 'Carrying coffee', 'sit', 2, undefined, 'cup'),
      step(owner === 1 || owner === 2 ? 'desk' : 'dining', owner === 3 ? 'Drinking tea' : 'Drinking coffee', 'drink', 8, 'sip'),
      step(owner === 1 || owner === 2 ? 'desk' : 'dining', owner === 1 ? 'Checking the phone between sips' : 'Finishing the cup', owner === 1 ? 'phone' : 'drink', 6, 'drain'),
      step(owner === 1 || owner === 2 ? 'desk' : 'dining', 'Standing up', 'rise', 2),
    ];
    case 'work':
    case 'remote':
    case 'meeting': return [
      step('desk', 'Taking a seat at the workspace', 'sit', 2, 'computer'),
      step('desk', owner === 2 ? 'Drawing at the tablet' : owner === 0 ? 'Reviewing the drawings' : owner === 3 ? 'Writing event notes' : 'Typing at the monitors',
        owner === 0 || owner === 2 ? 'draw' : 'type', Math.max(10, Math.floor(duration * .55)), owner === 2 ? 'drawing' : undefined),
      step('desk', 'A short desk break', 'phone', 5),
      step('desk', owner === 2 ? 'Finishing the drawing session' : 'Back to work', owner === 2 ? 'draw' : 'type', Math.max(8, Math.floor(duration * .34)), owner === 2 ? 'drawing' : undefined),
      step('desk', 'Standing up from the workspace', 'rise', 2, 'screenOff'),
    ];
    case 'readHome': return [step('library', 'Choosing a book', 'reach', 4, 'book'),
      ...seated('sofa', 'Reading in the armchair', 'read', 28, 'bookClosed')];
    case 'chessHome': return seated('dining', 'Studying a chess position', 'read', 25);
    case 'sketch': return [step('easel', 'Looking at the unfinished painting', 'turn', 4), step('easel', 'Sketching at the easel', 'draw', 24, 'drawing')];
    case 'call': return seated('sofa', 'Talking on the phone', 'talk', duration);
    case 'invite': return [step('sofa', 'Writing an invitation', 'phone', duration)];
    case 'music': return [step('music', owner === 3 ? 'Putting on a record' : 'Choosing something to listen to', 'reach', 4),
      ...seated('sofa', 'Listening to music', 'sit', 22)];
    case 'rest': return seated('sofa', 'Taking a quiet break', 'sit', 26);
    case 'tidy': return [step('bed', 'Making the bed', 'reach', 6, 'bedMade')];
    case 'dishes': return [
      step('dining', 'Collecting the dishes and cup', 'reach', 3),
      step('counter', 'Washing the dishes', 'wash', 8, 'clear', 'meal'),
    ];
    case 'plants': return [step('counter', 'Filling the watering can', 'reach', 3),
      step('plant', 'Watering the plant', 'reach', 6, 'water', 'cup')];
    case 'window': return [step('window', 'Watching the street from the window', 'idle', 13)];
    case 'stretch': return [step('desk', 'Stretching after work', 'stretch', 8)];
    case 'sleep': return [step('basin', 'Getting ready for bed', 'wash', 5), sink('Brushing teeth before bed'), exitBath(), step('wardrobe', 'Changing into sleepwear', 'reach', 5, 'night'),
      step('switch', 'Switching off the lights', 'reach', 2, 'night'), step('bed', 'Getting into bed', 'wake', 3),
      step('bed', 'Asleep under the duvet', 'sleep', 240)];
    case 'leave': return [step('switch', 'Putting on a winter coat', 'reach', 3, 'winter'), step('entry', 'Heading for the tram', 'turn', 2)];
    default: return [step('sofa', 'Taking a moment at home', 'idle', duration)];
  }
}

function makePhase(h: HomeState, next: Step, at: number): Phase | null {
  const path = route(h.position, next.destination);
  if (!path) return null;
  const arrive = at + travelMinutes(path.length);
  return { ...next, route: path, start: at, arrive, end: arrive + next.minutes };
}

export function startRoutine(h: HomeState, steps: Step[], at: number): Routine | null {
  if (h.inBed && steps[0]?.pose !== 'sleep') steps = [getUpStep(), ...steps];
  const first = steps[0];
  const phase = first && makePhase(h, first, at);
  return phase ? { steps, index: 0, current: phase } : null;
}

export function routePosition(phase: Phase, at: number): { point: Point; facing: Point } {
  const points = phase.route.points;
  let left = phase.route.length * Math.max(0, Math.min(1, (at - phase.start) / Math.max(1, phase.arrive - phase.start)));
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, part = length(a, b);
    if (left <= part || i === points.length - 1) {
      const f = Math.min(1, left / part);
      return { point: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], facing: [b[0] - a[0], b[1] - a[1]] };
    }
    left -= part;
  }
  return { point: points[0]!, facing: [0, 0] };
}

const targets: Partial<Record<Anchor, Point>> = {
  bed: [1.35,1.38], wardrobe: [3.62,1.15], basin: [6.46,.60], shower: [5.1,.78], toilet: [6.49,2.2],
  fridge: [11.43,.67], counter: [9.34,.66], coffee: [10.55,.63], dining: [9.15,6.42], desk: [5.6,6.48],
  sofa: [1.58,8.5], library: [.45,5.28], music: [3.14,5.06], easel: [7.1,5.34], plant: [3.37,8.28],
  switch: [11.4,7.43], window: [3.04,0],
};
export function homeView(h: HomeState, r: Routine | undefined, at: number) {
  if (!r) return { point: h.position, facing: h.facing, pose: h.inBed ? 'sleep' as const : 'idle' as const, phase: undefined, mix: 1 };
  const p = r.current;
  const moving = routePosition(p, at);
  if (at < p.arrive) return { ...moving, pose: p.carry ? 'carry' as const : 'walk' as const, phase: p, mix: 1 };
  const target = targets[p.destination];
  const facing: Point = target ? [target[0] - moving.point[0], target[1] - moving.point[1]] : h.facing;
  return { point: moving.point, facing, pose: p.pose, phase: p, mix: Math.max(0, Math.min(1, (at - p.arrive) / 1.6)) };
}

function effect(h: HomeState, phase: Phase, at: number) {
  switch (phase.finish) {
    case 'wake': h.inBed = false; h.bedMade = false; h.lights = true; break;
    case 'casual': h.outfit = 'casual'; h.clothesOnChair = true; break;
    case 'work': h.outfit = 'work'; h.clothesOnChair = false; break;
    case 'winter': h.outfit = 'winter'; h.lights = false; break;
    case 'night':
      h.outfit = 'sleepwear';
      if (phase.destination === 'switch') h.lights = false;
      break;
    case 'dirty': h.dishes = Math.min(3, h.dishes + 1); break;
    case 'clear': h.dishes = 0; h.cup = 0; break;
    case 'pour': h.cup = 3; h.brewed = at; h.cupAt = 'coffee'; break;
    case 'sip': h.cup = 2; break;
    case 'drain': h.cup = 1; break;
    case 'computer': h.monitor = true; break;
    case 'screenOff': h.monitor = false; break;
    case 'book': h.book = true; break;
    case 'bookClosed': h.book = false; break;
    case 'drawing': h.art = Math.min(7, h.art + 1); break;
    case 'bedMade': h.bedMade = true; break;
    case 'water': h.plant = 100; break;
    case 'privacy': h.doors.bath = false; break;
  }
}

export function runRoutine(h: HomeState, r: Routine, at: number, onFinish?: (step: Phase) => void): 'active' | 'finished' | 'blocked' {
  const phase = r.current;
  const view = homeView(h, r, at);
  const before = h.position;
  h.position = view.point;
  if (view.facing[0] || view.facing[1]) h.facing = view.facing;
  for (const [name, [x, y, w]] of Object.entries(layout.doors)) {
    if ((before[1] - y) * (h.position[1] - y) <= 0 && h.position[0] >= x - .26 && h.position[0] <= x + w + .26) h.doors[name as Door] = true;
  }
  if (at >= phase.arrive) {
    if (phase.pose === 'shower' || phase.destination === 'toilet') h.doors.bath = false;
    if (phase.destination === 'bathExit') h.doors.bath = true;
    if (phase.pose === 'sleep') { h.inBed = true; h.doors.bedroom = false; }
    if (phase.carry === 'cup' && phase.pose === 'sit') h.cupAt = phase.destination === 'desk' ? 'desk' : 'dining';
  }
  if (at < phase.end) return 'active';
  effect(h, phase, at);
  onFinish?.(phase);
  r.index++;
  const next = r.steps[r.index];
  if (!next) return 'finished';
  const nextPhase = makePhase(h, next, at);
  if (!nextPhase) return 'blocked';
  r.current = nextPhase;
  return 'active';
}

export function enterHome(h: HomeState) {
  h.position = positionOf('entry');
  h.inBed = false;
  h.outfit = 'casual';
  h.lights = true;
}

export function leaving(r: Routine | undefined) {
  return !!r?.steps.some(phase => phase.destination === 'entry');
}

export function visitingBathroom(h: HomeState) {
  return !h.doors.bath && h.position[0] > 4.16 && h.position[0] < 7 && h.position[1] < 3.44;
}
