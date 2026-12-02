import { Entity } from './geometry';
// Text for the sketch, two ways: a 5x7 pixel font (textRects, the first version) and a single-stroke font
// (textShapes, used by the Text button): real letterforms with diagonals, one closed outline per stroke.
// Block text: a 5x7 pixel font. Each row run of lit pixels becomes one closed rectangle,
// so the letters are real closed profiles (extrudable). This is NOT a TrueType font and has no curves.
const G: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'], X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'], Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'], '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
export type TextRect = { x0: number; y0: number; x1: number; y1: number };
/** Rectangles for the text, lower-left of the first letter at (x, y), letter height h mm (7 pixels). Letters are upper-cased. Throws on unsupported characters, empty text, or h <= 0. */
export function textRects(text: string, x: number, y: number, h: number): TextRect[] {
  const t = text.toUpperCase(); if (!t.length) throw new Error('Text: type some text first.'); if (t.length > 40) throw new Error('Text: at most 40 characters.');
  if (!(h > 0) || h > 1e5) throw new Error('Text: the letter height must be greater than 0.');
  const bad = [...t].find((c) => !G[c]); if (bad !== undefined) throw new Error(`Text: the block font has no "${bad}". Use A-Z, 0-9, space, "-" and ".". Nothing was added.`);
  const px = h / 7, out: TextRect[] = [];
  [...t].forEach((c, ci) => { const g = G[c]; const ox = x + ci * 6 * px;
    g.forEach((row, ri) => { const yTop = y + (7 - ri) * px; let s = -1;
      for (let k = 0; k <= 5; k++) { const on = k < 5 && row[k] === '1'; if (on && s < 0) s = k; if (!on && s >= 0) { out.push({ x0: ox + s * px, x1: ox + k * px, y0: yTop - px, y1: yTop }); s = -1; } } }); });
  return out;
}


/** Strokes of each glyph on a 4 wide, 6 tall grid, as flat x,y pairs. y = 0 is the baseline. */
const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2, 4, 2]],
  B: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [3, 3, 4, 2, 4, 1, 3, 0, 0, 0]],
  C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]],
  D: [[0, 0, 0, 6, 2.5, 6, 4, 4.5, 4, 1.5, 2.5, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]],
  F: [[4, 6, 0, 6, 0, 0], [0, 3, 3, 3]],
  G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2.5, 3]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[2, 0, 2, 6]],
  J: [[4, 6, 4, 1, 3, 0, 1, 0, 0, 1]],
  K: [[0, 0, 0, 6], [4, 6, 0, 2], [1.3, 3.3, 4, 0]],
  L: [[0, 6, 0, 0, 4, 0]],
  M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]],
  N: [[0, 0, 0, 6, 4, 0, 4, 6]],
  O: [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0]],
  P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 3.5, 3, 2.5, 0, 2.5]],
  Q: [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0], [2.5, 1.5, 4, -0.5]],
  R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 3.5, 3, 2.5, 0, 2.5], [2, 2.5, 4, 0]],
  S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]],
  W: [[0, 6, 1, 0, 2, 3.5, 3, 0, 4, 6]],
  X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
  Z: [[0, 6, 4, 6, 0, 0, 4, 0]],
  '0': [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0], [1, 1, 3, 5]],
  '1': [[1, 5, 2, 6, 2, 0], [1, 0, 3, 0]],
  '2': [[0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 0, 0, 4, 0]],
  '3': [[0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 3, 3, 1.5, 3], [3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  '4': [[3, 0, 3, 6, 0, 2, 4, 2]],
  '5': [[4, 6, 0, 6, 0, 3.5, 3, 3.5, 4, 2.5, 4, 1, 3, 0, 1, 0, 0, 1]],
  '6': [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 3, 3, 0, 3]],
  '7': [[0, 6, 4, 6, 1.5, 0]],
  '8': [[1, 3, 0, 4, 0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 3, 3, 1, 3, 0, 2, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 3, 3]],
  '9': [[0, 1, 1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 4, 3]],
  '.': [[1.9, 0, 2.1, 0]],
  ',': [[2, 0.6, 1.3, -1.2]],
  '-': [[1, 3, 3, 3]],
  '/': [[0, 0, 4, 6]],
  '(': [[3, 6, 2, 5, 2, 1, 3, 0]],
  ')': [[1, 6, 2, 5, 2, 1, 1, 0]],
  '+': [[2, 1.5, 2, 4.5], [0.5, 3, 3.5, 3]],
};

export type TextOpts = { height: number; stroke?: number; at?: { x: number; y: number } };

/** Closed outline of one stroke segment, half width h, plus the entity for it. */
const quad = (p: number[], q: number[], h: number, ox: number, oy: number, s: number): Entity => {
  const dx = (q[0] - p[0]) * s, dy = (q[1] - p[1]) * s, len = Math.hypot(dx, dy);
  if (!(len > 1e-9)) return null as unknown as Entity;
  const nx = (-dy / len) * h, ny = (dx / len) * h;
  const a = { x: ox + p[0] * s + nx, y: oy + p[1] * s + ny }, b = { x: ox + q[0] * s + nx, y: oy + q[1] * s + ny };
  const c = { x: ox + q[0] * s - nx, y: oy + q[1] * s - ny }, d = { x: ox + p[0] * s - nx, y: oy + p[1] * s - ny };
  return { t: 'poly', pts: [a, b, c, d], segs: [{ a, b }, { a: b, b: c }, { a: c, b: d }, { a: d, b: a }] };
};
const square = (x: number, y: number, h: number): Entity => {
  const p1 = { x: x - h, y: y - h }, p2 = { x: x + h, y: y - h }, p3 = { x: x + h, y: y + h }, p4 = { x: x - h, y: y + h };
  return { t: 'poly', pts: [p1, p2, p3, p4], segs: [{ a: p1, b: p2 }, { a: p2, b: p3 }, { a: p3, b: p4 }, { a: p4, b: p1 }] };
};

/** The text as closed sketch shapes: one quad per stroke segment and a square at every corner. */
export function textShapes(text: string, opts: TextOpts): Entity[] {
  const h = opts.height, s = h / 6, w = opts.stroke ?? Math.max(0.35, h * 0.16), ox = opts.at?.x ?? 0, oy = opts.at?.y ?? 0;
  if (!(h > 0) || !isFinite(h) || h > 1000) throw new Error('Text: the height must be a number between 0 and 1000 mm.');
  if (!(w > 0) || !isFinite(w)) throw new Error('Text: the stroke width must be a number greater than 0.');
  if (w > 2.5 * s) throw new Error('Text: the stroke width is too large for this height (at most about 40% of the height).');
  const out: Entity[] = [];
  let pen = ox;
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') { pen += 6 * s; continue; }
    const g = STROKES[ch];
    if (!g) throw new Error(`Text: the character "${ch}" is not in the built-in alphabet (A-Z, 0-9, . , - / ( ) + and space).`);
    for (const st of g) {
      for (let i = 0; i + 3 < st.length; i += 2) {
        const q = quad([st[i], st[i + 1]], [st[i + 2], st[i + 3]], w / 2, pen, oy, s);
        if (q) out.push(q);
      }
      for (let i = 2; i + 3 < st.length; i += 2) out.push(square(pen + st[i] * s, oy + st[i + 1] * s, w / 2));
    }
    pen += 6 * s;
  }
  if (!out.length) throw new Error('Text: type at least one letter.');
  return out;
}
