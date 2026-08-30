# POD Profit Lab — Implementation Plan

Status: Stage 1 preparation in progress. Application source code has not been created yet.

## Approved final decisions

- GitHub repository: **public**, created and configured manually through the GitHub website. GitHub CLI (`gh`) will not be installed or used.
- Testing: Node's built-in `node:test` + `node:assert/strict` only — no external test dependencies.
- Local development/testing: the app must be served via a local HTTP server (e.g. `npx serve`, `python -m http.server`, or an editor's live-server). Never open via `file://` — the project uses JavaScript ES modules, which browsers block under the `file://` origin.
- GitHub Pages: publishes from the `main` branch, repository root (no `/docs` subfolder, no GitHub Actions build step).

## Workflow rule (binding, see CLAUDE.md)

One stage → verification → commit → stop. Never skip verification. Never start the next stage automatically — wait for explicit direction.

## 1. Architecture and file structure

```
/ (repository root)
├── index.html
├── css/
│   └── styles.css
├── js/
│   ├── calculations.js     # pure calculation functions, no DOM, exported for tests
│   ├── validation.js       # input validation, Russian-language error messages
│   ├── scenarios.js        # localStorage: save / list / restore / delete scenarios
│   └── app.js               # DOM wiring only
├── tests/
│   └── calculations.test.js # node:test unit tests
├── package.json              # test script only, no dependencies
├── CLAUDE.md
├── plan.md
├── README.md
├── .gitignore
├── .claude/
│   ├── skills/
│   │   └── pod-copy-review/
│   │       └── SKILL.md
│   └── agents/
│       └── calculation-auditor.md
└── evidence/
    ├── README.md
    ├── 01-init-claudemd.png
    ├── 02-skill-report.png
    ├── 03-subagent-audit.png
    ├── 04-playwright-report.png
    ├── 05-git-log.png
    └── 06-github-pages-live.png
```

`index.html` stays at the repository root so GitHub Pages (`main` branch, root) serves it at `/`.

## 2. Calculation model

Inputs (all user-editable): `listingPrice`, `discountPercent`, `productCost`, `sellerShipping`, `buyerShipping`, `listingFee`, `marketplaceFeePercent`, `paymentProcessingPercent`, `paymentProcessingFixed`, `adPercent` (optional).

```
finalPrice          = listingPrice × (1 − discountPercent/100)
grossRevenue         = finalPrice + buyerShipping
marketplaceFee        = grossRevenue × marketplaceFeePercent/100
paymentFee            = grossRevenue × paymentProcessingPercent/100 + paymentProcessingFixed
adCost                = grossRevenue × adPercent/100                      (0 if not set)
totalFees             = listingFee + marketplaceFee + paymentFee + adCost
totalCosts            = productCost + sellerShipping + totalFees
netProfit             = grossRevenue − totalCosts
profitMargin          = netProfit / grossRevenue × 100     (0 if grossRevenue = 0)
```

Break-even price, solved algebraically for net profit = 0:

```
percentSum             = (marketplaceFeePercent + paymentProcessingPercent + adPercent) / 100
fixedCosts              = productCost + sellerShipping + listingFee + paymentProcessingFixed
breakEvenRevenue        = fixedCosts / (1 − percentSum)          [undefined/unreachable if percentSum ≥ 1]
breakEvenFinalPrice     = breakEvenRevenue − buyerShipping
breakEvenListingPrice   = breakEvenFinalPrice / (1 − discountPercent/100)
```

Required edge cases: `percentSum ≥ 100%` (explicit "unreachable" state, not `Infinity`/`NaN`), zero/negative inputs, `grossRevenue = 0`.

## 3. Testing strategy

- Unit tests for calculation logic via `npm test` (currently runs `node --test "tests/**/*.test.js"`; built-in runner, `node:assert/strict`). Cases: baseline calculation, 0%/100% discount, zero product cost, `percentSum ≥ 100%`, a realistic CC1717 scenario, two-scenario comparison, cent rounding.
- Manual/visual UI verification (Stage 7, via Playwright MCP): form interaction, keyboard navigation, focus states, no horizontal overflow at 320px, validation messages, scenario save/restore/delete.
- The app is always tested through a local HTTP server, never `file://`.

## 4. Role of each Claude Code tool

| Tool | Role |
|---|---|
| `/init` | Generated the initial `CLAUDE.md` scaffold (Stage 1) |
| `CLAUDE.md` (root) | Binding project charter: RU-only UI, static architecture, editable fees + disclaimer, accessibility/responsive rules, `node:test` only, one-stage-at-a-time workflow, hard constraints |
| Skill `.claude/skills/pod-copy-review/SKILL.md` (`/pod-copy-review`) | Reviews all user-facing interface text: Russian-language correctness, Etsy-specific terminology consistency, presence of the required estimate disclaimer |
| Subagent `.claude/agents/calculation-auditor.md` | Read-only audit of `js/calculations.js`: verifies formulas against this plan, checks edge-case handling and division-by-zero guards; produces a report, does not edit code |
| Playwright MCP | End-to-end browser testing of the live local app: form fill, keyboard nav, 320px resize, scenario persistence |
| `plan.md` + Git commits | Stage-by-stage progress record with explicit verification checkpoints |
| GitHub + GitHub Pages | Manual repository creation (public, via GitHub website) and Pages publication from `main` branch root |

## 5. Implementation stages

### Stage 1 — Repository preparation and project rules
**Files:** `.git/` (init), `CLAUDE.md` (expanded), `plan.md`, `README.md`, `.gitignore`, `evidence/README.md`
**Verification commands:** `git branch --show-current`, `git status --short`
**Manual checks:** confirm no application source files exist yet; confirm `CLAUDE.md` reflects all approved rules
**Commit message:** `chore: initialize repo, add CLAUDE.md charter and plan.md`
**Screenshot:** `evidence/01-init-claudemd.png` — `/init` output and final `CLAUDE.md`

### Stage 2 — Calculation model and unit tests
**Files:** `js/calculations.js`, `tests/calculations.test.js`, `package.json`
**Verification commands:** `npm test` (currently runs `node --test "tests/**/*.test.js"`)
**Manual checks:** hand-verify 1–2 scenarios against the formulas in this document
**Commit message:** `feat: add pure profitability calculation logic with unit tests`

### Stage 3 — UI and styles
**Files:** `index.html`, `css/styles.css`, `js/app.js`, `js/validation.js`
**Verification commands:** serve locally (e.g. `npx serve .`) and load in a browser — never `file://`
**Manual checks:** tab through every field, visible focus states, Russian validation messages on invalid input, two-scenario comparison panel renders correctly
**Commit message:** `feat: build responsive Russian-language UI with input validation`

### Stage 4 — Scenario persistence
**Files:** `js/scenarios.js`, updates to `js/app.js` and `index.html` (saved-scenarios panel)
**Verification commands:** manual browser cycle — save a scenario → reload page → restore → delete; inspect `localStorage` in DevTools
**Manual checks:** scenario name is validated (non-empty), delete requires confirmation, data survives reload
**Commit message:** `feat: add named scenario persistence via localStorage`

### Stage 5 — `pod-copy-review` skill
**Files:** `.claude/skills/pod-copy-review/SKILL.md`
**Verification commands:** invoke `/pod-copy-review`
**Manual checks:** apply any copy fixes the skill's report identifies
**Commit message:** `docs: add pod-copy-review skill and apply copy fixes`
**Screenshot:** `evidence/02-skill-report.png`

### Stage 6 — `calculation-auditor` subagent
**Files:** `.claude/agents/calculation-auditor.md`
**Verification commands:** invoke the subagent against `js/calculations.js`; re-run `npm test` after any resulting fix
**Manual checks:** cross-check each finding against the formulas in Section 2
**Commit message:** `test: run calculation-auditor subagent, address findings`
**Screenshot:** `evidence/03-subagent-audit.png`

### Stage 7 — Playwright MCP, GitHub, GitHub Pages
**Files:** any small UI fixes from QA; `README.md` updated with the live URL
**Actions:** connect Playwright MCP → end-to-end browser test (form fill, 320px resize, scenario flow) → manually create a **public** GitHub repository via the GitHub website → `git remote add origin` → `git push -u origin main` → enable GitHub Pages (Settings → Pages → Deploy from branch `main` / root)
**Verification commands:** Playwright MCP test report with no critical failures; open the live Pages URL and confirm it matches local behavior
**Manual checks:** live site loads over HTTPS, no console errors, core flows work
**Commit message:** `chore: final Playwright QA pass, prepare for GitHub Pages`
**Screenshots:** `evidence/04-playwright-report.png`, `evidence/05-git-log.png`, `evidence/06-github-pages-live.png`

## 6. GitHub Pages publication strategy

- Repository: public, created manually through the GitHub website (no `gh` CLI).
- Source: `main` branch, `/ (root)` — no Actions workflow needed since the site is pure static HTML/CSS/JS.
- `index.html` must remain at the repository root for this to work.

## 7. Rollback and failure handling

- Each stage is its own commit. If a stage's verification fails, do not proceed to the next stage.
- Fixes are new commits, never `--amend` (unless explicitly requested) and never `--force`.
- If tests fail, fix `js/calculations.js` — never edit a test to mask an incorrect result.
- If Playwright MCP finds a UI bug, fix it and commit separately (`fix: ...`), then re-run the affected verification.
- If GitHub Pages fails to serve the site, check Settings → Pages → Source before touching commit history; redeploy via a new commit if needed.
- No force-pushes, no history rewrites, no deletions without explicit permission.

## 8. Final acceptance checklist

- [ ] Interface fully in Russian
- [ ] All specified input fields are editable
- [ ] Visible disclaimer that calculations are estimates and default fees may not be current
- [ ] Calculates gross revenue, total costs, marketplace fees, ad costs, net profit, margin, break-even price
- [ ] Side-by-side two-scenario comparison
- [ ] Readable fee/cost breakdown
- [ ] Save/restore/delete named scenarios in localStorage
- [ ] No horizontal overflow at 320px
- [ ] Accessible labels, keyboard navigation, focus states, validation messages
- [ ] No backend/accounts/private data/API keys/paid services
- [ ] Works as static GitHub Pages site with relative paths
- [ ] Automated unit tests for calculation logic, all passing
- [ ] All 7 tools demonstrated with corresponding screenshots
- [ ] Live GitHub Pages site loads and functions correctly

## 9. Progress table

| Stage | Description | Commit hash | Verification result | Screenshot |
|---|---|---|---|---|
| 1 | Repo prep + CLAUDE.md + plan.md | — | pending | `evidence/01-init-claudemd.png` |
| 2 | Calculations + unit tests | — | pending | — |
| 3 | UI and styles | — | pending | — |
| 4 | Scenarios/localStorage | — | pending | — |
| 5 | `pod-copy-review` skill | — | pending | `evidence/02-skill-report.png` |
| 6 | `calculation-auditor` subagent | — | pending | `evidence/03-subagent-audit.png` |
| 7 | Playwright + publication | — | pending | `evidence/04-playwright-report.png`, `05-git-log.png`, `06-github-pages-live.png` |
