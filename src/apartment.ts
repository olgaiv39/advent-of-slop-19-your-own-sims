import { homeView, layout, visitingBathroom } from './home';
import type { Anchor, Box, HomeState, Point, Pose } from './home';
import type { Resident } from './world';

type Context = CanvasRenderingContext2D;
type Palette = { wall: string; wood: string; tile: string; duvet: string; sofa: string; rug: string; case: string; light: string; print: string };
const palettes: Palette[] = [
  { wall: '#d8d1b6', wood: '#ac825b', tile: '#90a69c', duvet: '#ac5742', sofa: '#77836b', rug: '#b67d62', case: '#687e73', light: '#ffcb83', print: '#d7a278' },
  { wall: '#bbcbc6', wood: '#a3886d', tile: '#7d9d9f', duvet: '#516d83', sofa: '#526b73', rug: '#798c98', case: '#526c75', light: '#efc890', print: '#8eb8ae' },
  { wall: '#dfc7bc', wood: '#bd8d66', tile: '#ad9cac', duvet: '#a36d88', sofa: '#987685', rug: '#cc8f78', case: '#9b6d7f', light: '#f9ba76', print: '#bc785d' },
  { wall: '#ceccb0', wood: '#a07951', tile: '#99a38b', duvet: '#8a7952', sofa: '#777d4c', rug: '#a97552', case: '#776c49', light: '#ffcc7d', print: '#b39253' },
];
const W = 1020;
const H = 680;
const f = layout.furniture;
export const project = (x: number, y: number, z = 0): Point => [263 + 59.4 * x - 24 * y, 150 + 15.1 * x + 34.9 * y - 51 * z];
const pointDepth = (x: number, y: number) => 15.1 * x + 34.9 * y;
const seatLocations: Partial<Record<Anchor, Point>> = { desk: [5.52,7.22], dining: [9.16,7.29], sofa: [1.64,6.79] };
const seatPoses: Pose[] = ['sit','rise','eat','drink','type','read','talk'];
const roomBox = [0,0,12,9.2] as const;
const tintCache = new Map<string, string>();

function tint(hex: string, factor: number) {
  const name = hex + factor;
  let found = tintCache.get(name);
  if (!found) {
    const n = parseInt(hex.slice(1),16);
    const channels = [n >> 16 & 255,n >> 8 & 255,n & 255].map(v=>Math.max(0, Math.min(255,Math.round(v * factor))));
    found = `rgb(${channels.join(',')})`;
    tintCache.set(name, found);
  }
  return found;
}

function poly(c: Context, points: readonly Point[], fill: string, stroke?: string, width = 1) {
  c.beginPath();
  points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
  c.closePath();
  c.fillStyle=fill; c.fill();
  if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(); }
}
function line(c: Context, a: Point, b: Point, color: string, width = 1) {
  c.strokeStyle=color; c.lineWidth=width;
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
}
function oval(c: Context, x: number,y: number,rx: number,ry: number,color: string,angle = 0) {
  c.beginPath(); c.ellipse(x,y,rx,ry,angle,0,Math.PI*2); c.fillStyle=color; c.fill();
}
function top(box: Box, z: number) {
  const [x,y,w,d]=box;
  return [project(x,y,z),project(x+w,y,z),project(x+w,y+d,z),project(x,y+d,z)] as const;
}
function mat(c: Context, box: Box,z: number, fill: string, edge?: string) {
  poly(c,top(box,z),fill,edge,.75);
}
function solid(c: Context, box: Box, z: number, height: number, color: string, edge = '#2c29232a') {
  const [a,b,d,e] = top(box,z);
  const [aa,bb,dd,ee] = top(box,z+height);
  poly(c,[b,d,dd,bb],tint(color,.70),edge,.75);
  poly(c,[d,e,ee,dd],tint(color,.84),edge,.75);
  poly(c,[aa,bb,dd,ee],tint(color,1.10),edge,.75);
  if (height > .12) line(c,ee,dd,'#fff5cd40',1);
}
function pads(c: Context, box: Box,z: number,h: number,color: string) {
  const [x,y,w,d]=box;
  solid(c,[x+.03,y+.03,w-.06,d-.06],z,h,color);
  mat(c,[x+.055,y+.055,w-.11,d-.11],z+h+.003,color,'#fff2d063');
}
function front(c: Context, x: number,y: number,w: number, z:number,h:number,color:string, edge?: string) {
  poly(c,[project(x,y,z),project(x+w,y,z),project(x+w,y,z+h),project(x,y,z+h)],color,edge);
}
function side(c: Context, x:number,y:number,d:number,z:number,h:number,color:string,edge?:string) {
  poly(c,[project(x,y,z),project(x,y+d,z),project(x,y+d,z+h),project(x,y,z+h)],color,edge,.78);
}
function shadow(c: Context, box: Box) {
  const [x,y,w,d]=box;
  mat(c,[x-.09,y+.04,w+.18,d+.15],.002,'#352a2180');
  mat(c,[x-.15,y+.09,w+.35,d+.19],.003,'#352a212e');
}
function legs(c: Context, box: Box,height:number,color:string) {
  const [x,y,w,d]=box;
  for (const [a,b] of [[x+.08,y+.09],[x+w-.15,y+.09],[x+.08,y+d-.14],[x+w-.15,y+d-.14]]) {
    solid(c,[a!,b!,.075,.075],0,height,color);
  }
}
function glow(c: Context,x:number,y:number,r:number,color:string) {
  const gradient = c.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color); gradient.addColorStop(1,'transparent');
  c.fillStyle=gradient; c.fillRect(x-r,y-r,r*2,r*2);
}

