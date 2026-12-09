import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHITECTURE } from './architecture.js';
import { flowSequence } from './flowSequence.js';
import { flowBlocks, POS } from './flowBlocks.js';
import { layoutDiagram } from './diagramLayout.js';

const ids = Object.keys(ARCHITECTURE).filter((id) => ARCHITECTURE[id].diagram);

test('every flow has a position for each party and no two boxes share a slot', () => {
  for (const id of ids) {
    assert.ok(POS[id], `${id} has positions`);
    const b = flowBlocks(id);
    const slots = new Set();
    for (const n of b.nodes) {
      assert.ok(POS[id][n.id], `${id}: ${n.id} placed`);
      const k = `${n.col},${n.row}`;
      assert.ok(!slots.has(k), `${id}: ${n.id} overlaps another box at ${k}`);
      slots.add(k);
    }
  }
});

test('every numbered step of the sequence is drawn on exactly one arrow', () => {
  const expand = (s) => {
    const [a, b] = s.split('–');
    if (!b) return [a];
    const out = [];
    for (let i = Number(a.slice(1)); i <= Number(b.slice(1)); i++) out.push(a[0] + i);
    return out;
  };
  for (const id of ids) {
    const want = flowSequence(id).rows.filter((r) => r.step).map((r) => r.step).sort();
    const got = flowBlocks(id).edges.flatMap((e) => e.items.flatMap((i) => (i.step ? expand(i.step) : []))).sort();
    assert.deepEqual(got, want, id);
  }
});

test('layout fits every diagram', () => {
  for (const id of ids) {
    const g = layoutDiagram(flowBlocks(id));
    assert.ok(g.w > 0 && g.h > 0 && g.lines.length > 0, id);
  }
});
