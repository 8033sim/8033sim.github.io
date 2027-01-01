// Points of Charged Up: what lies in the grids, what stands on the charge station, and the ranking points. Only numbers, no physics. All of it: manual 6.4, tables 6-1 and 6-2.
export const MATCH = 150, AUTO = 15, END = 30; // seconds: the match, the autonomous period, the end game
export const ROW = [2, 3, 5], EARLY = 1, LINK = 5, CHARGED = 3, MOBILITY = 3, PARK = 2; // EARLY: one more point for a node that was filled in auto
export const DOCK = { auto: 8, end: 6 }, ENGAGE = { auto: 12, end: 10 };
export const NEED = { links: 6, less: 5, coop: 3, station: 26 }; // what the ranking points need. less: links when both alliances filled 3 places of their co-op grid
export const COOP = 1; // the grid in the middle

/** Can this piece score here? A cone does not count on a cube shelf, a cube not on a pole. */
export const counts = (node, piece) => node === 'hybrid' || node === piece;
/** Where the links of one row start (9 x filled or not). From one end on, each link as early as it goes: no other way gives more. */
export function links(row) { const out = []; for (let i = 0; i + 2 < row.length; i++) if (row[i] && row[i + 1] && row[i + 2]) out.push(i), i += 2; return out; }
/** The grids of one alliance. n: pieces that count in each of the 27 nodes (row * 9 + col). early: was the node filled in auto? */
export function grids(n, early = []) {
  const out = { points: 0, filled: 0, early: 0, links: [], charged: 0, coop: 0, full: false };
  n.forEach((c, i) => { if (!c) return; const row = Math.floor(i / 9), col = i % 9; out.filled++; out.points += ROW[row]; if (early[i]) out.early++, out.points += EARLY; if (Math.floor(col / 3) === COOP) out.coop++; });
  for (let row = 0; row < 3; row++) for (const col of links(Array.from(n).slice(row * 9, row * 9 + 9))) out.links.push({ row, col });
  out.full = out.filled === 27; if (out.full) out.charged = n.reduce((s, c) => s + (c > 1 ? 1 : 0), 0); // more pieces in a node only count when every node has one
  out.points += out.links.length * LINK + out.charged * CHARGED; return out;
}
/** The robots of one alliance at its charge station: { on: touches it, docked: touches nothing else, home: the bumpers are completely in the community }. Gives the points of each robot, and what belongs to the charge station. In auto only one robot counts, and nobody parks. */
export function station(robots, level, auto = false) {
  const engaged = level && robots.some(r => r.docked) && robots.every(r => !r.on || r.docked), worth = (engaged ? ENGAGE : DOCK)[auto ? 'auto' : 'end']; let free = auto ? 1 : robots.length, total = 0;
  const each = robots.map(r => { if (r.docked) { if (free-- <= 0) return 0; total += worth; return worth; } return r.home && !auto ? PARK : 0; });
  return { each, total, engaged };
}
/** Did both alliances put 3 pieces in their co-op grids? */
export const coop = (blue, red) => blue.coop >= NEED.coop && red.coop >= NEED.coop;
/** Ranking points of one alliance. links: how many. together: coop(). charge: points from the charge station, auto and end game. mine, other: all points of the match. */
export function ranking({ links, together, charge, mine, other }) {
  const out = { links: links >= (together ? NEED.less : NEED.links) ? 1 : 0, station: charge >= NEED.station ? 1 : 0, result: mine > other ? 2 : mine === other ? 1 : 0 };
  return { ...out, total: out.links + out.station + out.result };
}
