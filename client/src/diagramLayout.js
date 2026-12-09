// Pure layout for the flow block diagrams: nodes sit on a 4 x 3 grid (actor → agent → Okta →
// resource); every edge is a straight line clipped to the node borders, with its step badge and
// label centred on the line. Edges between the same two nodes share one line and stack their badges.
export const COLS = [62, 224, 386, 548];
export const ROWS = [56, 160, 264];
export const NW = 112;
export const NH = 52;
export const VIEW = { w: 620, h: 320 };
const GAP = 3;
const ITEM_H = 40;

// Where a ray from the centre of a box towards (dx, dy) leaves the box (plus a small gap).
function exitDistance(dx, dy) {
  const sx = dx === 0 ? Infinity : NW / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : NH / 2 / Math.abs(dy);
  return Math.min(sx, sy);
}

/**
 * spec = { nodes: [[id, label, sub, col, row, kind]], edges: [[from, to, step, label, opts?]] }
 * opts: { dashed, at } — `at` slides the badge along the line (0..1, default .5).
 */
export function layoutDiagram(spec) {
  const nodes = spec.nodes.map(([id, label, sub, c, r, kind]) => ({ id, label, sub, kind, x: COLS[c], y: ROWS[r] }));
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  const groups = new Map();
  for (const [from, to, step, label, opts = {}] of spec.edges) {
    if (!byId[from] || !byId[to]) throw new Error(`diagram edge uses unknown node: ${from} → ${to}`);
    const key = [from, to].sort().join('|');
    if (!groups.has(key)) groups.set(key, { from, to, items: [] });
    groups.get(key).items.push({ step, label, dashed: !!opts.dashed, at: opts.at });
  }

  const lines = [...groups.values()].map((g) => {
    const a = byId[g.from];
    const b = byId[g.to];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const sa = exitDistance(dx, dy) * len + GAP;
    const sb = exitDistance(dx, dy) * len + GAP;
    const x1 = a.x + ux * sa;
    const y1 = a.y + uy * sa;
    const x2 = b.x - ux * sb;
    const y2 = b.y - uy * sb;
    const at = g.items.find((i) => i.at != null)?.at ?? 0.5;
    const mx = x1 + (x2 - x1) * at;
    const my = y1 + (y2 - y1) * at;
    const n = g.items.length;
    // Label placement keeps text clear of the line: below a horizontal line, beside a vertical one, and
    // on the open side of a diagonal. Two badges on one line straddle it so nothing is drawn over it.
    const horizontal = Math.abs(dy) < 3;
    const vertical = Math.abs(dx) < 3;
    const diagSide = dx * dy < 0 ? 'right' : 'left';
    const items = g.items.map((it, i) => {
      let y = my;
      let side = horizontal ? 'below' : vertical ? 'right' : diagSide;
      if (n === 2) {
        y = my + (i === 0 ? -19 : 19);
        if (horizontal) side = i === 0 ? 'above' : 'below';
      } else if (n > 2) y = my + (i - (n - 1) / 2) * ITEM_H;
      return { ...it, x: mx, y, side: it.side || side };
    });
    return { from: g.from, to: g.to, x1, y1, x2, y2, dashed: g.items.every((i) => i.dashed), items };
  });
  return { nodes, lines };
}
