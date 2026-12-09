// System card definitions: single source for demo mode and the card migration (scripts/card-assets.mjs).
// Backgrounds are drawn by scripts/card-assets.mjs; text (title, name, message) is laid on top per person.
import type { CardLayout, CardPhotoSlot, CardTextBox } from './svg.ts';
import type { Tone } from '../templates/render.ts';

/** month: Jalali month (1-12) of a month card, offered for birthdays in that month. */
export type SystemCard = { name: string; legacy?: string; file: string; width: number; height: number; tone: Tone; month?: number; layout: CardLayout };

type Text = { title: string; name: string; message: string };

/** Headline, name and age numerals use the Lalezar display face (one weight); messages stay in Vazirmatn. */
const D = { font: 'Lalezar', weight: 400 } as const;

/** Centered headline, name (shrinks to one line) and message (shrinks to `lines`); y = baselines. */
function layout(ys: { title: number; name: number; message: number }, c: Text, o: { lines?: number; nameWidth?: number; msgWidth?: number; nameSize?: number; photo?: CardPhotoSlot } = {}, extra: CardTextBox[] = []): CardLayout {
  const x = 540;
  return {
    photo: o.photo,
    text: [
      ...extra,
      { bind: 'title', x, y: ys.title, size: 62, color: c.title, ...D, align: 'center', flank: true },
      { bind: 'name', x, y: ys.name, size: o.nameSize ?? 124, color: c.name, ...D, align: 'center', maxWidth: o.nameWidth ?? 800, lines: 1 },
      { bind: 'message', x, y: ys.message + 6, size: 44, color: c.message, weight: 400, align: 'center', maxWidth: o.msgWidth ?? 760, lines: o.lines ?? 5 },
    ],
  };
}

/** A huge age numeral drawn behind the text (skipped when the age is unknown). */
const bigAge = (y: number, color: string, size = 400, dx = 0): CardTextBox => ({ bind: 'age', x: 540 + dx, y, size, color, ...D, align: 'center' });

