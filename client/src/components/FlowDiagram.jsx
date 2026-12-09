import React, { useMemo } from 'react';
import { DIAGRAMS } from '../flowDiagrams.js';
import { layoutDiagram, NW, NH, VIEW } from '../diagramLayout.js';
import { flowSteps } from '../taxonomy.js';

const LEGEND = [
  ['actor', 'Who starts it'],
  ['agent', 'Agent'],
  ['okta', 'Okta'],
  ['res', 'Your resource'],
  ['tp', 'Third party'],
];

function Node({ n }) {
  return (
    <g className={`dg-node dg-${n.kind}`} transform={`translate(${n.x - NW / 2} ${n.y - NH / 2})`}>
      <rect width={NW} height={NH} rx="10" />
      <text x={NW / 2} y={n.sub ? 21 : 30} textAnchor="middle" className="dg-label">{n.label}</text>
      {n.sub && <text x={NW / 2} y={38} textAnchor="middle" className="dg-sub">{n.sub}</text>}
    </g>
  );
}

function Item({ it, title }) {
  const w = it.step ? Math.max(30, it.step.length * 7.5 + 14) : 0;
  const pos = {
    below: { x: 0, y: it.step ? 25 : 4, anchor: 'middle' },
    above: { x: 0, y: -17, anchor: 'middle' },
    right: { x: w / 2 + 7, y: 4, anchor: 'start' },
    left: { x: -(w / 2 + 7), y: 4, anchor: 'end' },
  }[it.step ? it.side : 'below'];
  return (
    <g className={`dg-item ${it.dashed ? 'dashed' : ''}`} transform={`translate(${it.x} ${it.y})`}>
      {title && <title>{title}</title>}
      {it.step && (
        <>
          <rect x={-w / 2} y={-11} width={w} height={22} rx="11" className="dg-badge" />
          <text y={4} textAnchor="middle" className="dg-step">{it.step}</text>
        </>
      )}
      <text x={pos.x} y={pos.y} textAnchor={pos.anchor} className="dg-edge-label">{it.label}</text>
    </g>
  );
}

/** Block diagram of the actors a flow involves, with each numbered call drawn as an arrow. */
export default function FlowDiagram({ flow }) {
  const spec = DIAGRAMS[flow.id];
  const geo = useMemo(() => (spec ? layoutDiagram(spec) : null), [spec]);
  if (!geo) return null;
  const titles = Object.fromEntries(flowSteps(flow).map((s) => [s.id, `${s.id} · ${s.title}`]));
  const titleFor = (step) => (step ? titles[step.split(/[–·,]/)[0].trim()] : undefined);
  const kinds = new Set(geo.nodes.map((n) => n.kind));
  const names = geo.nodes.map((n) => n.label).join(', ');

  return (
    <figure className="dg-figure">
      <svg className="dg" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="img" aria-label={`Block diagram of ${flow.name}: ${names}`}>
        <defs>
          <marker id="dg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="dg-arrowhead" />
          </marker>
        </defs>
        {geo.lines.map((l) => (
          <line key={`${l.from}-${l.to}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
            className={`dg-line ${l.dashed ? 'dashed' : ''}`} markerEnd="url(#dg-arrow)" />
        ))}
        {geo.nodes.map((n) => <Node key={n.id} n={n} />)}
        {geo.lines.flatMap((l) => l.items.map((it, i) => <Item key={`${l.from}-${l.to}-${i}`} it={it} title={titleFor(it.step)} />))}
      </svg>
      <figcaption className="dg-legend">
        {LEGEND.filter(([k]) => kinds.has(k)).map(([k, label]) => (
          <span key={k}><i className={`dg-swatch dg-${k}`} />{label}</span>
        ))}
        <span><i className="dg-swatch dg-dash" />hand-off, no call</span>
      </figcaption>
    </figure>
  );
}
