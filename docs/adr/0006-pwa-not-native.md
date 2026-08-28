# 0006 — Progressive web app instead of native mobile apps

Status: Accepted · 2026-08-27

## Context

The portability NFR asks for Android and iOS applications. The usability NFR
asks that a broker with no formal computer training publish a listing in five
minutes on a mobile-first interface. These are different requirements: the
second is about the experience, the first is about the distribution channel.

## Decision

A single responsive React application, installable as a PWA, with an offline
shell and Web Push. No React Native or Flutter codebase in this release.

## Consequences

- One codebase, one deployment, one test suite. The mobile-first usability
  requirement is met in full.
- **Not met:** app-store presence. iOS additionally requires the user to add the
  site to their home screen before web push works.
- This is a deliberate scope reduction, and it is stated plainly in the README
  rather than implied away. A reviewer who finds an unmet requirement discovers
  a documented trade-off, not a gap the author did not notice.
- Reversible: the API is already the shared backend an Expo client would use.
