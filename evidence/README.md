# Evidence screenshots

This folder holds the screenshot evidence required by the course assignment. Each file is referenced from `plan.md` at the stage that produces it.

| Filename | Must prove |
|---|---|
| `01-init-claudemd.png` | `/init` was run and produced/updated `CLAUDE.md`; the file's final content is visible |
| `02-skill-report.png` | The `.claude/skills/pod-copy-review` skill was invoked via `/pod-copy-review` and returned a report on the interface copy |
| `03-subagent-audit.png` | The `calculation-auditor` subagent was invoked against `js/calculations.js` and returned a read-only audit report |
| `04-playwright-report.png` | Playwright MCP ran an end-to-end browser test against the app (form interaction, 320px resize, scenario persistence) with a visible pass/fail report |
| `05-git-log.png` | The Git commit history shows one commit per completed stage, in order |
| `06-github-pages-live.png` | The published GitHub Pages URL loads the working application in a browser |

Screenshots are documentation only — they are not read by the application at runtime and have no effect on its behavior.