function floor(c: Context, box: Box, tile: boolean, color: string) {
  const [x,y,w,d] = box;
  mat(c, box, 0, color);
  c.save();
  c.beginPath(); top(box,0).forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b)); c.closePath(); c.clip();
  const spacing = tile ? .31 : .20;
  for (let j = 0; j < Math.ceil(d/spacing); j++) {
    const yy = y+j*spacing;
    for (let i=0; i < Math.ceil(w/(tile?.33:.79))+1; i++) {
      const wa = tile ? .33 : .79;
      const xx = x+i*wa-(tile?0:j%3*wa/3);
      const n = (i*37+j*19)%13;
      mat(c,[xx,yy,wa-.008,spacing-.007],.001,tint(color,.88+n*.019),'#4a35221c');
      if (!tile) line(c,project(xx+.075,yy+.065),project(xx+wa*.91,yy+.083),n%3===0?'#ead6a33f':'#624a2b39',.57);
    }
  }
  c.restore();
}
function rug(c: Context, box: Box, tone: string) {
  const [x,y,w,d] = box;
  mat(c,[x-.03,y+.04,w+.06,d+.04],.012,'#39342340');
  mat(c,box,.017,tone,'#50362d69');
  for(let i=1;i<=3;i++) mat(c,[x+i*.04,y+i*.045,w-i*.08,d-i*.09],.019,'#0000',i%2?'#f3d9b29a':'#5e463896');
  for (let j=.24;j<d-.15;j+=.25) for (let i=.23;i<w-.16;i+=.28) {
    const pt=project(x+i,y+j,.023); oval(c,...pt,1.6,1.05,'#f4dbc5a0',.32);
  }
  for(let j=.1;j<w;j+=.09) line(c,project(x+j,y+d,.015),project(x+j-.009,y+d+.07,.014),'#f1d3ab8b',.65);
}
function sky(c: Context, daylight: number, snow: boolean) {
  const high = daylight > .35 ? '#6d969d' : '#263f5a';
  const low = daylight > .35 ? '#b1bdb1' : '#647181';
  const g=c.createLinearGradient(0,0,0,680);
  g.addColorStop(0,high); g.addColorStop(.38,low); g.addColorStop(1,'#314845');
  c.fillStyle=g; c.fillRect(0,0,W,H);
  for (let i=0;i<70;i++) {
    const x=(43.6*i)%1025;
    const floor=140+ (i%6)*16;
    const h=14+(i*29)%65;
    c.fillStyle=i%4===0?'#384f5c99':'#34485173';
    c.fillRect(x,floor-h,12+(i*13)%31,h);
    if(i%3===0) {
      c.fillStyle=daylight<.52?'#ffcb8f80':'#f1e7c68b';
      for(let j=0;j<h-9;j+=7) c.fillRect(x+4,floor-h+j+4,3,2);
    }
  }
  const silhouette = '#324b5a';
  c.fillStyle = silhouette;
  c.fillRect(111,75,31,77);c.fillRect(117,53,19,27);c.fillRect(123,40,7,17);c.fillRect(126,21,2,22);
  for(let i=0;i<10;i++) { c.fillStyle='#ffdead86'; c.fillRect(115+i%3*7,82+Math.floor(i/3)*8,2,4); }
  c.strokeStyle='#c9d7c023'; c.lineWidth=.6;
  for(let i=0;i<30;i++) {
    const p=project(i*.72-5,0);
    c.beginPath(); c.moveTo(p[0],285); c.lineTo(p[0]-495,680);c.stroke();
  }
  if(snow) {
    c.fillStyle='#e7e6d5aa';
    for(let i=0;i<26;i++) c.fillRect(i*67%1020,10+i*43%215,1.4,1.4);
  }
}
function windowWall(c: Context, x:number,width:number,frame:string, frosted = false) {
  front(c,x,0.015,width,.81,1.31,frame,'#514b3d');
  for(let i=0;i<(frosted?2:3);i++) {
    const n=frosted?2:3;
    const a=x+.055+i*(width-.11)/n;
    front(c,a,.027,(width-.11)/n-.038,.89,1.17,frosted?'#c5d6cc':'#6d909e','#f3e7d479');
    const [px,py]=project(a+.03,.031,1.65);
    line(c,[px,py],project(a+(width-.11)/n-.097,.033,1.87),'#c4e0e0a0',1.25);
    front(c,a,.032,(width-.11)/n-.038,1.38,.035,frame);
  }
  solid(c,[x-.04,.006,width+.08,.14],.79,.075,'#e1c8a9');
}