export const SYSTEM_CARDS: SystemCard[] = [
  { name: 'شمسه', file: 'shamseh.png', width: 1080, height: 1350, tone: 'formal', layout: layout({ title: 720, name: 850, message: 945 }, { title: '#e2bf68', name: '#f8efd8', message: '#c9d6f0' }, { photo: { x: 540, y: 370, r: 118, ring: '#d9b45a' } }) },
  { name: 'اداری', file: 'executive-v2.png', width: 1080, height: 1350, tone: 'formal', layout: layout({ title: 680, name: 810, message: 900 }, { title: '#a07a2c', name: '#1d2228', message: '#4a4f55' }, { nameSize: 116, photo: { x: 540, y: 300, r: 150, ring: '#b8913a', hideAge: true } }, [bigAge(392, '#d9b45a', 250)]) },
  { name: 'کاشی فیروزه', file: 'kashi.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 560, name: 690, message: 785 }, { title: '#0e7490', name: '#13253f', message: '#33475b' }, { nameSize: 112, nameWidth: 600, msgWidth: 600, lines: 6, photo: { x: 540, y: 410, r: 95, ring: '#d4a24c' } }) },
  { name: 'کاغذبری', file: 'paper-cut.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 950, name: 1070, message: 1150 }, { title: '#f6b45a', name: '#fbeee0', message: '#ecc9b6' }, { nameSize: 116, lines: 3, photo: { x: 540, y: 330, r: 150, ring: '#f6e3c4' } }) },
  { name: 'آتش‌بازی', file: 'fireworks.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 800, name: 925, message: 1010 }, { title: '#ff8fb1', name: '#ffd27a', message: '#d4daf5' }, { lines: 3, photo: { x: 540, y: 420, r: 150, ring: '#ffd27a' } }) },
  { name: 'ریسو', file: 'riso.png', width: 1080, height: 1350, tone: 'funny', layout: layout({ title: 170, name: 1010, message: 1095 }, { title: '#2f55d4', name: '#1b1b1b', message: '#3a3a3a' }, { nameSize: 120, lines: 4, photo: { x: 540, y: 590, r: 240, ring: '#2f55d4' } }, [bigAge(752, '#2f55d4', 380, 12), bigAge(740, '#ff5ea8', 380)]) },
  { name: 'ممفیس', file: 'memphis.png', width: 1080, height: 1350, tone: 'funny', layout: layout({ title: 690, name: 815, message: 905 }, { title: '#e8336f', name: '#111111', message: '#222222' }, { nameSize: 116, nameWidth: 720, msgWidth: 700, photo: { x: 540, y: 330, r: 150, ring: '#111111' } }) },
  { name: 'گل و مرغ', file: 'gol-o-morgh.png', width: 1080, height: 1350, tone: 'romantic', layout: layout({ title: 540, name: 660, message: 750 }, { title: '#e9b67a', name: '#fff3e6', message: '#eab6ad' }, { lines: 4, msgWidth: 720, photo: { x: 540, y: 330, r: 130, ring: '#e9b67a' } }) },
  { name: 'تک‌خط', file: 'one-line.png', width: 1080, height: 1350, tone: 'romantic', layout: layout({ title: 760, name: 885, message: 975 }, { title: '#c8102e', name: '#2a1215', message: '#6b4a4c' }, { photo: { x: 540, y: 400, r: 100, ring: '#c8102e' } }) },
  { name: 'کیک', file: 'cake.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 835, name: 960, message: 1050 }, { title: '#d94f70', name: '#3b2a2a', message: '#6b5555' }, { photo: { x: 540, y: 440, r: 190, ring: '#e5566f' } }, [{ bind: 'age', x: 880, y: 300, size: 76, color: '#fffaf2', ...D, align: 'center', badge: '#e5566f' }]) },
  { name: 'انار', file: 'pomegranate.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 830, name: 955, message: 1045 }, { title: '#e9c46a', name: '#fdf3e3', message: '#cfe3df' }, { lines: 3, photo: { x: 540, y: 420, r: 160, ring: '#e9c46a' } }) },
  { name: 'حیاط', file: 'courtyard.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 565, name: 685, message: 770 }, { title: '#1f6f8b', name: '#1d2b2a', message: '#3d524f' }, { nameSize: 116, lines: 3, photo: { x: 540, y: 290, r: 125, ring: '#1f6f8b' } }) },
  { name: 'ترمه', file: 'termeh.png', width: 1080, height: 1350, tone: 'formal', layout: layout({ title: 530, name: 660, message: 755 }, { title: '#7a1424', name: '#2a0f14', message: '#5b3a3a' }, { nameSize: 112, nameWidth: 660, msgWidth: 640, lines: 6, photo: { x: 540, y: 290, r: 110, ring: '#d6a648' } }) },
  { name: 'رترو', file: 'retro.png', width: 1080, height: 1350, tone: 'funny', layout: layout({ title: 230, name: 360, message: 450 }, { title: '#c8501f', name: '#5b2a16', message: '#6e3b22' }, { nameWidth: 760, msgWidth: 760, photo: { x: 540, y: 1190, r: 130, ring: '#5b2a16' } }) },
  { name: 'نامه', file: 'envelope.png', width: 1080, height: 1350, tone: 'romantic', layout: layout({ title: 480, name: 605, message: 690 }, { title: '#b6413a', name: '#3a2416', message: '#6b5040' }, { nameWidth: 640, msgWidth: 620, lines: 3, photo: { x: 540, y: 310, r: 90, ring: '#b6413a' } }) },
  { name: 'طلایی', file: 'gold.png', width: 1080, height: 1350, tone: 'formal', layout: layout({ title: 770, name: 895, message: 985 }, { title: '#e2bf68', name: '#f8efd8', message: '#cfc6b0' }, { lines: 4, msgWidth: 680, photo: { x: 540, y: 380, r: 150, ring: '#c9993d', hideAge: true } }, [bigAge(476, '#e2bf68', 260)]) },
  { name: 'بادکنک', file: 'balloons.png', width: 1080, height: 1350, tone: 'friendly', layout: layout({ title: 840, name: 965, message: 1050 }, { title: '#e5566f', name: '#3b2a2a', message: '#6b5555' }, { lines: 3, photo: { x: 540, y: 370, r: 150, ring: '#f3c6cf', hideAge: true } }, [bigAge(455, '#e5566f', 230)]) },
];

const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const FILES = ['farvardin', 'ordibehesht', 'khordad', 'tir', 'mordad', 'shahrivar', 'mehr', 'aban', 'azar', 'dey', 'bahman', 'esfand'];
// [label, title, name, message, photo ring] per month, matched to each card's band color.
const MONTH_COLORS: [string, string, string, string, string][] = [
  ['#e9b8c8', '#ffd1dc', '#fffaf0', '#d7ead9', '#e9b8c8'],
  ['#e8b7d3', '#f6c9e2', '#fff7fb', '#e2d3ec', '#e8b7d3'],
  ['#f2b07a', '#ffd2a6', '#fff6ee', '#f6d5d0', '#f2b07a'],
  ['#ffd76a', '#ffe08a', '#ffffff', '#d5ebf8', '#ffd76a'],
  ['#fff1c4', '#ffe38a', '#fffaf0', '#fbe6c8', '#7a4a12'],
  ['#c9a6d6', '#e3c8ee', '#fff8ff', '#e0d0e8', '#c9a6d6'],
  ['#e8a04a', '#f6c27a', '#fff4e6', '#f1d6c2', '#e8a04a'],
  ['#f2b33d', '#f7cc6a', '#ffffff', '#d3e0e8', '#f2b33d'],
  ['#b8541a', '#c0392b', '#2c1a26', '#5a4048', '#e8a04a'],
  ['#4a6a96', '#2f4a75', '#1c2c48', '#4a5a70', '#9fb8d6'],
  ['#f2a03a', '#ffb85a', '#fff4e0', '#cfd8ec', '#f2a03a'],
  ['#c9b6e8', '#e3d6ff', '#ffffff', '#d8e2f2', '#c9b6e8'],
];

// Where each month's photo goes, so it never hides the scene's centrepiece: in the Haft-sin mirror, the sun or
// the moon, the vine wreath, or open sky. [x, y, r]
const MONTH_PHOTO: [number, number, number][] = [
  [540, 376, 68], [250, 220, 105], [880, 170, 82], [190, 160, 80], [860, 150, 86], [540, 292, 86],
  [250, 245, 100], [540, 360, 96], [860, 150, 82], [830, 175, 88], [235, 225, 100], [540, 118, 60],
];

const BANDS =['#2f6b45', '#5b3a75', '#a8293e', '#1b6fa8', '#b8671a', '#4b2a5c', '#7c3518', '#2e4a5c', '#f4e3c6', '#eef2f6', '#1b2645', '#34558a'];

SYSTEM_CARDS.push(...MONTHS.map((m, i): SystemCard => {
  const [label, title, name, message, ring] = MONTH_COLORS[i];
  return {
    name: `ماه ${m}`, file: `m${String(i + 1).padStart(2, '0')}-${FILES[i]}.png`, width: 1080, height: 1350, tone: 'friendly', month: i + 1,
    layout: layout({ title: 880, name: 1005, message: 1090 }, { title, name, message }, { lines: 4, photo: { x: MONTH_PHOTO[i][0], y: MONTH_PHOTO[i][1], r: MONTH_PHOTO[i][2], ring } },
      [{ bind: 'custom', text: `متولد ${m}`, x: 540, y: 805, size: 36, color: label, weight: 700, align: 'center' },
       { bind: 'age', x: 900, y: 718, size: 78, color: BANDS[i], ...D, align: 'center', badge: label }]),
  };
}));
