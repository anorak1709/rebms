# 0010 — Translation without an i18n library

Status: Accepted · 2026-09-04

## Context

The usability NFR asks for a multilingual interface. The obvious answer is
`react-i18next`, which is what most React applications reach for.

Two facts shaped the decision. The application is mobile-first, and week 8 spent
real effort cutting the initial bundle from 603 kB to 225 kB gzipped — adding a
library back needs to earn its place. And the features an i18n library exists
for are interpolation, plural rules, gendered forms, namespaces and lazy
catalogue loading; this interface needs a dictionary lookup and a fallback.

## Decision

A thirty-line provider in `apps/web/src/i18n`: three catalogues keyed on a
string union derived from the English one, a `t()` that falls back to English
for any missing key, the choice persisted in `localStorage`, and
`document.documentElement.lang` kept in step.

English, Hindi and Marathi. The navigation, the sign-in screens and common
actions are translated; the rest of the interface is not yet.

## Consequences

- The key set is a TypeScript union, so a typo is a compile error rather than a
  string that silently renders as `nav.dashbord`.
- A missing translation renders the English string, so a half-finished
  catalogue reads as mixed language rather than as raw keys.
- **Not covered:** plural rules ("1 listing" / "2 listings"), date and currency
  localisation beyond the `en-IN` formatting already in use, and right-to-left
  layout. The day any of those is needed, this is thirty lines to delete and
  i18next earns its bundle.
- The Hindi and Marathi strings were written without a native reviewer. They
  are a working catalogue, not a shipped translation, and should be reviewed
  before this is put in front of users.