function architecture(c: Context, p: Palette, id: number) {
  solid(c, roomBox,-.24,.24,'#7c634d');
  for (const [b,tile,color] of [
    [[0,0,4.05,3.40],false,p.wood],[[4.06,0,2.95,3.41],true,p.tile],
    [[7.02,0,4.98,3.41],true,p.case],[[0,3.42,12,5.78],false,p.wood],
  ] as [Box,boolean,string][]) floor(c,b,tile,color);
  rug(c,[.27,5.65,3.38,2.92],p.rug);
  rug(c,[8.10,5.52,2.99,2.26],tint(p.rug,.8));
  rug(c,[10.59,8.15,1.16,.65],p.case);
  solid(c,[0,0,12,.14],0,2.43,p.wall);
  solid(c,[0,0,.13,4.45],0,.94,p.wall);
  solid(c,[11.87,0,.13,4.08],0,.84,p.wall);
  solid(c,[0,9.10,10.48,.10],0,.17,p.wall);
  solid(c,[11.63,9.10,.37,.1],0,.17,p.wall);
  windowWall(c,.43,3.08,p.case);
  windowWall(c,4.44,2.20,p.case,true);
  windowWall(c,7.52,3.82,p.case);
  for (const [x,w,z] of [[3.62,.35,1.30],[11.52,.31,1.20]] as const) {
    front(c,x,.153,w,z,.64,'#735741','#e2c29b');
    front(c,x+.03,.155,w-.06,z+.05,.54,'#ecdbbf');
    if(id===0||id===1) {
      for(let j=0;j<4;j++) line(c,project(x+.061+j*.043,.159,z+.13),project(x+.072+j*.04,.159,z+.43-(j%2)*.10),'#8f998b',.65);
      line(c,project(x+.052,.158,z+.17),project(x+w-.05,.158,z+.21),'#a07963',.68);
    } else {
      const o=project(x+w*.48,.163,z+.34);
      oval(c,...o,4.6,6.2,p.print,.31);
      oval(c,o[0]-1.5,o[1]+3.1,2.25,4.4,p.case,-.32);
    }
  }
  for(const [x,y,w] of Object.values(layout.doors)) {
    mat(c,[x,y-.075,w,.15],.006,'#e5c7a6','#9a7a5a');
    for (const d of [0,w-.075]) solid(c,[x+d,y-.05,.075,.10],0,1.05,p.case);
  }
  line(c,project(.16,8.99),project(10.43,8.99),'#f5d6a86b',1.5);
}

function bookStack(c: Context,x:number,y:number,z:number,colors:string[],sideways = false) {
  colors.forEach((tone,i)=>solid(c,[x+i*.015,y-i*.009,sideways?.16:.23,sideways?.27:.16],z+i*.042,.038,tone));
}
function plant(c: Context,x:number,y:number,z:number,tone:string,health=100,tall=.53) {
  const a=project(x,y,z), b=project(x,y,z+.17);
  poly(c,[[a[0]-7,a[1]],[a[0]+7,a[1]], [b[0]+9,b[1]], [b[0]-9,b[1]]],tone,'#3e2d253d',.8);
  oval(c,...b,9,4.1,'#755342');oval(c,b[0],b[1]-.5,7,2.5,'#47342a');
  for(let i=0;i<7;i++) {
    const arc=i*2.39;
    const to:Point=[b[0]+Math.cos(arc)*(8+i*1.1),b[1]-tall*48*(.44+(i%4)*.16)];
    line(c,b,to,'#374f31',1.35);
    oval(c,...to,5.1+i%3,2.3,i%2 ? (health<35?'#998854':'#5e8254') : '#738453', -arc);
    line(c,[to[0]-2,to[1]+1],[to[0]+3,to[1]-1],'#d2d0915e',.6);
  }
}
function lamp(c: Context,x:number,y:number,z:number,color:string,height=.5) {
  const a=project(x,y,z), b=project(x,y,z+height);
  oval(c,...a,8,3.5,'#514631');line(c,a,b,'#7c6240',2.2);
  oval(c,b[0],b[1]+3,9.7,4.9,color);
  poly(c,[[b[0]-9,b[1]+3],[b[0]-5,b[1]-9],[b[0]+5,b[1]-9],[b[0]+9,b[1]+3]],'#ebbd79','#b88e56',.8);
}
function chair(c: Context,box:Box,tone:string) {
  shadow(c,box);legs(c,box,.44,'#604633');
  pads(c,box,.43,.09,tone);
  const [x,y,w,d] = box;
  solid(c,[x,y+d-.075,w,.08],.51,.44,tone);
}
function vessel(c: Context,x:number,y:number,z:number,tone:string,contents:string) {
  const a=project(x,y,z), b=project(x,y,z+.13);
  poly(c,[[a[0]-5,a[1]],[a[0]+5,a[1]],[b[0]+6,b[1]],[b[0]-6,b[1]]],tone,'#8568557d',.8);
  oval(c,b[0]+6,b[1]+3,3,3,'#a18c6f');oval(c,...b,6,2.8,'#fff3d4');oval(c,...b,4.7,1.6,contents);
}
function panel(c:Context, x:number,y:number,z:number,width:number,height:number,color:string) {
  front(c,x,y,width,z,height,'#41474a','#2e3536');
  front(c,x+.033,y+.004,width-.068,z+.035,height-.072,color);
  solid(c,[x+width*.43,y-.03,.13,.16],z-.17,.13,'#655d55');
}
function chess(c: Context,x:number,y:number,z:number) {
  mat(c,[x,y,.39,.39],z,'#e1c39a','#55402c');
  for(let i=0;i<5;i++) for(let j=0;j<5;j++) {
    if((i+j)%2===0) mat(c,[x+.025+i*.068,y+.025+j*.068,.065,.065],z+.002,'#714d3d');
    if(j===0||j===4) { const pt=project(x+.06+i*.066,y+.06+j*.068,z+.024); oval(c,...pt,1.75,2,j===0?'#433431':'#f5dbad'); }
  }
}

