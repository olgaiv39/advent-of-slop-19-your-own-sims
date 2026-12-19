import { actions, activity, location, people, publicPosition, venues } from './world';
import type { Action, Day, Resident, Venue } from './world';
import { apartmentFrame, homeTargets, project } from './apartment';
import type { Point, Pose } from './home';

const W = 1020;
const H = 680;
const base = import.meta.env.BASE_URL;
type Spot = { x: number; y: number; label: string; action: Action };
export const objects: Record<Venue, Spot[]> = {
  home: [{ x: 0.79, y: 0.77, label: 'Kitchen', action: 'breakfast' }, { x: 0.41, y: 0.59, label: 'Armchair', action: 'rest' }, { x: 0.73, y: 0.53, label: 'Desk', action: 'work' }],
  cafe: [{ x: 0.79, y: 0.7, label: 'Coffee counter', action: 'coffee' }, { x: 0.34, y: 0.78, label: 'Lunch table', action: 'lunch' }],
  office: [{ x: 0.72, y: 0.73, label: 'Drawing table', action: 'work' }, { x: 0.33, y: 0.78, label: 'Studio desk', action: 'meeting' }],
  street: [{ x: 0.74, y: 0.84, label: 'Tram shelter', action: 'tram' }],
  books: [{ x: 0.72, y: 0.73, label: 'Chess table', action: 'chess' }, { x: 0.34, y: 0.86, label: 'Bookshelves', action: 'read' }],
  gallery: [{ x: 0.55, y: 0.8, label: 'Winter exhibition', action: 'art' }],
};
export function artFor(venue: Venue, id: number) {
  return `${base}art/${venue === 'home' && id ? `home-${id}` : venue}.webp`;
}

