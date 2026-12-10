import React, { useMemo } from 'react';
import { flowBlocks } from '../flowBlocks.js';
import { layoutDiagram, NW, NH } from '../diagramLayout.js';

const LEGEND = [
  ['actor', 'Who starts it'],
  ['agent', 'Agent'],
  ['okta', 'Okta'],
  ['res', 'Your resource'],
  ['tp', 'Third party'],
];

function wrap(text, max = 15) {
  const lines = [''];
  for (const w of text.replace('Authorization Server', 'Auth Server').split(' ')) {
    const cur = lines.at(-1);
    if (cur && `${cur} ${w}`.length > max) lines.push(w);
    else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines.slice(0, 2);
}

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function Node({ n }) {
  const lines = wrap(n.label);
  const sub = n.sub ? clip(n.sub, 20) : '';
  const h = lines.length * 14 + (sub ? 12 : 0);
  const y0 = (NH - h) / 2 + 11;
  return (
    <g className={`dg-node dg-${n.kind}`} transform={`translate(${n.x - NW / 2} ${n.y - NH / 2})`}>
      <title>{n.sub ? `${n.label} (${n.sub})` : n.label}</title>
      <rect width={NW} height={NH} rx="10" />
      {lines.map((l, i) => <text key={i} x={NW / 2} y={y0 + i * 14} textAnchor="middle" className="dg-label">{l}</text>)}
      {sub && <text x={NW / 2} y={y0 + lines.length * 14 - 1} textAnchor="middle" className="dg-sub">{sub}</text>}
    </g>
  );
}

function Item({ it }) {
  const w = it.step ? Math.max(26, it.step.length * 7 + 12) : 0;
  const pos = {
    below: { x: 0, y: !it.step ? 4 : it.short ? 38 : 23, anchor: 'middle' },
    above: { x: 0, y: it.step ? -15 : 4, anchor: 'middle' },
    right: { x: w / 2 + 6, y: 4, anchor: 'start' },
    left: { x: -(w / 2 + 6), y: 4, anchor: 'end' },
  }[it.side];
  return (
    <g className={`dg-item ${it.dashed ? 'dashed' : ''} ${it.login ? 'dg-signin' : ''}`} transform={`translate(${it.x} ${it.y})`}>
      <title>{it.title}</title>
      {it.step && (
        <>
          <rect x={-w / 2} y={-10} width={w} height={20} rx="10" className="dg-badge" />
          <text y={4} textAnchor="middle" className="dg-step">{it.step}</text>
        </>
      )}
      <text x={pos.x} y={pos.y} textAnchor={pos.anchor} className="dg-edge-label">{it.label}</text>
    </g>
  );
}

/** Block diagram of the parties in a flow, with each numbered call as an arrow (from the sequence diagram). */
export default function FlowDiagram({ flow }) {
  const geo = useMemo(() => {
    const spec = flowBlocks(flow.id);
    return spec ? layoutDiagram(spec) : null;
  }, [flow.id]);
  if (!geo) return null;
  const kinds = new Set(geo.nodes.map((n) => n.kind));
  const hasDashed = geo.lines.some((l) => l.dashed && !l.login);
  const hasLogin = geo.lines.some((l) => l.login);

  return (
    <figure className="dg-figure">
      <svg className="dg" viewBox={`0 0 ${geo.w} ${geo.h}`} style={{ maxWidth: geo.w }} role="img"
        aria-label={`Block diagram of ${flow.name}: ${geo.nodes.map((n) => n.label).join(', ')}`}>
        <defs>
          <marker id="dg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="dg-arrowhead" />
          </marker>
          <marker id="dg-arrow-dim" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="dg-arrowhead dim" />
          </marker>
        </defs>
        {geo.lines.map((l) => {
          const cls = `dg-line ${l.dashed ? 'dashed' : ''} ${l.login ? 'dg-signin' : ''}`;
          const marker = `url(#${l.dashed && !l.login ? 'dg-arrow-dim' : 'dg-arrow'})`;
          return l.ctrl
            ? <path key={l.key} d={`M${l.x1} ${l.y1}Q${l.ctrl.x} ${l.ctrl.y} ${l.x2} ${l.y2}`} className={cls} markerEnd={marker} />
            : <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className={cls} markerEnd={marker} />;
        })}
        {geo.nodes.map((n) => <Node key={n.id} n={n} />)}
        {geo.lines.flatMap((l) => l.items.map((it, i) => <Item key={`${l.key}-${i}`} it={it} />))}
      </svg>
      <figcaption className="dg-legend">
        {LEGEND.filter(([k]) => kinds.has(k)).map(([k, label]) => (
          <span key={k}><i className={`dg-swatch dg-${k}`} />{label}</span>
        ))}
        {hasLogin && <span><i className="dg-swatch dg-dash dg-signin" />user signs in</span>}
        {hasDashed && <span><i className="dg-swatch dg-dash" />hand-off or one-time setup</span>}
      </figcaption>
    </figure>
  );
}
