// The small glyph drawn beside a constraint in the sketch. Every constraint kind the solver accepts needs one:
// a kind missing from this map drew the word "undefined" on the sketch, which is worse than drawing nothing.
export const CON_LABELS: Record<string, string> = { h: 'H', v: 'V', par: '\u2225', perp: '\u22A5', eq: '=', fix: '\u2693', tanlc: 'T', tancc: 'T', conc: '\u25CE', eqr: '=', rad: 'R', tanla: 'T', aconc: '\u25CE', aeqr: '=', col: '\u2261', sym: '\u21D4', ang: '\u2220', pdist: '\u2194' };
/** The glyph for a constraint kind, or an empty string when the kind has none, so nothing is drawn. */
export const conLabel = (k: string): string => CON_LABELS[k] ?? '';
