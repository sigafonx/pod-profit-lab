---
name: pod-copy-review
description: Read-only review of the Russian user-facing copy in POD Profit Lab (index.html, js/app.js, js/validation.js, js/scenarios.js) — checks grammar, terminology consistency, shipping-party clarity, validation/status message clarity, accessibility wording, and the required estimate disclaimer. Runs only on explicit invocation and never edits files.
disable-model-invocation: true
allowed-tools: Read, Grep, Glob
argument-hint: "[optional: file path or area to limit the review scope, e.g. index.html or 'saved comparisons']"
---

# POD Copy Review

This is a **read-only** review workflow for the Russian-language, user-facing copy in POD Profit Lab. It runs only when explicitly invoked as `/pod-copy-review`.

**Hard rule: never edit files, never run state-changing commands, never write a report file to disk, never stage changes, never commit.** Only use `Read`, `Grep`, and `Glob`. Produce the report as a chat response only.

## Scope

- With no argument, review all user-facing copy in:
  - `index.html`
  - `js/app.js`
  - `js/validation.js`
  - `js/scenarios.js`
- With an argument, narrow the review to the specified file or area, but still read `CLAUDE.md` first regardless of scope.
- Review only strings a user of the running application would actually see: labels, hints, headings, button text, error/status/success/warning/empty-state/confirmation messages, the disclaimer, and any other rendered copy.
- Ignore code identifiers (variable/function/CSS/id names) and developer-only English (code comments, commit-style text). These are not in scope.
- Do not audit calculation formulas, CSS layout, or JavaScript architecture — wording only.

## Procedure

1. Read `CLAUDE.md` first to (re)load the project's binding rules — Russian-only UI, the estimate disclaimer requirement, editable-fees rule, etc.
2. Read the in-scope file(s) and extract every user-facing Russian string (and flag any accidental user-facing English).
3. Evaluate each string against these checks:
   - Russian grammar, spelling, punctuation, natural phrasing.
   - Consistent terminology for: сценарий (scenario), сравнение (comparison), выручка (revenue), затраты/расходы (costs), комиссии/сборы (fees), чистая прибыль (net profit), маржа (margin), цена безубыточности (break-even price), сохранить (save), восстановить (restore), удалить (delete).
   - Clear distinction between seller-paid and buyer-paid shipping copy.
   - Clarity of validation, success, warning, error, empty-state, and confirmation messages.
   - Accessibility of labels, button text, error summaries, status messages, and instructional text — do they stand on their own for a screen-reader user, not just visually.
   - Presence and clarity of the estimate disclaimer.
   - No claim that default marketplace fees are guaranteed current.
   - No misleading or guaranteed-profit financial language.
   - Comfort Colors 1717 / Etsy / POD context preserved where relevant.
   - No accidental untranslated user-facing English strings.
4. Classify every finding as **Critical**, **Major**, **Minor**, or **Suggestion**.
5. For every finding, record: severity, exact file path, approximate line number or identifying text/selector, the current wording (quoted verbatim), an explanation of the issue, and a proposed replacement wording.
6. Do not invent findings. If a check has nothing wrong, explicitly mark that check **PASS** in the summary table rather than omitting it.

## Required report structure

Produce the report in Russian, in the chat response, using exactly this structure:

```
Отчёт POD Copy Review

Проверенная область: <files/scope actually reviewed>
Итог: PASS или NEEDS FIXES

## Сводка проверок
<compact table: Проверка | Статус | Краткое примечание>

## Найденные проблемы
<findings grouped by severity (Critical, then Major, then Minor, then Suggestion);
 each finding shows: файл, строка/фрагмент, текущая формулировка, объяснение,
 предлагаемая формулировка>

## Обязательные исправления
<only Critical and Major items, restated concisely, or "Нет">

## Дополнительные улучшения
<only Minor and Suggestion items, restated concisely, or "Нет">

## Подтверждение режима
<state plainly that this was a read-only review and that no files were changed>
```
