import React, { useLayoutEffect, useRef, useState } from 'react';
import { visibleMap, LANES, STATUS, MECHS, nodeId, flowsUnder, slug } from '../patternMap.js';
import { FLOWS } from '../flows.js';
import { flowTitle } from '../taxonomy.js';

// One page of the design: lanes L1–L5 across the top, three bands (direct, via Agent 2, via the
// Okta Agent Gateway) plus gateway chaining. A mechanism and the resources it reaches share one
// line, which keeps the whole map on one screen. Every box opens its pattern page.

function tip(status, flows) {
  const s = STATUS[status]?.label;
  const f = flows.map((id) => `• ${flowTitle(FLOWS[id])}`).join('\n');
  return [s, f && `Runnable flows:\n${f}`].filter(Boolean).join('\n\n') || 'Open this pattern';
}

function Chip({ id, label, sub, status = 'none', kind = 'leaf', hidden, onOpen, style, w }) {
  const flows = flowsUnder(id, hidden);
  return (
    <button type="button" className={`pm-chip pm-k-${kind} st-${status} ${flows.length ? 'has-flows' : ''}`}
      style={style} data-w={w} title={tip(status, flows)} onClick={() => onOpen(id)}>
      <span className="pm-chip-t">{label}</span>
      {sub && <span className="pm-chip-s">{sub}</span>}
    </button>
  );
}

// One band spans L5a–L5c on a subgrid, one grid row per mechanism, so a resource type (L5a)
// sits centred on its mechanisms (L5b) and each mechanism is level with its resources (L5c).
function Band({ identity, via, groups, hidden, onOpen, row }) {
  const bandId = nodeId(identity, via);
  let r = 1;
  const cells = [];
  groups.forEach((g, gi) => {
    const gId = `${bandId}.${slug(g.name)}`;
    // Every mechanism gets its own row and arrow. A group whose mechanisms reach no named
    // resources (API) shows one "Your own APIs" label spanning its rows.
    const own = !g.mechs.some((m) => m.leaves?.length);
    const n = Math.max(1, g.mechs.length);
    cells.push(
      <div key={`g${gi}`} className="pm-c pm-ca" style={{ gridColumn: 1, gridRow: `${r} / span ${n}` }}>
        <Chip id={gId} label={g.name} status={g.status} kind="group" hidden={hidden} onOpen={onOpen} w={`g${gi}`} />
      </div>
    );
    if (own) {
      cells.push(
        <div key={`l${gi}`} className="pm-c pm-own" style={{ gridColumn: 3, gridRow: `${r} / span ${n}` }}>
          <span data-own={gi}>Your own APIs</span>
        </div>
      );
    }
    {
      g.mechs.forEach((m, mi) => {
        cells.push(
          <div key={`m${gi}-${mi}`} className="pm-c" style={{ gridColumn: 2, gridRow: r + mi }}>
            <Chip id={`${gId}.${m.mech}`} label={MECHS[m.mech].name} status={m.status} kind="mech" hidden={hidden} onOpen={onOpen} w={`m${gi}`} />
          </div>
        );
        if (m.leaves?.length) {
          cells.push(
            <div key={`l${gi}-${mi}`} className="pm-c pm-cl" style={{ gridColumn: 3, gridRow: r + mi }} data-w={`l${gi}-${mi}`}>
              {m.leaves.map((l) => (
                <Chip key={l.name} id={`${gId}.${m.mech}.${slug(l.name)}`} label={l.name} status={l.status} hidden={hidden} onOpen={onOpen} />
              ))}
            </div>
          );
        }
      });
    }
    r += n;
  });
  return <div className="pm-band" data-band={via} style={{ gridColumn: '6 / 9', gridRow: row }}>{cells}</div>;
}

const hline = (x1, y, x2) => `M${x1} ${y}H${x2}`;
// Space left between an arrowhead's tip and the box it points at.
const GAP = 5;
const elbow = (x1, y1, x2, y2, xm) =>
  Math.abs(y1 - y2) < 1 ? hline(x1, y1, x2) : `M${x1} ${y1}H${xm}V${y2}H${x2}`;

