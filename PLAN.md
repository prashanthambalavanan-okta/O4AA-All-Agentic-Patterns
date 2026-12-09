# O4AA-All-Agentic-Patterns — Modernization Plan (v2)

Source app: `../O4AA-All-Agentic-Flows` (Express + React/Vite, 16 flows + 4 auth-pattern agents)
Source mockup: `agent-patterns-sidepanes.html` — a **visual direction**, not a spec. It only shows navigation and a flow summary. It has no login, no execution, no Tester, no Architecture, no Scheduler. Where the mockup is silent or wrong, the current app's behavior wins.

## 1. Principles

1. **Mockup = look & navigation. Current app = behavior.** Every existing feature must have a home in the new UI (see §4 feature map).
2. **Flow execution keeps the current UX**: chat on the left, step-by-step API visualization on the right (Sequence / Architecture / Tester tabs). It is restyled with the new design tokens, not redesigned.
3. **No duplicated content.** The mockup hand-writes `chain` and `steps` per flow; the app already has `tagline` (the chain, `A → B → C`) and `ARCHITECTURE[id].steps` for every flow and auth pattern. The detail pane derives from those.
4. **Backend untouched.** Copy `server/` as is.

## 2. Decisions

| # | Decision |
|---|---|
| 1 | New project `~/Code/Code-Projects/O4AA-All-Agentic-Patterns`; `server/` copied unchanged; client rebuilt on React 18 + Vite (no new framework). |
| 2 | Same ports as the old app (existing Okta redirect URIs keep working; the two apps never run together). Keep port env-configurable. |
| 3 | Header title: **Agent Authorization Patterns**. The "Okta demo environment" text is **removed**. |
| 4 | Root switcher = **two tabs** above the pane strip: **Agent Authorization Patterns** and **Agent Authentication Patterns**. |
| 5 | Gateway uses the Human-identity green. Blue `--gw` tokens and the `gw` flag are dropped. |
| 6 | Old app retires only after the new one is fully tested; until then it is the regression baseline and server fixes are backported. |

## 3. New information architecture

```
Header:  [● Agent Authorization Patterns]                         user name · Sign out
Tabs:    [ Agent Authorization Patterns ] [ Agent Authentication Patterns ]
Crumbs:  All patterns / Human identity / Single agent / <flow>

Tab 1 (Use Case):   Identity → Pattern → Flow list → Flow detail
                    HI  : Single (9, incl. sts-github when not hidden) · Gateway (2) · A2A (1)
                    NHI : Single (3) · A2A (1)
Tab 2 (Auth):       Authentication method list (4 agents) → Detail
Flow open:          existing workspace (see §5), crumbs stay visible, "← Back to <last pane>" returns with selection kept
```

Mockup id → real id: hi-xaa-agent=`xaa`, hi-xaa-web=`xaa-webapp`, hi-saml=`hi-saml`, hi-atl=`xaa-atlassian`, hi-gcp=`xaa-gcp`, hi-secrets=`secrets`, hi-svc=`service-account`, hi-sts=`sts-atlassian`, gw-mcp=`agent-gateway`, gw-xaa=`agent-gateway-xaa`, hi-a2a=`hi-a2a`, nhi-okta=`client-credentials`, nhi-sec1=`secrets-atlassian`, nhi-sec2=`secrets-atlassian-token`, nhi-a2a=`nhi-a2a`. Not in the mockup: `sts-github` (HI/single, hidden via `HIDDEN_FLOWS`) and `authp-pkjwt|secret|public|cimd` (Tab 2).

## 4. Feature map: current app → new UI

### 4.1 Navigation and Home
| Current feature | Where it lands |
|---|---|
| Home card grid, 4 sections (HI single / NHI single / Gateway / A2A) | Replaced by Identity → Pattern → Flow panes; section blurbs become pane subtitles |
| "Agentic Patterns" / "Authentication Patterns" tabs | The two root tabs (decision 4) |
| Tab remembered across login round-trip (`sessionStorage o4aa.homeTab`) | Selection kept in URL hash `#/use-case/HI/single/xaa` (+ `#/auth/pkjwt`); survives login return |
| `HIDDEN_FLOWS` env filter | Applied to the flow list; empty pattern/identity items are hidden and counts are recomputed |
| Card: name, `cardSuffix`, `note`, `testNote` | Flow list item title / subtitle; `note` and `testNote` shown as info notes in detail |
| Card: 1P/3P agent + resource badges (`agentParty`, `resourceParty`, `hideParties`) | Same two badges on list items and detail (respect `hideParties`) |
| Card: `warning` ("Not recommended") / `recommended` | Red / green flag on list item and detail note (mockup design) |
| Card: `usage` tag + "Examples" (auth patterns) | Auth detail pane: "Use when" block |
| Card: "Not configured — see .env.auth-patterns" (`authp[…].configured === false`) | Warning banner in the auth detail pane; "Open flow" disabled with hint |
| Card "Tester ⚙" link (shown only if `testerEnabled` and not `noTester`) | Small secondary "Tester" button in the detail pane only (not on list items), same visibility rule |
| Card click = open flow | Large primary "Open flow" button in the detail pane |

