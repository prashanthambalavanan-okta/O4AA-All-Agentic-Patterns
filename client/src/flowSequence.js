// Derives the compact "How it flows" diagram from the same Mermaid sequence diagram the
// Architecture tab renders (architecture.js), so the two can never disagree.
//
// Kept: every numbered step (T0…, P0…) with what it returns, plus un-numbered hand-offs
// between non-user parties (e.g. "Hand the token to the agent", the gateway's own STS call).
// Dropped: browser plumbing (open app, /callback), alt/else fallback branches, notes, and any
// participant that is left with no rows (e.g. the Scheduler trigger).
import { ARCHITECTURE } from './architecture.js';

const STEP = /^([TP]\d+)\b\s*/;
const MSG = /^([\w]+)\s*(-->>|->>)\s*([\w]+)\s*:\s*(.*)$/;

export function kindOf(label) {
  if (/user|scheduler|service app/i.test(label)) return 'actor';
  if (/^okta/i.test(label)) return 'okta';
  if (/atlassian|github|google|jira/i.test(label)) return 'tp';
  if (/auth server|org server|\bAS\b|gateway/i.test(label)) return 'okta';
  if (/agent|web app/i.test(label)) return 'agent';
  return 'res';
}

function splitLabel(raw) {
  const m = raw.match(/^(.*?)\s*\((.*)\)\s*$/);
  return m ? { label: m[1], sub: m[2] } : { label: raw, sub: '' };
}

// "id_token (held in the agent session)" -> "id_token"; "T0 302 to agent /callback" -> "302 to agent /callback"
function short(text) {
  return text.replace(STEP, '').replace(/\s*\(.*$/, '').replace(/<br\/?>/g, ' ').trim();
}

export function parseSequence(src) {
  const parts = [];
  const msgs = [];
  let skip = 0; // inside an alt's else branch
  let depth = [];
  for (const raw of src.split('\n')) {
    const l = raw.trim();
    const p = l.match(/^(?:participant|actor)\s+(\w+)\s+as\s+(.+)$/);
    if (p) { parts.push({ id: p[1], ...splitLabel(p[2]) }); continue; }
    if (/^(alt|opt|loop|par|rect|critical|break)\b/.test(l)) { depth.push(l.split(/\s/)[0]); continue; }
    if (/^else\b/.test(l)) { if (depth.at(-1) === 'alt') skip = depth.length; continue; }
    if (l === 'end') { if (skip === depth.length) skip = 0; depth.pop(); continue; }
    if (skip) continue;
    const m = l.match(MSG);
    if (m) msgs.push({ from: m[1], reply: m[2] === '-->>', to: m[3], text: m[4] });
  }

  const user = parts.find((x) => kindOf(x.label) === 'actor' && /user/i.test(x.label))?.id;
  const seen = new Set();
  const rows = [];
  msgs.forEach((m, i) => {
    const step = m.text.match(STEP)?.[1];
    if (step) {
      if (seen.has(step)) return; // T0's 302 reply, retries
      seen.add(step);
      const back = msgs.slice(i + 1).find((r, j, rest) => r.reply && r.from === m.to && r.to === m.from
        && !rest.slice(0, j).some((x) => !x.reply && STEP.test(x.text)));
      rows.push({ step, from: m.from, to: m.to, text: short(m.text), ret: back ? short(back.text) : '' });
    } else if (!m.reply && m.from !== user && m.to !== user && m.from !== m.to) {
      const prev = rows.at(-1);
      if (prev && !prev.step && prev.from === m.from && prev.to === m.to) return;
      const t = short(m.text).split(/,\s| for /)[0];
      rows.push({ step: '', from: m.from, to: m.to, text: /^hand\b/i.test(t) ? 'hands over its token' : t });
    }
  });
  // A user's sign-in is drawn as User ⇢ the app they sign in to. The browser's /authorize
  // redirect (T0, User → Okta) is retargeted to whichever app redeems the code next (T1 → the
  // same Okta): the agent itself, or the web app for "Initiate with access_token".
  const labelOf = Object.fromEntries(parts.map((x) => [x.id, x.label]));
  rows.forEach((r, i) => {
    if (!r.step || r.from !== user) return;
    r.login = true;
    if (kindOf(labelOf[r.to]) !== 'okta') return;
    const next = rows.slice(i + 1).find((x) => x.step && x.to === r.to);
    if (next) r.to = next.from;
  });
  // An un-numbered call from a participant that no numbered step reaches is a trigger (Scheduler).
  const reached = new Set(rows.filter((r) => r.step).flatMap((r) => [r.from, r.to]));
  const kept = rows.filter((r) => r.step || reached.has(r.from));
  const used = new Set(kept.flatMap((r) => [r.from, r.to]));
  return {
    participants: parts.filter((x) => used.has(x.id)).map((x) => ({ ...x, kind: kindOf(x.label) })),
    rows: kept,
  };
}

/** { participants, rows } for a flow, with each numbered row titled from ARCHITECTURE steps. */
export function flowSequence(flowId) {
  const arch = ARCHITECTURE[flowId];
  if (!arch?.diagram) return null;
  const seq = parseSequence(arch.diagram);
  const titles = Object.fromEntries((arch.steps || []).map((s) => [s.id, s.title]));
  seq.rows = seq.rows.map((r) => {
    const title = (r.step && titles[r.step]) || r.text;
    const back = /^302\b/.test(r.ret) ? 'auth code' : r.ret;
    const ret = back && !title.toLowerCase().includes(back.toLowerCase()) ? back : '';
    return { ...r, title, ret, got: back };
  });
  return seq.rows.length ? seq : null;
}