// Measures the rendered boxes and draws every wire to a real target: each path ends on a fork dot,
// which branches into the resource types, which branch into their mechanisms, which point at
// their resources.
function useConnectors(ref, deps) {
  const [geo, setGeo] = useState({ w: 0, h: 0, paths: [], dots: [] });
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const o = root.getBoundingClientRect();
      const box = (el) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { l: b.left - o.left, r: b.right - o.left, t: b.top - o.top, b: b.bottom - o.top, y: (b.top + b.bottom) / 2 - o.top };
      };
      const q = (sel, scope = root) => box(scope.querySelector(sel));
      const [who, agent, agent2, gw, cgw] = ['who', 'agent', 'agent2', 'gateway', 'cgw'].map((a) => q(`[data-a="${a}"]`));
      if (!who || !agent || !agent2) return;
      const paths = [];
      const dots = [];
      const arrow = (d, k, extra) => paths.push({ d, k, arrow: true, ...extra });
      const plain = (d, k) => paths.push({ d, k });

      // Left side: who → agent, the agent's branches to Agent 2 and the gateway, chaining.
      arrow(elbow(who.r, who.y, agent.l - GAP, agent.y, agent.l - 14), 'who');
      // The agent's trunk drops just right of its box, leaving a run before Agent 2's arrowhead.
      // The trunk stays inside the agent lane: 10px left of the lane's dashed separator, and
      // clear of the agent box. The run to Agent 2 then crosses the separator to its arrowhead.
      const lane2 = q('.pm-lane-2');
      const t1 = Math.max(agent.r + 8, (lane2 ? lane2.r : agent.r + 20) - 10);
      arrow(elbow(agent.r, agent.y, agent2.l - GAP, agent2.y, t1), 'a-a2');
      // Agent 2 drops from its own bottom edge; the agent's line and Agent 2's merge on the
      // gateway's centre line and share one arrowhead into it.
      const ax = (agent2.l + agent2.r) / 2;
      if (gw) {
        arrow(elbow(agent.r, agent.y, gw.l - GAP, gw.y, t1), 'a-gw');
        plain(`M${ax} ${agent2.b}V${gw.y}`, 'a2-gw');
      }
      if (gw && cgw) {
        const gx = (gw.l + gw.r) / 2;
        arrow(`M${gx} ${gw.b}V${cgw.y}H${cgw.l - 2}`, 'gw-c', { label: 'Gateway chaining', lx: gx - 6, ly: (gw.b + cgw.y) / 2 + 4, anchor: 'end' });
      }

      // Right side, per band.
      const src = { agent, a2a: agent2, gateway: gw, chain: cgw };
      root.querySelectorAll('[data-band]').forEach((band) => {
        const via = band.dataset.band;
        const s = src[via];
        const bb = box(band);
        const groups = [...band.querySelectorAll('[data-w^="g"]')].map(box);
        if (!s || !groups.length) return;
        const fx = bb.l + 6;
        plain(hline(s.r, s.y, fx), `${via}-in`);
        const ys = [s.y, ...groups.map((g) => g.y)];
        plain(`M${fx} ${Math.min(...ys)}V${Math.max(...ys)}`, `${via}-spine`);
        dots.push({ x: fx, y: s.y, k: `${via}-dot` });
        groups.forEach((g, gi) => {
          arrow(hline(fx, g.y, g.l - GAP), `${via}-g${gi}`);
          const mechs = [...band.querySelectorAll(`[data-w="m${gi}"]`)].map(box);
          if (!mechs.length) return;
          const mx = Math.min(...mechs.map((m) => m.l)) - 18;
          plain(hline(g.r, g.y, mx), `${via}-g${gi}-out`);
          const my = [g.y, ...mechs.map((m) => m.y)];
          if (mechs.length > 1) plain(`M${mx} ${Math.min(...my)}V${Math.max(...my)}`, `${via}-g${gi}-spine`);
          mechs.forEach((m, mi) => {
            arrow(hline(mx, m.y, m.l - GAP), `${via}-m${gi}-${mi}`);
            const lw = band.querySelector(`[data-w="l${gi}-${mi}"]`);
            const leaf = lw?.querySelector('.pm-chip') || lw;
            if (leaf) {
              const lb = box(leaf);
              arrow(hline(m.r + 4, m.y, lb.l - 3), `${via}-l${gi}-${mi}`, { light: true });
            }
          });
          // API: each mechanism's wire converges on the one "Your own APIs" label.
          const own = band.querySelector(`[data-own="${gi}"]`);
          if (own) {
            const ob = box(own);
            const jx = ob.l - 16;
            const oys = mechs.map((m) => m.y);
            mechs.forEach((m, mi) => plain(hline(m.r + 4, m.y, jx), `${via}-o${gi}-${mi}`));
            if (mechs.length > 1) plain(`M${jx} ${Math.min(...oys)}V${Math.max(...oys)}`, `${via}-o${gi}-spine`);
            arrow(hline(jx, ob.y, ob.l - 3), `${via}-o${gi}`, { light: true });
          }
        });
      });
      setGeo({ w: o.width, h: o.height, paths, dots });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, deps);
  return geo;
}