### 4.2 Auth, login and session (all unchanged in behavior)
| Feature | Handling |
|---|---|
| Entry `Login.jsx` (app OIDC login) | Kept; restyled |
| Per-flow login contexts: `a2a`, `saml`, `webapp`, `authp` (`a2aLogin`, `webappLogin`, `authpLogin`, `samlLogin`) | "Open flow" calls the same `selectFlow` logic: if the context isn't authenticated, redirect to that login, return with `?flow=` and open the flow |
| Return from login (`?flow=&tab=tester`) | Parsed on load, then merged with the hash route; Tester return opens the Tester tab |
| Force login (`prompt=login`) toggle + "Log in again ↻" (`forceLogin.js`) | Kept in the flow workspace's login bar |
| NHI flows (`prependLogin: false`) | Detail pane shows "No user sign-in" hint; workspace behaves as today |
| Display name per context (`a2aUser`, `samlUser`, `webappUser`, `authp.user`) | Same header user logic |
| Session expiry → `onSessionExpired` → logout + notice on Login | Unchanged |
| Sign out (clears all contexts) | Header button, unchanged |
| SAML: `SamlSetup` (paste assertion / IdP-initiated) shown before the chat | Unchanged, shown in the workspace area |

### 4.3 Flow workspace (execution) — keep the current UX
| Feature | Handling |
|---|---|
| Two-column `workspace`: chat pane + sequence pane | Kept. Restyled; "← Home" becomes breadcrumb + back |
| Chat: messages, composer, suggestion chips (`suggestions`), `greeting`, `placeholder` | Unchanged |
| `toolChips` (Gateway "Call a tool"), `prefill` | Unchanged |
| `chatInfo` collapsible panel | Unchanged |
| Consent loop (`interaction_required`: Authorize ↗ + Retry) | Unchanged |
| STS `stsRevoke` bar (Revoke, relogin) | Unchanged |
| Scheduler tab (`flow.scheduler`: Chat/Scheduler toggle, `SchedulerPanel`, interval, run history) for client-credentials, secrets-atlassian(-token), nhi-a2a | Unchanged |
| Right pane tabs: Sequence / Architecture (if `ARCHITECTURE[id]`) / Tester (if enabled and not `noTester`) | Unchanged, with `initialTab` from the return params |
| Sequence stepper (T0…Tn, ok/fail status) + `StepCard` (Request / Response / Token / Code tabs, Decoded/Raw toggle, headers collapsible, JWT decode, copy curl) | Unchanged; restyled only |
| Architecture view (Mermaid diagram + sequence description) | Unchanged; also reused to derive the detail-pane "What happens" |
| `AtlassianDcrPanel` prerequisite (collapsed, above steps) | Unchanged |
| Tester: per-flow schema, fields with bound values, auth block, redirect setup, run per step, outputs, Okta System Log links | Unchanged |

### 4.4 Backend (copied unchanged)
`server/` routes `/api/ask`, `/api/sts/revoke`, scheduler, tester, xaa-atlassian, agent-gateway, OIDC/SAML/auth-patterns routers, MCP inventory server, config + `.env*`. No API changes are needed for the new navigation.

## 5. Flow workspace layout (kept, lightly refreshed)

```
┌ Header ─ Agent Authorization Patterns ──────────────── user · Sign out ┐
│ Crumbs: All patterns / HI / Single agent / Cross-App Access …     │
├───────────────────────────────┬───────────────────────────────────┤
│ Chat pane                     │ [Sequence][Architecture][Tester]  │
│  login bar (force login)      │  Stepper T1 T2 T3 T4              │
│  messages, chips, composer    │  StepCard: Request|Response|Token|Code │
│  consent / revoke / scheduler │                                   │
└───────────────────────────────┴───────────────────────────────────┘
```
Only the shell changes: new tokens (fonts, colors, radii), breadcrumbs instead of "← Home", flow accent replaced by identity color (HI green, NHI purple; Gateway = green). The per-flow `accent` hex values are retired.

## 6. Data model changes (minimal)

- `flows.js`: add `identity` (`HI`|`NHI`) and `pattern` (`single`|`gateway`|`a2a`) per flow; for `authp-*` add `root: 'auth'`. Nothing else is duplicated.
- Detail pane derives: **token path** from `tagline.split('→')`; **What happens** from `ARCHITECTURE[id].steps` (title + description); summary from `ARCHITECTURE[id].summary`/`description`.
- Remove from the mockup: `chain`, `steps`, `desc`, `sub`, `gw`, `hops`, `agent`/`res` strings (use `agentParty`/`resourceParty`).
- `taxonomy.js`: identities, patterns, `PATTERNS_BY_IDENTITY`, `flowsFor()`, `countFor()`, hidden-flow filter. Unit tests: every flow has identity+pattern, ids above all exist, hidden flows excluded.

## 7. Mockup issues to fix (not copied)