function bed(c: Context, p: Palette,id:number,h:HomeState,pose:Pose,mix:number, head: (x:number,y:number,angle:number)=>void) {
  const [x,y,w,d]=f.bed;
  shadow(c,f.bed);
  legs(c,f.bed,.18,'#5b4030');
  solid(c,f.bed,.14,.29,'#896343');
  solid(c,[x-.02,y-.02,w+.04,.105],.43,.57,p.case);
  pads(c,[x+.055,y+.085,w-.11,d-.14],.43,.23,'#f1dfbf');
  pads(c,[x+.12,y+.23,.62,.44],.65,.08,'#f4e3c7');
  pads(c,[x+.85,y+.23,.62,.44],.65,.08,'#eee2cb');
  const lying=pose==='sleep'||(pose==='wake'&&mix<.32);
  const effectiveMade = h.bedMade && !lying;
  if (lying) {
    const center=x+.75;
    const [hx,hy]=project(center,y+.50,.77);
    const [bx,by]=project(center,y+.90,.79);
    oval(c,bx,by,17,10,['#ddb6a4','#b1c6cc','#d0b1ce','#c3cbab'][id]!,1.87);
    head(hx,hy,.33);
    oval(c,bx+4,by+9,17,8,'#dcc9ad',.93);
  }
  const start = effectiveMade ? y+.67 : y+(lying?.93:.91);
  pads(c,[x+.08,start,w-.16,y+d-start-.058],.66,.102,p.duvet);
  if(!effectiveMade) {
    poly(c,[project(x+.15,start,.78),project(x+.76,start+.19,.8),project(x+1.47,start+.02,.78),
      project(x+1.33,start+.29,.78),project(x+.62,start+.33,.78)],tint(p.duvet,1.24),'#f0d7b073',.7);
  }
  for(let i=1;i<=5;i++) {
    line(c,project(x+.13+i*.204,start+.12,.769),project(x+.18+i*.204,y+d-.12,.769),
      i%2?'#f6dab166':'#4c353986',.72);
  }
}

