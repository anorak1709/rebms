# @rebms/api

## Why `deleteOutDir` is false

`nest build` deletes `dist/` before writing to it. The dev server
(`nest start --watch`) serves from that same directory, and the worker process
loads from it too — so any build run while they are up deletes their entry point
and both die with `MODULE_NOT_FOUND`, without recovering.

That happens more often than it sounds: `turbo run build` at the workspace root
does it, and so did the `reindex` script until it was given its own output
directory (`tsconfig.script.json` → `dist-scripts/`).

Overwriting instead of deleting keeps the running processes alive. The trade-off
is that a renamed or deleted source file can leave a stale artifact behind; CI
builds from a clean checkout, so it never sees one.
