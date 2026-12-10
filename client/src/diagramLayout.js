// Geometry for the flow block diagram: grid slots → pixels, arrows clipped to box edges,
// and badge/label placement along each arrow.
export const NW = 116;   // node width
export const NH = 50;    // node height
const DX = 182;          // column pitch
const DY = 112;          // row pitch
const M = 64;            // outer margin (to node centre)
const GAP = 4;           // space between arrow tip and box

const cx = (col) => M + col * DX;
const cy = (row) => 40 + row * DY;

// Point where the ray from the centre of a box towards (dx, dy) leaves the box.
function exit(x, y, dx, dy) {
  const hw = NW / 2 + GAP;
  const hh = NH / 2 + GAP;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return [x + dx * t, y + dy * t];
}

export function layoutDiagram(spec) {
  const nodes = spec.nodes.map((n) => ({ ...n, x: cx(n.col), y: cy(n.row) }));
  const at = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const pairKey = (a, b) => [a, b].sort().join('|');
  const both = new Set(spec.edges.map((e) => `${e.from}>${e.to}`));

  const lines = spec.edges.map((e) => {
    const a = at[e.from];
    const b = at[e.to];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    // Arrows both ways between the same pair are drawn side by side.
    const twin = both.has(`${e.to}>${e.from}`);
    const sign = e.from < e.to ? 1 : -1;
    // Arrows both ways between one pair: the forward one stays straight, the reverse one bows out.
    const bow = twin && sign < 0 ? 90 : 0;
    const [x1, y1] = exit(a.x, a.y, dx, dy);
    const [x2, y2] = exit(b.x, b.y, -dx, -dy);
    dx = x2 - x1;
    dy = y2 - y1;
    const horizontal = Math.abs(dy) < 1;
    const vertical = Math.abs(dx) < 1;
    let side = horizontal ? 'below' : vertical ? (a.col > 0 ? 'left' : 'right') : dx * dy < 0 ? 'right' : 'left';
    // The second of two side-by-side arrows labels the other side.
    if (bow) side = { left: 'right', right: 'left', below: 'above' }[side];
    const px = (-dy / len) * bow;
    const py = (dx / len) * bow;
    const ctrl = bow ? { x: (x1 + x2) / 2 + px, y: (y1 + y2) / 2 + py } : null;
    const n = e.items.length;
    const items = e.items.map((it, i) => {
      // Spread several items along the arrow; a single one sits in the middle.
      const t = n === 1 ? 0.5 : 0.3 + (0.4 * i) / (n - 1);
      const x = bow ? (1 - t) ** 2 * x1 + 2 * (1 - t) * t * ctrl.x + t * t * x2 : x1 + dx * t;
      const y = bow ? (1 - t) ** 2 * y1 + 2 * (1 - t) * t * ctrl.y + t * t * y2 : y1 + dy * t;
      return { ...it, x, y, side, short: horizontal && Math.abs(dx) < 90 };
    });
    return { key: `${e.from}>${e.to}`, pair: pairKey(e.from, e.to), x1, y1, x2, y2, ctrl, dashed: e.dashed, login: e.login, items };
  });

  const maxCol = Math.max(...nodes.map((n) => n.col));
  const maxRow = Math.max(...nodes.map((n) => n.row));
  return { nodes, lines, w: cx(maxCol) + M, h: cy(maxRow) + 40 };
}