type DrawItem = { depth: number; paint: (c: Context) => void; };
type Layer = { x: number; y:number; canvas:HTMLCanvasElement; };
const rooms = new Map<number, { floor: HTMLCanvasElement; layers: DrawItem[] }>();
function cached(box:Box,h:number,paint:(c:Context)=>void): Layer {
  const points=[...top(box,0),...top(box,h)];
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x=Math.floor(Math.min(...xs))-35,y=Math.floor(Math.min(...ys))-32;
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(Math.max(...xs))-x+35;canvas.height=Math.ceil(Math.max(...ys))-y+35;
  const c=canvas.getContext('2d')!; c.translate(-x,-y); paint(c);
  return {x,y,canvas};
}
function roomArt(id: number) {
  const prior=rooms.get(id);if(prior) return prior;
  const p=palettes[id]!;
  const floorLayer=document.createElement('canvas'); floorLayer.width=W;floorLayer.height=H;
  architecture(floorLayer.getContext('2d')!,p,id);
  const layers:DrawItem[]=[];
  const piece=(box:Box,height:number,draw:(c:Context)=>void,at?:number)=>{
    const a=cached(box,height,draw);
    layers.push({depth:at ?? pointDepth(box[0]+box[2],box[1]+box[3]),paint:c=>c.drawImage(a.canvas,a.x,a.y)});
  };
  for (const [i,wall] of layout.walls.entries()) {
    piece(wall,1.05,c=>{
      const h=i>=4 ? 1.02 : .70;
      solid(c,wall,0,h,i===4||i===5?p.tile:p.wall);
      solid(c,wall,h,.045,'#e0c3a2');
    });
  }
  piece(f.bedside,1.2,c=>{shadow(c,f.bedside);solid(c,f.bedside,0,.52,p.case);lamp(c,2.44,.63,.54,p.light,.42);bookStack(c,2.54,.79,.53,[p.duvet,'#dec19c']);});
  piece(f.wardrobe,2.1,c=>{
    shadow(c,f.wardrobe);solid(c,f.wardrobe,0,1.85,p.case);
    front(c,3.33,1.71,.42,.12,1.63,tint(p.case,.83),'#b2a08e');
    line(c,project(3.55,1.72,.80),project(3.55,1.72,1.05),'#e0b782',2);
  });
  piece(f.shower,1.8,c=>{
    solid(c,f.shower,0,.11,'#e7e3cf');
    mat(c,[4.47,.31,.89,1.03],.12,'#bed2c8','#f4f4e1');
    front(c,4.42,1.42,.97,.11,1.65,'#c7e4dc5a','#6a8f8d');
    for(const xx of [4.42,5.37]) line(c,project(xx,1.43,.13),project(xx,1.43,1.75),'#8fb3a7',1.8);
    line(c,project(5.36,1.40,1.75),project(4.44,1.40,1.75),'#d7e9dd',1.2);
    line(c,project(4.62,.4,.7),project(4.62,.4,1.55),'#748884',2.25);
    const head=project(4.72,.46,1.54);oval(c,...head,5.8,2.7,'#c9d5c8');
  });
  piece(f.basin,1.6,c=>{
    solid(c,f.basin,0,.72,p.case);solid(c,[6.19,.19,.63,.85],.72,.09,'#f2eee0');
    const basin=project(6.51,.63,.83);oval(c,...basin,12,7,'#a5b7ad',.25);oval(c,basin[0],basin[1]-1,9,4,'#e9eee2',.22);
    front(c,6.27,.26,.45,1.11,.50,'#c0d0c8','#e6dbad');
    line(c,project(6.34,.33,.84),project(6.34,.33,1.01),'#728986',2);
  });
  piece(f.toilet,1.05,c=>{
    solid(c,[6.24,1.80,.49,.21],0,.70,'#ede7d7');
    solid(c,[6.31,1.99,.32,.31],0,.38,'#dad9cc');
    const bowl=project(6.47,2.15,.42);oval(c,...bowl,13,8,'#f3edda',.26);oval(c,bowl[0],bowl[1]-.35,8.8,5.1,'#acb8b0',.23);
  });
  piece(f.bathCabinet,1.25,c=>{
    solid(c,f.bathCabinet,0,.82,'#a2a488');
    front(c,4.35,2.94,.39,.18,.54,'#82917d','#d5cfb7');
    solid(c,[4.37,2.38,.34,.29],.82,.095,'#e4bc9b');
    solid(c,[4.38,2.41,.30,.33],.91,.068,'#f0dfc8');
  });
  piece(f.kitchen,1.7,c=>{
    shadow(c,f.kitchen);solid(c,f.kitchen,0,.91,p.case);
    solid(c,[7.26,.19,3.65,.77],.89,.12,'#d4c5ac');
    for(let i=0;i<6;i++) {
      const x=7.36+i*.56;
      front(c,x,.907,.50,.11,.73,tint(p.case,.90),'#d9d1ab88');
      line(c,project(x+.13,.962,.72),project(x+.30,.962,.72),'#d6b17e',1.4);
    }
    const basin=project(7.87,.53,1.02);oval(c,...basin,15,8.3,'#879b95',.31);oval(c,basin[0],basin[1]-1,12,5.2,'#b3c2b9',.27);
    line(c,project(7.65,.34,1.02),project(7.65,.34,1.28),'#697a72',2.1);
    mat(c,[8.61,.39,.58,.35],1.02,'#3e3a34','#d2ba92');
    for(const [x,y] of [[8.74,.47],[8.93,.62]]) {const u=project(x!,y!,1.025);oval(c,...u,5.4,3.1,'#776f60');}
    mat(c,[9.39,.38,.38,.34],1.025,'#c18f5d','#8b6038');
    vessel(c,9.92,.34,1.02,'#ae7757','#523b2e');
    solid(c,[10.29,.35,.40,.34],1.02,.37,id===3?'#896648':'#625c54');
    front(c,10.32,.706,.32,1.13,.14,'#282e2e');
    plant(c,7.42,.29,1.03,'#a67357',95,.28);
  });
  piece(f.fridge,1.85,c=>{
    shadow(c,f.fridge);solid(c,f.fridge,0,1.70,'#d9d9c8');
    front(c,11.09,1.12,.65,1.30,.31,'#ebe6d5','#9d9d84');
    front(c,11.09,1.12,.65,.1,1.16,'#dfdfcd','#a5a08c');
    line(c,project(11.25,1.13,1.06),project(11.25,1.13,1.24),'#796350',2);
  });
  piece(f.sofa,1.18,c=>{
    const [x,y,w,d]=f.sofa;
    shadow(c,f.sofa);legs(c,f.sofa,.20,'#634934');
    solid(c,f.sofa,.17,.22,p.sofa);pads(c,[x+.16,y+.23,w-.34,d-.26],.39,.15,p.sofa);
    pads(c,[x+.10,y+.05,w-.22,.24],.42,.58,p.sofa);
    for(const a of [x+.04,x+w-.21]) pads(c,[a,y+.25,.16,.68],.36,.34,p.sofa);
    pads(c,[x+.29,y+.27,.37,.25],.55,.18,p.rug);pads(c,[x+1.49,y+.27,.38,.24],.55,.13,'#dfc191');
  });
  piece(f.library,1.8,c=>{
    shadow(c,f.library);solid(c,f.library,0,1.54,id===3?'#936a46':p.case);
    for(let i=0;i<4+(id===3?1:0);i++) {
      const z=.13+i*.267;
      side(c,.723,4.84,1.04,z,.223,'#362f29','#c0a885');
      for(let j=0;j<(id===3?12:9);j++) {
        const d=id===3?.078:.104;
        const y=4.88+j*d;
        const tall=.11+(i*3+j)%5*.018;
        const tone=[p.rug,'#5b776f','#d3ac75','#bf9a89','#818456'][j%5]!;
        side(c,.73,y,d-.015,z+.01,tall,tone);
        if (j%3===0) side(c,.734,y+.007,d-.029,z+.12,.012,'#ead2a7');
      }
    }
  });
  piece(f.stereo,1.06,c=>{
    shadow(c,f.stereo);solid(c,f.stereo,0,.62,id===3?'#9c724c':p.case);
    if(id===3) {
      mat(c,[2.82,4.90,.51,.36],.63,'#302c29','#c69b6b');
      const [x,y]=project(3.03,5.07,.644);oval(c,x,y,10,5.1,'#15191a',.26);oval(c,x,y,3.8,2,'#c79668');
      bookStack(c,3.33,4.98,.65,['#c38264','#6e7775','#ac9b72']);
    } else {
      bookStack(c,2.87,5.08,.64,[p.duvet,p.rug,'#d5bb94']);lamp(c,3.4,5.05,.64,p.light,.35);
    }
  });
  piece(f.desk,1.8,c=>{
    const [x,y,w,d]=f.desk;
    shadow(c,f.desk);legs(c,f.desk,.72,'#665243');solid(c,f.desk,.72,.10,id===1?'#a8825c':'#b49371');
    if(id===1) {
      panel(c,4.62,6.38,1.03,.82,.45,'#2d4347');panel(c,5.51,6.37,1.03,.82,.45,'#2d414e');
      mat(c,[5.21,6.57,.79,.20],.83,'#3e4242','#e1b996');
      for(let j=0;j<3;j++) for(let k=0;k<11;k++) mat(c,[5.23+k*.065,6.589+j*.045,.048,.029],.833,'#a8a99e');
      const a=project(6.15,6.61,.89);c.strokeStyle='#343c3e';c.lineWidth=2.3;c.beginPath();c.arc(a[0],a[1],5,Math.PI,0);c.stroke();
      oval(c,a[0]-5,a[1],2,3.5,'#474749');oval(c,a[0]+5,a[1],2,3.5,'#474749');
    } else if(id===0) {
      solid(c,[4.61,6.19,1.07,.53],.82,.12,'#ede0c1');
      mat(c,[4.66,6.23,.97,.44],.947,'#ede4cf','#675f4f');
      for (let i=0;i<5;i++) line(c,project(4.76+i*.15,6.26,.951),project(4.80+i*.15,6.61,.951),'#6b8d8a',.8);
      for(let i=0;i<3;i++) solid(c,[5.78+i*.18,6.31,.14,.21],.82,.06,[p.tile,p.rug,'#d7bc99'][i]!);
      solid(c,[6.08,6.20,.21,.23],.82,.28,'#e4cfac');
      solid(c,[6.14,6.20,.093,.13],1.10,.18,'#cab995');
    } else if(id===2) {
      mat(c,[5.02,6.31,.72,.39],.83,'#343c42','#544456');
      mat(c,[5.07,6.36,.63,.29],.834,'#c29c9c');
      line(c,project(5.21,6.50,.84),project(5.62,6.47,.84),'#ede1b5',1.6);
      vessel(c,6.12,6.31,.83,'#ac6761','#806752');
    } else {
      bookStack(c,4.72,6.43,.83,['#ca9564','#e0c6a0','#909d87'],true);
      mat(c,[5.58,6.34,.43,.24],.83,'#ebd4a9','#9b6d4c');
    }
    lamp(c,6.32,6.29,.84,p.light,.48);
  });
  piece(f.deskChair,.99,c=>chair(c,f.deskChair,id===1?'#526f75':p.case));
  piece(f.studio,1.64,c=>{
    if(id===2){
      const [x,y]=f.studio;
      for(const d of [0,.48]) line(c,project(x+d,y+.55),project(x+.24,y+.28,1.55),'#9e7148',3);
      front(c,x+.04,y+.44,.54,.64,.65,'#ebd4b8','#987350');
      front(c,x+.07,y+.448,.48,.69,.52,'#bd8b88','#f0c099');
      front(c,x+.14,y+.452,.21,.75,.22,'#85917c');
    } else {
      shadow(c,f.studio);solid(c,f.studio,0,.62,p.case);
      plant(c,7.05,5.31,.64,'#b78161',99,.38);
    }
  });
  piece(f.table,.90,c=>{
    const [x,y,w,d]=f.table;
    shadow(c,f.table);legs(c,f.table,.72,'#795539');
    solid(c,f.table,.71,.12,'#b38659');
    mat(c,[x+.60,y+.065,.25,d-.13],.835,p.rug,'#e6c19a');
    vessel(c,x+.76,y+.33,.84,'#dbc3a7','#694b3b');
    if(id===1) chess(c,x+.08,y+.13,.84);
    if(id===3) bookStack(c,x+.21,y+.33,.84,[p.case,'#b78461']);
  });
  piece(f.tableChair,1.08,c=>chair(c,f.tableChair,p.rug));
  piece(f.sideChair,.99,c=>chair(c,f.sideChair,p.rug));
  piece(f.hall,1.95,c=>{
    shadow(c,f.hall);solid(c,f.hall,0,1.64,p.case);
    front(c,11.33,6.56,.40,.16,1.31,tint(p.case,.78),'#a89475');
    line(c,project(11.58,6.57,.91),project(11.58,6.57,1.11),'#e7c091',1.8);
  });
  const result={floor:floorLayer,layers};rooms.set(id,result);return result;
}