1. Pane 2 question "How many agents are involved?" is wrong for Gateway → "How does the agent reach the resource?".
2. NHI lacks Gateway: show only available patterns (no dead row).
3. Inline `onclick` / `innerHTML` / global state → React components.
4. Accessibility: `aria-current` on the selected item, arrow-key nav, focus moves to the new pane, `prefers-reduced-motion` kept.
5. Narrow screens (<900px): single-pane stack with back button (panes need ~1430px).
6. "Open flow" / "Tester" are stubs → wired as in §4.1.
7. Fixed `min-height: 620px` strip → fill viewport.

## 8. Phases

**Phase 0 — Scaffold.** Create/`git init`, copy `server/`, `scripts/`, `cimd/`, `registrations/`, `package.json` (renamed), `.env*.example`, `.gitignore`, `docs/google-wif-setup.md`, and the whole old `client/`. Do not copy `.env`, `keys/*`, `node_modules` (copy secrets by hand once ignored). Exit: new project runs and matches the old app exactly (regression baseline).

**Phase 1 — Data + design tokens.** Add `identity`/`pattern`, `taxonomy.js` + tests; port the mockup's CSS variables into `styles.css` (green/purple, ink/line scale, radii, fonts).

**Phase 2 — Navigator.** `RootTabs`, `PatternExplorer`, `Pane`, `PaneItem`, `Breadcrumbs`, `FlowDetail`, `TokenChain`, `StepList`. Hash routing merged with the login-return query params. Responsive + a11y.

**Phase 3 — Shell integration.** `App.jsx`: replace `Home` with the explorer, keep `selectFlow` / `openTester` / login contexts / session expiry exactly as is; header title and breadcrumbs; remove "Okta demo environment".

**Phase 4 — Auth Patterns tab.** Four-agent list, usage/"Use when", not-configured warning, same detail + workspace.

**Phase 5 — Workspace restyle.** Apply tokens to Chat, SequencePane, StepCard, Tester, Scheduler, SamlSetup; no behavior change.

**Phase 6 — Verify.** Side-by-side run of all 16 flows + 4 auth patterns (login → open → steps render, consent, revoke, scheduler, Tester, Architecture), deep link reload, login return, `HIDDEN_FLOWS`, a11y, 3 viewports. Playwright smoke for the navigator states. Then: retirement decision for the old app.

## 9. Out of scope
Backend/API changes, new flows, dark mode, changes to token-exchange logic or Tester behavior.

## 10. Resolved
1. Per-flow `accent` colors are dropped; only the identity color is used (HI green, NHI purple, Gateway green).
2. The Tester button appears **only in the detail pane**. "Open flow" is the large primary button; "Tester" is a small secondary button next to it (same visibility rule as today: `testerEnabled` and not `noTester`).

No open items. Next step: Phase 0 (scaffold).

## 11. Change log after v2 (IA changes made during build)
- **Navigation is now by use case**, from the design diagram: **Actor** (Human / Non-human) → slim **Agent** rail (the agent always starts the flow, so it is a connector, not a pane) → **What it connects to** (1P MCP, 3P MCP, Agent, API, Gateway) → Flows → Detail. This replaces Identity → Pattern (Single / Gateway / A2A). Hash: `#/use-case/HI/mcp3p/xaa-gcp`.
- **Mechanism filter** (All / XAA / STS / OPA) sits above the panes and cuts across everything; flow rows are compact (mechanism tag, flag, "3P resource" marker only).
- Classification lives in `client/src/taxonomy.js` (`CLASSIFICATION`, `MECH_OF`); tests in `taxonomy.test.js` (`npm test`).
- Diagram boxes with no flow yet are not shown: HI → API → OAuth 2.0 → Inventory API; HI → Agent → MCP → STS (3P) / XAA (3P); NHI → API → Secrets / Service Account / Okta Protected resource → Okta Protected API.
- `sts-github` stays hidden via `HIDDEN_FLOWS`.
- **"How it flows" block diagram** in the detail pane: boxes and arrows are generated from each flow's Mermaid sequence diagram in `architecture.js` (`flowSequence.js` parses it, `flowBlocks.js` groups steps per arrow), so they always match the Sequence tab; only box positions (`POS`) and a few short labels are authored. Tests in `flowSequence.test.js` / `flowBlocks.test.js` check every party is placed and every numbered step is drawn. Max 720px wide; the Open flow / Tester bar is sticky at the bottom of the pane.

## 12. Status / not yet done
- Not yet run end to end with real logins (ports 8080/5173 were held by the old app). Checklist: every flow, a2a/saml/webapp logins, Tester, Scheduler, STS consent + revoke, auth patterns.
- Browser Back/Forward does not follow the hash; README and DEMO_SCRIPT not updated.
- Paused: add AgentCore Gateway + Claude Code section to `../O4AA-All-Agentic-Flows/docs/nhi-atlassian-token-api-spec.md` (needs the current AgentCore interceptor / inbound-auth and Claude Code `headersHelper` docs verified first).
