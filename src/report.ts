import { highlight, people } from './world.ts';
import type { Day, PersonId } from './world.ts';

export function narrative(day: Day) {
  const shared = day.events.findLast(e => e.weight >= 4 && e.cast.length > 1);
  const own = day.events.findLast(e => e.weight >= 5 && e.cast.length === 1 && !shared?.cast.includes(e.cast[0]!));
  return [shared?.detail ?? day.events.findLast(e => e.weight >= 3)?.detail, own?.detail].filter(Boolean).join(' ') ||
    'The city settles into the quiet after midnight.';
}

export function reportSnapshot(day: Day) {
  return Object.freeze({
    story: narrative(day),
    residents: Object.freeze(day.people.map(person => {
      const best = highlight(day, person.id);
      return Object.freeze({
        id: person.id,
        highlight: best ? Object.freeze({ title: best.title, detail: best.detail }) : undefined,
        goals: Number(person.work >= people[person.id].target) + Number(person.goal),
        stats: Object.freeze({ ...person.stats }),
      });
    })),
  });
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, line: number, max = 4) {
  const lines: string[] = [];
  let row = '';
  for (const word of text.split(/\s+/)) {
    const next = row ? row + ' ' + word : word;
    if (row && c.measureText(next).width > w) {
      lines.push(row);
      row = word;
    } else row = next;
  }
  if (row) lines.push(row);
  lines.slice(0, max).forEach((value, i) => c.fillText(value + (i === max - 1 && lines.length > max ? '…' : ''), x, y + i * line));
}

export async function downloadReport(report: ReturnType<typeof reportSnapshot>, imageUrl: string,
    paintPortrait: (canvas: HTMLCanvasElement, id: PersonId) => void) {
  const photo = new Image();
  photo.src = imageUrl;
  await photo.decode();
  const card = document.createElement('canvas');
  card.width = 1600; card.height = 1200;
  const c = card.getContext('2d')!;
  c.fillStyle = '#f6f1e7'; c.fillRect(0, 0, 1600, 1200);
  c.drawImage(photo, 0, photo.height * 0.13, photo.width, photo.height * 0.63, 795, 0, 805, 440);
  c.fillStyle = '#233b34'; c.fillRect(0, 0, 795, 440);
  c.fillStyle = '#efc29c'; c.font = '22px system-ui'; c.fillText('WARSAW  /  16 DECEMBER 2026', 65, 77);
  c.fillStyle = '#f9eee2'; c.font = '75px Georgia'; c.fillText('Meanwhile,', 65, 168);
  c.font = 'italic 62px Georgia'; c.fillText('that Wednesday…', 65, 246);
  c.font = '24px system-ui'; wrap(c, report.story, 68, 308, 650, 34, 3);
  for (const p of report.residents) {
    const col = p.id % 2, row = Math.floor(p.id / 2);
    const x = 68 + col * 760, y = 494 + row * 319;
    const d = people[p.id];
    c.fillStyle = '#e0d9c9'; c.fillRect(x, y, 704, 1);
    const portrait = document.createElement('canvas'); portrait.width = portrait.height = 116;
    paintPortrait(portrait, p.id); c.drawImage(portrait, x, y + 22, 79, 79);
    c.fillStyle = '#243b35'; c.font = '44px Georgia'; c.fillText(d.name, x + 101, y + 61);
    c.fillStyle = '#65564b'; c.font = '21px system-ui'; c.fillText(d.role, x + 104, y + 91);
    const best = p.highlight;
    c.fillStyle = d.color; c.font = '27px Georgia'; c.fillText(best?.title ?? 'A quiet day', x, y + 147);
    c.fillStyle = '#243b35'; c.font = '22px system-ui';
    wrap(c, best?.detail ?? 'A day of familiar routines.', x, y + 187, 664, 28, 2);
    c.font = '19px system-ui';
    c.fillText(`Goals ${p.goals}/2  ·  ${p.stats.spent} zł spent  ·  ${p.stats.coffees} coffees  ·  ${p.stats.books} reads  ·  ${p.stats.chess} chess`, x, y + 248);
    c.fillText(`${p.stats.work}m working  ·  ${p.stats.company}m together`, x, y + 279);
  }
  c.fillStyle = '#614f45'; c.font = '18px system-ui'; c.fillText('MEANWHILE, ON A WEDNESDAY  ·  ADVENT OF AI SLOP', 68, 1167);
  const blob = await new Promise<Blob | null>(resolve => card.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The illustrated summary could not be encoded.');
  const url = URL.createObjectURL(blob);
  try {
    const file = document.createElement('a');
    file.download = 'meanwhile-that-wednesday.png';
    file.href = url;
    file.click();
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1200); }
}

export function createReportExport(download: (report: ReturnType<typeof reportSnapshot>) => Promise<void>) {
  let sequence = 0;
  return {
    reset() { sequence++; },
    async run(day: Day, status: (state: 'working' | 'finished' | 'failed') => void) {
      const request = ++sequence;
      status('working');
      try {
        const snapshot = reportSnapshot(day);
        await download(snapshot);
        if (request === sequence) status('finished');
      } catch {
        if (request === sequence) status('failed');
      }
    },
  };
}