export type HomeActor = (x:number,y:number,pose:Pose,facing:Point,mix:number,prop?:'meal'|'cup')=>void;
const skies = new Map<number, HTMLCanvasElement>();
function homeSky(c:Context, daylight:number, snow:boolean) {
  const phase = daylight>.54?2:daylight>.10?1:0;
  const key = phase + (snow?3:0);
  let layer = skies.get(key);
  if(!layer){
    layer=document.createElement('canvas');layer.width=W;layer.height=H;
    sky(layer.getContext('2d')!,phase/2,snow);
    skies.set(key,layer);
  }
  c.drawImage(layer,0,0);
}

export const homeTargets: { where: Point; label: string; action: string }[] = [
  {where:[1.36,1.52],label:'Double bed',action:'tidy'}, {where:[5.05,1.18],label:'Shower enclosure',action:'shower'},
  {where:[6.47,1.04],label:'Bathroom mirror and basin',action:'teeth'}, {where:[3.58,1.45],label:'Wardrobe',action:'outfit'},
  {where:[10.55,1.06],label:'Coffee machine and kettle',action:'coffeeHome'}, {where:[9.3,1.11],label:'Kitchen worktop',action:'breakfast'},
  {where:[9.29,6.61],label:'Dining table',action:'dinner'}, {where:[5.50,6.99],label:'Workspace',action:'remote'},
  {where:[1.55,6.78],label:'Sofa and reading corner',action:'readHome'}, {where:[3.39,8.52],label:'Houseplant',action:'plants'},
];