function Legend({ identity, showRoadmap }) {
  const keys = !showRoadmap ? ['live', 'available'] : identity === 'NHI' ? ['live', 'available', 'roadmap', 'future'] : ['live', 'available', 'roadmap'];
  const text = {
    live: 'Integration exists – set up in demo app',
    available: 'Integration exists – not set up in demo app',
    roadmap: 'On roadmap',
    future: 'After Agent Gateway NHI support',
  };
  return (
    <div className="pm-legend-wrap">
      <div className="pm-legend">
        {keys.map((k) => <span key={k}><i className={`pm-sw st-${k}`} />{text[k]}</span>)}
        <span className="pm-leg-sep" aria-hidden="true" />
        <span><b className="pm-party">1P</b>First party – you build and host</span>
        <span><b className="pm-party">3P</b>Third party – another vendor’s SaaS (e.g. Atlassian)</span>
      </div>
    </div>
  );
}

// The "Show roadmap" toggle lives in the tab bar (App); off = only what is supported today.
export default function PatternMap({ identity, onOpen, hiddenFlows = [], showRoadmap = false }) {
  const map = visibleMap(identity, showRoadmap);
  const ref = useRef(null);
  const geo = useConnectors(ref, [identity, hiddenFlows.join(), showRoadmap]);
  const actor = identity === 'NHI' ? 'nhi' : 'hi';
  // Shorter maps get more air so they fill the page instead of hugging the top:
  // roomy (≤10 rows, NHI without the roadmap), airy (≤15 rows, HI without the roadmap).
  const rows = Object.values(map.bands).filter(Boolean)
    .reduce((n, groups) => n + groups.reduce((m, g) => m + Math.max(1, g.mechs.length), 0), 0);
  const spacing = rows <= 10 ? ' pm-roomy' : rows <= 15 ? ' pm-airy' : '';
  const open = (id) => onOpen(id);

  return (
    <div className={`pm pm-${actor}${spacing}`}>
      <div className="pm-wrap">
      <header className="pm-head">
        <p className="pm-lede">{identity === 'NHI'
          ? 'An agent acting for a workload, service or other agent – no user present – reaching MCP servers, APIs and other agents.'
          : 'An agent acting for a signed-in user reaching MCP servers, APIs and other agents – directly, via a second agent, or via the Okta Agent Gateway.'}</p>
        <ol className="pm-how" aria-label="How to use this map">
          <li><b>1</b>Follow a path left to right</li>
          <li><b>2</b>Click any box for details</li>
          <li><b>3</b><span className="pm-how-live">Green</span>boxes have flows you can run live</li>
        </ol>
        {map.note && <div className="pm-note">{map.note}</div>}
      </header>
      <div className="pm-grid" ref={ref}>
        <div className="pm-l5" style={{ gridColumn: '6 / 9', gridRow: 1 }}><span>L5 · Resources accessed</span></div>
        {LANES.map((l, i) => (
          <div key={l.id} className={`pm-lane pm-lane-${i + 1}`} style={{ gridColumn: i + 1, gridRow: 2 }}>
            <b>{l.label}</b>{l.title}
            {l.sub && <small>{l.sub}</small>}
          </div>
        ))}

        <div className="pm-cell" style={{ gridColumn: 1, gridRow: 3 }}>
          <div className="pm-actor" data-a="who">
            <span className="pm-actor-ico" aria-hidden="true">{identity === 'NHI' ? '⚙' : '👤'}</span>
            <span>{map.who}</span>
          </div>
        </div>
        <div className="pm-cell" style={{ gridColumn: 2, gridRow: 3 }}>
          <button type="button" className="pm-node pm-agent" data-a="agent" onClick={() => open(nodeId(identity, 'agent'))}
            title="Patterns where the agent reaches the resource directly">AI Agent</button>
        </div>
        <div className="pm-cell" style={{ gridColumn: 3, gridRow: 4 }}>
          <button type="button" className={`pm-node pm-agent st-${map.agent2Status}`} data-a="agent2" onClick={() => open(nodeId(identity, 'a2a'))}
            title={tip(map.agent2Status, flowsUnder(nodeId(identity, 'a2a'), hiddenFlows))}>
            AI Agent 2<small>A2A</small>
          </button>
        </div>
        {map.showGateway && <div className="pm-cell" style={{ gridColumn: 4, gridRow: 5 }}>
          <button type="button" className={`pm-node pm-gw st-${map.gatewayStatus}`} data-a="gateway" onClick={() => open(nodeId(identity, 'gateway'))}
            title={tip(map.gatewayStatus, flowsUnder(nodeId(identity, 'gateway'), hiddenFlows))}>
            Okta Agent Gateway
          </button>
        </div>}
        {map.showChain && <div className="pm-cell" style={{ gridColumn: 5, gridRow: 6 }}>
          <div className="pm-cgw-wrap">
            {map.showPlugin && <span className={`pm-plugin st-${map.chain.plugin.status}`} title={STATUS[map.chain.plugin.status]?.label}>{map.chain.plugin.name}</span>}
            <button type="button" className={`pm-node pm-cgw st-${map.chain.status}`} data-a="cgw" onClick={() => open(nodeId(identity, 'chain'))}
              title={STATUS[map.chain.status]?.label}>
              Customer API Gateway
            </button>
          </div>
        </div>}

        {['agent', 'a2a', 'gateway'].map((via, i) => map.bands[via] && (
          <Band key={via} identity={identity} via={via} groups={map.bands[via]} hidden={hiddenFlows} onOpen={open} row={i + 3} />
        ))}
        {map.showChain && <div className="pm-band pm-chainband" data-band="chain" style={{ gridColumn: '6 / 9', gridRow: 6 }}>
          {map.chain.leaves.map((l, i) => (
            <div key={l.name} className="pm-c pm-ca" style={{ gridColumn: 1, gridRow: i + 1 }}>
              <Chip id={nodeId(identity, 'chain', slug(l.name))} label={l.name} status={l.status} kind="group" hidden={hiddenFlows} onOpen={open} w={`g${i}`} />
            </div>
          ))}
          <div className="pm-c pm-own" style={{ gridColumn: '2 / 4', gridRow: '1 / span 2' }}>Mechanism and resources are set by your own API gateway</div>
        </div>}

        <svg className="pm-wires" width={geo.w} height={geo.h} aria-hidden="true">
          <defs>
            <marker id="pm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0L10 5L0 10z" />
            </marker>
            <marker id="pm-arrow-l" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0L10 5L0 10z" className="light" />
            </marker>
          </defs>
          {geo.paths.map((p) => <path key={p.k} d={p.d} className={p.light ? 'light' : ''} markerEnd={p.arrow ? `url(#pm-arrow${p.light ? '-l' : ''})` : undefined} />)}
          {geo.dots.map((d) => <circle key={d.k} cx={d.x} cy={d.y} r="4" />)}
          {geo.paths.filter((p) => p.label).map((p) => <text key={`${p.k}-l`} x={p.lx} y={p.ly} textAnchor={p.anchor || 'start'}>{p.label}</text>)}
        </svg>
      </div>
      <Legend identity={identity} showRoadmap={showRoadmap} />
      </div>
    </div>
  );
}
