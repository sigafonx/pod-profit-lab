# POD Profit Lab

A static web app for estimating Etsy print-on-demand profitability, built primarily around Comfort Colors 1717 products. Russian-language interface.

Calculations are estimates only — default fee values are not guaranteed to reflect current marketplace rates. All fee inputs are editable.

## Status

Repository preparation in progress. See [plan.md](plan.md) for the full implementation plan and [CLAUDE.md](CLAUDE.md) for project rules.

## Local development

This project uses JavaScript ES modules, so it must be served through a local HTTP server — opening `index.html` directly via `file://` will not work.

```bash
npx serve .
```

Then open the printed local URL in a browser.

## Tests

```bash
node --test tests/
```

## Live site

Will be published via GitHub Pages from the `main` branch root once Stage 7 is complete. Link to be added here.