function oval(c: CanvasRenderingContext2D, x: number, y: number, a: number, b: number, color: string) {
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
function curve(c: CanvasRenderingContext2D, color: string, draw: () => void) {
  c.beginPath();
  draw();
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function face(c: CanvasRenderingContext2D, id: number) {
  const p = people[id]!;
  c.save();
  c.scale(-1, 1);
  oval(c, 0, -6.2, 9.1, 10.1, p.hair);
  if (p.figure === 'bun') oval(c, -7, -13.1, 5, 5.4, p.hair);
  if (p.figure === 'curls') for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 7 - Math.PI;
    oval(c, Math.cos(a) * 8.6, -6 + Math.sin(a) * 8.5, 3.3, 3.6, p.hair);
  }
  oval(c, 0, -4.4, 6.8, 8.5, p.skin);
  oval(c, -6.3, -3.1, 1.65, 2.1, p.skin);
  oval(c, 6, -2.7, 1.55, 2.05, p.skin);
  curve(c, p.hair, () => {
    c.moveTo(-7.3, -6);
    c.quadraticCurveTo(-11, -18, 3.6, -15.7);
    c.quadraticCurveTo(9.8, -14.1, 7.5, -6.5);
    c.quadraticCurveTo(5.4, -10.3, 1, -11.9);
    c.quadraticCurveTo(-1, -7.5, -7.3, -6);
  });
  if (p.figure === 'beard') {
    curve(c, p.hair, () => {
      c.moveTo(-6.9, -1.2); c.quadraticCurveTo(-1, 4.9, 6.4, -1.6);
      c.quadraticCurveTo(4.4, 9.2, 0, 5.7); c.quadraticCurveTo(-4.3, 6.8, -6.9, -1.2);
    });
  }
  const dark = '#342929';
  oval(c, -2.1, -5.3, 0.83, 0.58, dark);
  oval(c, 3.3, -5.2, 0.83, 0.56, dark);
  oval(c, 1.7, -2.7, 0.8, 1.55, '#94574763');
  if (p.figure === 'glasses') {
    c.strokeStyle = '#294048';
    c.lineWidth = 0.9;
    c.strokeRect(-5, -7.5, 4.5, 4);
    c.strokeRect(1.1, -7.5, 4.7, 4);
    c.beginPath(); c.moveTo(-0.5, -6.2); c.lineTo(1.1, -6.2); c.stroke();
  }
  c.strokeStyle = p.figure === 'beard' ? '#d6a184' : '#934f59';
  c.lineWidth = 0.68;
  c.beginPath(); c.moveTo(-0.9, 0.3); c.quadraticCurveTo(0.9, 1.25, 2.3, 0.1); c.stroke();
  c.restore();
}

export function paintPortrait(canvas: HTMLCanvasElement, id: number) {
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  c.scale(canvas.width / 60, canvas.height / 60);
  c.fillStyle = ['#e7c8ac', '#bed3d1', '#dec7d7', '#d2d7b4'][id]!;
  c.fillRect(0, 0, 60, 60);
  c.translate(30, 34);
  c.scale(1.55, 1.55);
  oval(c, 0, 14, 15, 11, people[id]!.color);
  oval(c, 0, 6, 3.6, 5.5, people[id]!.skin);
  face(c, id);
  c.restore();
}

function drawPerson(c: CanvasRenderingContext2D, p: Resident, x: number, y: number, pose: Pose, t: number, chosen: boolean,
  facing: Point = [1,0], mix = 1, prop?: 'meal' | 'cup', indoors = false) {
  const d = people[p.id];
  const walking = pose === 'walk' || pose === 'carry';
  const stool = ['sit','rise','eat','drink','type','read','talk'].includes(pose) || ((pose === 'phone' || pose === 'draw') && indoors && (p.task?.indoor?.current.destination === 'desk' || p.task?.indoor?.current.destination === 'sofa'));
  const seat = stool ? pose==='rise' ? 1-mix : pose==='sit' ? mix : 1 : 0;
  const stride = walking ? Math.sin(t * 11 + p.id) * 5.2 : 0;
  const bob = Math.sin(t * (walking ? 14 : 2.7) + p.id) * (walking ? 1.65 : 0.45);
  const clothes = indoors ? p.home.outfit : location(p)==='street' ? 'winter' : 'work';
  const tone = clothes === 'sleepwear' ? ['#d7a28e','#98b6c3','#c297b9','#a8b48d'][p.id]!
    : clothes === 'winter' ? ['#915544','#3d5b68','#665676','#606749'][p.id]! : d.color;
  c.save();
  c.translate(x, y);
  c.scale(indoors ? 1.22 : 1.38, indoors ? 1.22 : 1.38);
  oval(c, 2, 1, 13, 4.8, '#221a166a');
  if (chosen) {
    c.strokeStyle = '#fbe5ad'; c.lineWidth = 1.05;
    c.beginPath(); c.ellipse(0, 1, 14, 4.8, 0, 0, Math.PI * 2); c.stroke();
  }
  c.scale(facing[0]*59.4-facing[1]*24 < -.02 ? -1 : 1,1);
  c.translate(0,bob);
  c.lineCap='round'; c.lineJoin='round';
  for (const sign of [-1,1]) {
    const off=sign*5, dip=stride*sign;
    const kneeX=off*.55+seat*9-dip*.35, kneeY=-10-seat*4+Math.max(0,dip)*.24;
    const footX=sign*4+dip+seat*10, footY=-2.2;
    c.strokeStyle=clothes==='sleepwear'?'#75717d':sign===-1?'#454144':'#2d343b';
    c.lineWidth=6.4;
    c.beginPath(); c.moveTo(off,-22+seat*7); c.lineTo(kneeX,kneeY); c.lineTo(footX,footY); c.stroke();
    oval(c,footX+1.6,footY+.4,4.0,2.0,clothes==='sleepwear'?'#c2af9e':'#2b2427');
  }

  c.translate(-seat*1.5,seat*8);
  c.rotate(pose==='stretch'?Math.sin(t*5)*.11:pose==='cook'||pose==='draw'?.08:0);
  curve(c, tone, () => {
    c.moveTo(-11, -29); c.quadraticCurveTo(-9, -40, 0, -41);
    c.quadraticCurveTo(10, -40, 10, -32); c.lineTo(8, clothes==='winter'?-17:-21);
    c.quadraticCurveTo(0, -16, -8, -20);
  });
  curve(c, '#f5e1c44a', () => {
    c.moveTo(0,-40); c.quadraticCurveTo(-2,-30,-.5,-20);c.lineTo(4,-19);c.quadraticCurveTo(8,-29,7,-36);
  });
  oval(c,0,-40.5,4.1,3.2,clothes==='winter'?'#dfb789':d.skin);
  if(clothes==='work'||clothes==='winter'){
    c.strokeStyle='#e7d2a554';c.lineWidth=.85;c.beginPath();c.moveTo(2,-39);c.lineTo(3,-22);c.stroke();
    if(clothes==='winter'){c.strokeStyle='#dfb789';c.lineWidth=2.3;c.beginPath();c.moveTo(2,-39);c.lineTo(5,-30);c.stroke();}
  }
  const beat=Math.sin(t*9+p.id);
  let right:Point=[10-stride*.46,-24], left:Point=[-11+stride*.49,-24];
  if(pose==='reach'||pose==='draw'||pose==='cook'||pose==='wash'){
    right=[18+beat*2,-28+beat*1.5];left=[2,-25+beat];
  } else if(pose==='type'){
    right=[15+beat,-25+beat*.8];left=[6,-25-beat*.9];
  } else if(pose==='eat'||pose==='drink'){
    right=[10+beat*2,-32-Math.max(0,beat)*9];left=[1,-24];
  } else if(pose==='talk'||pose==='phone'){
    right=[9,-45];left=[-8,-26+beat];
  } else if(pose==='carry'||pose==='read'){
    right=[15,-28+beat*.55];left=[3,-26+beat*.55];
  } else if(pose==='stretch'){
    right=[17,-43+beat*4];left=[-15,-44+beat*4];
  }
  for(const [sign, hand] of [[-1,left],[1,right]] as const){
    c.strokeStyle=tone;c.lineWidth=5.1;c.beginPath();c.moveTo(sign*8,-35);
    c.quadraticCurveTo(sign*11+(hand[0]-sign*10)*.46, -31, ...hand);c.stroke();
    oval(c,...hand,2.0,2.4,d.skin);
  }
  c.save();c.translate(0,-43);face(c,p.id);c.restore();
  if(pose==='phone'||pose==='talk'){
    c.fillStyle='#41474c';c.fillRect(right[0]-1,right[1]-5,3.5,6);
  } else if(prop==='cup'||pose==='drink'){
    c.fillStyle='#f2dfbd';c.fillRect(right[0],right[1]-4,5,4.7);oval(c,right[0]+2.5,right[1]-4,2.4,.7,'#785241');
  } else if(prop==='meal'||pose==='eat'){
    oval(c,right[0]-1,right[1]+1,8,2.2,'#efe0c2');oval(c,right[0]-2,right[1]+.3,4,1.3,'#b6844e');
  } else if(pose==='read'){
    curve(c,'#f5e8bd',()=>{c.moveTo(4,-27);c.lineTo(8,-28);c.lineTo(13,-32);c.lineTo(17,-26);c.lineTo(8,-24);});
  } else if(pose==='draw'||pose==='cook'){
    c.strokeStyle='#e9c69e';c.lineWidth=1.2;c.beginPath();c.moveTo(...right);c.lineTo(right[0]+3,right[1]-6);c.stroke();
  }
  c.restore();
}

function anchor(p: Resident, venue: Venue, minute: number) {
  const near=publicPosition(p,venue,minute);
  return {x:near.x*W,y:near.y*H,walking:p.task?.from!==undefined || (!!p.task && minute-p.task.start<6)};
}

function speech(p: Resident, at: Venue, minute: number) {
  const recent = p.memory.findLast(m => m.venue === at && minute - m.time < 11 && m.cast.length > 1);
  if (recent) {
    switch (recent.title) {
      case 'An unexpected chess opponent': return 'One more game?';
      case 'Between trams': return 'Were you waiting for this one, too?';
      case 'They make it after all': return 'I’m glad you made it.';
      case 'A chance encounter': return 'I was just thinking of you.';
      case 'A familiar voice': return 'Do you have a minute?';
    }
  }
  return p.task ? activity(p) : 'A quiet start';
}

export class Stage {
  private view: Venue | null = null;
  private source = '';
  private drawn = -Infinity;
  private snow = Array.from({ length: 46 }, (_, i) => ({ x: (i * 197.783) % W, y: (i * 89.671) % H, s: 7 + i % 6 * 5 }));
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private canvas: HTMLCanvasElement, private image: HTMLImageElement, private thought: HTMLElement) {}

  draw(day: Day, at: Venue, choice: number, now: number, minute: number, running: boolean) {
    if (now - this.drawn < 32 && this.view === at) return;
    this.drawn = now;
    this.view = at;
    const source = artFor(at, choice);
    if (this.source !== source) {
      this.source = source;
      this.image.src = source;
      this.image.alt = at === 'home' ? `${people[choice]!.name}’s Warsaw apartment` : venues[at].name;
    }
    const density = Math.min(1.4, devicePixelRatio);
    const pixels = Math.min(1200, Math.round(this.image.clientWidth * density));
    if (!pixels) return;
    if (this.canvas.width !== pixels) {
      this.canvas.width = pixels;
      this.canvas.height = Math.round(pixels * H / W);
    }

    const c = this.canvas.getContext('2d')!;
    c.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0);
    c.clearRect(0, 0, W, H);
    if (at === 'home') {
      const occupant = day.people[choice];
      const p = occupant && location(occupant)==='home' ? occupant : undefined;
      const t = now / 1000;
      const motion = running && !this.reduced.matches ? t : 0;
      const home = apartmentFrame(c,p,choice,minute,motion,day.weather==='Light snow',
        (x,y,pose,facing,mix,prop) => { if(p) drawPerson(c,p,x,y,pose,motion,true,facing,mix,prop,true); },
        (x,y,angle) => {
          c.save();c.translate(x,y+3);c.rotate(angle);c.scale(1.13,1.13);face(c,choice);c.restore();
        });
      this.thought.hidden = !home.marker;
      if(p && home.marker){
        const [x,y]=home.marker;
        this.thought.style.left = `${Math.min(83,Math.max(17,x/W*100))}%`;
        const height = home.pose==='sleep'||home.privacy ? 4.6 : 13.0;
        this.thought.style.top = `${Math.max(9,y/H*100-height)}%`;
        const line = activity(p,Math.floor(minute));
        if(this.thought.textContent!==line) this.thought.textContent=line;
      }
      return;
    }
    const dayLight = Math.min(1, Math.max(0, (minute - 420) / 160), Math.max(0, (1050 - minute) / 150));
    const night = Math.min(1, Math.max(0, (minute - 936) / 143));
    const sunset = Math.max(0, 1 - Math.abs(minute - 950) / 111);
    this.image.style.filter = `brightness(${(0.86 + dayLight * 0.15 - night * (at === 'street' ? 0.27 : 0.1)).toFixed(2)}) saturate(${(0.81 + dayLight * 0.19).toFixed(2)})`;
    c.fillStyle = `rgba(31,60,107,${0.13 * (1 - dayLight) + night * 0.08})`;
    c.fillRect(0, 0, W, H);
    if (sunset > 0) {
      c.fillStyle = `rgba(240,166,103,${sunset * 0.15})`;
      c.fillRect(0, 0, W, H);
    }
    if (night > 0 && at !== 'street') {
      const light = c.createRadialGradient(W * 0.61, H * 0.55, 12, W * 0.61, H * 0.55, 417);
      light.addColorStop(0, `rgba(255,195,112,${night * 0.17})`);
      light.addColorStop(1, 'transparent');
      c.fillStyle = light; c.fillRect(0, 0, W, H);
    }
    if (day.weather === 'Light snow' || (at === 'street' && minute < 480)) {
      c.fillStyle = '#f5f2e7ac';
      const time = this.reduced.matches ? 0 : now / 1000;
      for (const seed of this.snow) {
        const y = (seed.y + time * seed.s) % H;
        const x = (seed.x + time * (seed.s * 0.23 + 4)) % W;
        if (at === 'street' || (y < H * 0.27 && x > W * 0.22 && x < W * 0.8)) c.fillRect(x, y, 1.7, 1.65);
      }
    }
    const occupants = day.people.filter(p => location(p) === at);
    const placements = occupants.map(p => ({ p, ...anchor(p, at, minute) })).sort((a, b) => a.y - b.y);
    for (const placement of placements) {
      drawPerson(c, placement.p, placement.x, placement.y, running && placement.walking ? 'walk' : 'idle',
        running && !this.reduced.matches ? now / 1000 : 0, placement.p.id === choice);
    }
    const lead = placements.find(p => p.p.id === choice) ?? placements[0];
    const line = lead ? speech(lead.p, at, minute) : '';
    this.thought.hidden = !lead;
    if (lead) {
      this.thought.style.left = `${Math.min(83, Math.max(17, lead.x / W * 100))}%`;
      this.thought.style.top = `${lead.y / H * 100 - 13.5}%`;
      if (this.thought.textContent !== line) this.thought.textContent = line;
    }
  }
}

export function hotspots(at: Venue, minute: number, inBed: boolean) {
  const marks: Spot[] = at==='home' ? homeTargets.map(mark => {
    const [x,y]=project(...mark.where,.20);
    const action = mark.action==='tidy' ? inBed ? 'wake' : minute>=1140 ? 'sleep' : 'tidy' : mark.action;
    return { x:x/W,y:y/H,label:mark.label,action:action as Action };
  }) : objects[at];
  return marks.map(spot =>
    `<button class="hotspot" type="button" data-action="${spot.action}" title="${spot.label} · ${actions[spot.action].label}" aria-label="${spot.label}" style="--x:${spot.x * 100}%;--y:${spot.y * 100}%"><span></span></button>`).join('');
}
