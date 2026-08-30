# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project purpose and scope

POD Profit Lab is a static, single-page web app for estimating Etsy print-on-demand profitability, built primarily around Comfort Colors 1717 products. It helps a seller model gross revenue, costs, marketplace/payment/ad fees, net profit, margin, and break-even price for a listing, and compare two pricing scenarios side by side.

The codebase does not exist yet as of this commit; this file is the binding project charter that all implementation stages must follow. `plan.md` holds the stage-by-stage execution plan.

## Interface language

All user-facing UI text is Russian. Code identifiers, comments, commit messages, and documentation in this repo stay in English.

## Architecture

- Static HTML/CSS/JavaScript only. No backend, no server-side code, no build step.
- All asset paths are relative, so the site works unmodified when served from GitHub Pages out of the `main` branch root.
- `index.html` must stay at the repository root (not in a subfolder).
- `js/calculations.js` — pure calculation functions only, no DOM access. All profitability math (gross revenue, fees, net profit, margin, break-even price) lives here so it can be unit-tested and audited in isolation from the UI.
- `js/validation.js` — input validation and Russian-language error messages.
- `js/scenarios.js` — localStorage persistence (save/list/restore/delete named scenarios). This is the only persistence layer; there is no server-side storage.
- `js/app.js` — DOM wiring only. It calls into `calculations.js` / `validation.js` / `scenarios.js` rather than duplicating their logic.

## Calculation and fee rules

- Every fee/cost input (listing price, discount, product cost, seller-paid shipping, buyer-paid shipping, listing fee, marketplace fee %, payment processing % + fixed, ad %) must stay user-editable. None may be hardcoded as a value assumed to be currently accurate.
- The UI must visibly state that results are estimates and that default fee values are not guaranteed to reflect current marketplace rates.
- Break-even price is derived algebraically (solved directly for the listing price at which net profit = 0), not via iterative/numeric search — see `plan.md` for the derivation. Preserve this approach.
- Guard against division by zero when gross revenue is 0, and against an unreachable break-even (combined percentage fees ≥ 100%). Surface these as explicit states, not `NaN`/`Infinity`.

## Accessibility and responsive requirements

- All form inputs have proper associated labels.
- Full keyboard navigation and visible focus states on every interactive element.
- Validation messages are clear and in Russian.
- No horizontal overflow at a 320px viewport width.

## Testing

- Use Node's built-in `node:test` + `node:assert/strict` runner only. No external testing dependencies (no Vitest/Jest/etc.).
- Run with `npm test` (currently runs `node --test "tests/**/*.test.js"` — verified cross-platform test discovery).
- The application must be launched through a local HTTP server for manual/browser testing — never open it via `file://`, since the project uses JavaScript ES modules, which most browsers block under the `file://` origin.

## Required workflow

- One stage → verification → commit → stop. Do not start the next stage automatically; wait for explicit direction to proceed.
- Never skip verification for a stage, and never move on while verification is failing.
- Do not modify tests merely to hide a calculation bug — fix the calculation logic instead.
- Do not amend commits, force-push, or delete Git history without explicit permission.

## Hard constraints

- Never expose credentials, tokens, or private/personal data in code, commits, or docs.
- Never add paid services, backend accounts, or API keys of any kind.
- No user accounts and no private data collection — this app has no persistence beyond the user's own browser localStorage.