export function apartmentFrame(
  c:Context, resident: Resident | undefined, owner:number, minute:number, visual:number, snow:boolean,
  actor:HomeActor, head:(x:number,y:number,angle:number)=>void,
) {
  const p=palettes[owner]!, room=roomArt(owner), h=resident?.home;
  const daytime=Math.min(1,Math.max(0,(minute-425)/150),Math.max(0,(1020-minute)/120));
  homeSky(c,daytime,snow);
  const floorShadow=top([-0.025,.18,12.15,9.21],-.22).map(([x,y])=>[x+13,y+20] as Point);
  poly(c,floorShadow,'#1c2a2b91');
  c.drawImage(room.floor,0,0);

  const items = room.layers.slice();
  const view=h && resident ? homeView(h,resident.task?.indoor,minute):null;
  const phase=view?.phase;
  const gettingIntoBed=phase?.destination==='bed' && phase.label==='Getting into bed';
  const bedProgress=gettingIntoBed ? 1-(view?.mix ?? 1) : view?.mix ?? 1;
  const privateBath=h ? visitingBathroom(h) || (view?.pose==='shower' && h.position[1]<3.45) : false;

  if (h && view) {
    items.push({depth:pointDepth(2.15,2.4),paint:ctx=>bed(ctx,p,owner,h,view.pose,bedProgress,head)});
  } else {
    const empty = { bedMade: true } as HomeState;
    items.push({depth:pointDepth(2.15,2.4),paint:ctx=>bed(ctx,p,owner,empty,'idle',1,head)});
  }

  for(const [name,[x,y,w]] of Object.entries(layout.doors)) {
    const open = h?.doors[name as keyof typeof layout.doors] ?? true;
    const alpha = name==='bath' && privateBath;
    items.push({depth:pointDepth(x+(open?.09:w),y+(open?-.02:0)),paint:ctx=>{
      if(open) solid(ctx,[x,y-w,.065,w],0,1.09,p.case);
      else {
        const height = alpha ? 1.94 : 1.13;
        solid(ctx,[x+.06,y-.045,w-.12,.085],0,height,alpha?'#91b0a7':p.case);
        if(alpha) {
          front(ctx,x+.13,y+.05,w-.26,.38,1.37,'#b4d2c8e8','#e0e6ce');
          const heat=(Math.sin(visual*1.1)+1)/2;
          for(let i=0;i<5;i++){
            const pt=project(x+.16+i*.18,y+.061,.92+i*.14+heat*.10);
            oval(ctx,...pt,10+i%2*4,4.6,`rgba(238,247,226,${view?.pose==='shower'?.19:.06})`,.19);
          }
        } else {
          front(ctx,x+.14,y+.047,w-.28,.19,.80,tint(p.case,1.15),'#c4b498');
        }
        const knob=project(x+w-.20,y+.064,.72);oval(ctx,...knob,2.65,2.5,'#e3bd80');
      }
    }});
  }
  items.push({depth:pointDepth(3.57,8.56),paint:ctx=>plant(ctx,3.43,8.30,0,'#a8714f',h?.plant??75,.74)});
  if(h?.monitor && owner===1){
    items.push({depth:pointDepth(6.43,6.87)+1,paint:ctx=>{
      for(const x of [4.67,5.56]) {
        front(ctx,x,6.399,.71,1.10,.32,'#7caca8','#a7c7bd');
        for(let i=0;i<5;i++) front(ctx,x+.07,6.403,.29+i%2*.18,1.15+i*.045,.015,i%2?'#e1e4b7':'#4e6d70');
      }
    }});
  }
  if(h?.art && owner===2) items.push({depth:pointDepth(7.43,5.70)+1,paint:ctx=>{
    for(let i=0;i<h.art;i++) {
      const [x,y]=project(6.87+i*.059,5.467,.83+i%3*.087);
      oval(ctx,x,y,4.8,1.9,['#d0a669','#795971','#e1b992'][i%3]!,-.65);
    }
  }});
  if(h?.clothesOnChair) items.push({depth:pointDepth(5.8,7.37)+1,paint:ctx=>{
    poly(ctx,[project(5.31,7.34,.92),project(5.58,7.34,.93),project(5.67,7.36,.49),project(5.37,7.38,.42)],p.duvet,'#f3d9b073',.7);
  }});
  if(h?.book) items.push({depth:pointDepth(3.75,5.37)+1,paint:ctx=>{
    mat(ctx,[3.17,5.17,.23,.20],.645,'#f2dcaf','#917657');line(ctx,project(3.28,5.17,.648),project(3.28,5.36,.648),'#7c654a');
  }});
  if(h && (h.cup || h.dishes)) items.push({depth:pointDepth(10.47,7.09)+1,paint:ctx=>{
    for(let i=0;i<h.dishes;i++){const pt=project(9.38-i*.21,6.71,.85);oval(ctx,...pt,10,5.4,'#e4d7b8',.22);oval(ctx,...pt,5.1,2.8,'#b1a78a',.24);}
    const carried=phase?.carry==='cup' && (view?.pose==='carry'||view?.pose==='sit');
    if(h.cup && !carried) {
      const at = h.cupAt==='desk'?[6.00,6.71,.84]:h.cupAt==='coffee'?[10.50,.75,1.03]:[9.53,6.50,.84];
      vessel(ctx,at[0]!,at[1]!,at[2]!,'#e7d4be',h.cup>1?'#704335':'#dbceb4');
    }
  }});
  if(view?.pose==='cook' && phase?.destination==='counter') items.push({depth:pointDepth(10.8,2.3),paint:ctx=>{
    const pt=project(8.86,.52,1.27);oval(ctx,...pt,11,5,'#434344');oval(ctx,pt[0]+1,pt[1]-1,7,3.3,'#c59563');
    for(let i=0;i<4;i++){const lift=(visual*18+i*6)%28;oval(ctx,pt[0]+Math.sin(visual+i)*4,pt[1]-lift,4.2+i*.67,2.3,'#fbe6cc45');}
  }});

  let marker: Point | undefined;
  if(view && !privateBath && view.pose!=='sleep') {
    const seated = phase?.destination ? seatLocations[phase.destination] : undefined;
    const seatedPose=!!seated && (seatPoses.includes(view.pose)||((view.pose==='phone'||view.pose==='draw') && ['desk','sofa','dining'].includes(phase!.destination)));
    const track=view.pose==='rise' ? 1-view.mix : view.pose==='sit' ? view.mix : 1;
    const bedEdge = Math.max(0, Math.min(1, (bedProgress-.32)/.68));
    const pos:Point=view.pose==='wake' ? [2.03+(view.point[0]-2.03)*bedEdge,1.43+(view.point[1]-1.43)*bedEdge]
      : seatedPose && seated ? [view.point[0]+(seated[0]-view.point[0])*track,view.point[1]+(seated[1]-view.point[1])*track] : view.point;
    marker=project(...pos);
    if(!(view.pose==='wake'&&bedProgress<.32)) {
      const stand = view.pose==='wake' ? 'rise' : view.pose;
      items.push({depth:pointDepth(...pos)+(seatedPose ? 9 : 0),paint:()=>actor(marker![0],marker![1],stand,view.facing,view.pose==='wake' ? bedEdge : view.mix,phase?.carry)});
    } else {
      marker=project(1.28,1.03,.72);
    }
  } else if(view?.pose==='sleep') marker=project(1.30,1.25,.78);
  else if(privateBath) marker=project(5.60,3.45,1.28);
  items.sort((a,b)=>a.depth-b.depth).forEach(item=>item.paint(c));
  if(daytime<.68){
    c.fillStyle=`rgba(31,53,79,${(1-daytime)*(h?.lights?.115:.22)})`;c.fillRect(0,0,W,H);
    if(h?.lights){
      const windows=[[2.45,.64,1.2],[9.33,.68,1.28],[5.60,6.46,1.10],[1.68,6.74,.81]];
      for(const pos of windows){const pt=project(pos[0]!,pos[1]!,pos[2]!);glow(c,...pt,92,'#ffb87825');}
    }
  }
  for(const [label,x,y] of [['BEDROOM',.32,2.96],['BATH',4.37,3.04],['KITCHEN',7.46,2.95],['ENTRY',10.71,8.88]] as const) {
    const pt=project(x,y,.025); c.font='600 8px ui-monospace, monospace';c.fillStyle='#ffefd5b0';c.fillText(label,...pt);
  }
  c.font='600 10px ui-monospace, monospace';c.fillStyle='#f0e2c9b3';
  c.fillText('POWIŚLE   /   APARTMENT 0'+(owner+1),32,48);
  return { marker, privacy: privateBath, pose:view?.pose };
}
