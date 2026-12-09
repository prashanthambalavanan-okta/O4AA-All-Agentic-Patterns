import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOWS } from './flows.js';
import { ARCHITECTURE } from './architecture.js';
import { DIAGRAMS } from './flowDiagrams.js';
import { layoutDiagram, COLS, ROWS, NW, NH } from './diagramLayout.js';

test('every flow has a diagram that lays out', () => {
  for (const id of Object.keys(FLOWS)) {
    assert.ok(DIAGRAMS[id], `${id} has a diagram`);
    const { nodes, lines } = layoutDiagram(DIAGRAMS[id]);
    assert.ok(nodes.length >= 4 && lines.length >= 3, id);
  }
});

test('diagram nodes are unique, on the grid, and never overlap', () => {
  for (const [id, spec] of Object.entries(DIAGRAMS)) {
    const ids = spec.nodes.map((n) => n[0]);
    assert.equal(new Set(ids).size, ids.length, `${id} duplicate node ids`);
    const slots = spec.nodes.map((n) => `${n[3]},${n[4]}`);
    assert.equal(new Set(slots).size, slots.length, `${id} two nodes share a slot`);
    for (const n of spec.nodes) assert.ok(COLS[n[3]] && ROWS[n[4]], `${id}/${n[0]} off grid`);
  }
});

test('every numbered edge refers to a real step of that flow', () => {
  for (const [id, spec] of Object.entries(DIAGRAMS)) {
    const known = (ARCHITECTURE[id]?.steps || []).map((s) => s.id);
    for (const [, , step] of spec.edges) {
      if (!step) continue;
      for (const s of step.split(/[–·,]/)) assert.ok(known.includes(s.trim()), `${id}: unknown step ${s}`);
    }
  }
});

test('no straight edge passes through a third node', () => {
  for (const [id, spec] of Object.entries(DIAGRAMS)) {
    const { nodes, lines } = layoutDiagram(spec);
    for (const l of lines) {
      for (const n of nodes) {
        if (n.id === l.from || n.id === l.to) continue;
        for (let t = 0; t <= 1; t += 0.02) {
          const x = l.x1 + (l.x2 - l.x1) * t;
          const y = l.y1 + (l.y2 - l.y1) * t;
          assert.ok(!(Math.abs(x - n.x) < NW / 2 && Math.abs(y - n.y) < NH / 2), `${id}: ${l.from}→${l.to} crosses ${n.id}`);
        }
      }
    }
  }
});
