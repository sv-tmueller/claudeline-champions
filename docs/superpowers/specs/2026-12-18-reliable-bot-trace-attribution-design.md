# Reliable bot trace attribution

[Issue #470](https://github.com/sv-tmueller/claudeline-champions/issues/470)
reports a false bots drop. The scanner accepts every `const`, including the
number `sweep` in bots' dodge.ts. Only sim's projectile.ts defines that function.

## Done means

- [ ] A regression test with both declarations excludes `sweep` from bots.
      Run `npm run trace -- --champion lumeth --teamsize 3 --arena arena03`
      once and check that no bots row or summary lists it. Record whether the
      raw log actually contained a sweep event.
- [ ] For shared functions such as `hasStatus`, show a proven package or flag
      the candidates explicitly. Only unresolved names retain a star.
- [ ] `npx vitest run tools/trace` and `npm run check` pass. Existing drop and
      stint tests pass unchanged.

## Approach

Use the existing TypeScript parser in tools/trace/parse.ts to walk source
including nested functions. Collect implemented function declarations, named
or bound function expressions, bound arrows and methods, exported or private.
A narrower regex would still confuse comments, types and multiline expressions.
Discover `think` and `inspect` as methods. Replace the single scanner test
that currently requires numeric constants and add focused attribution tests
in tools/trace/parse.test.ts.

Keep bots, sim and client source groups separate in tools/trace/run.ts.
For a shared name, use a package script URL tied to the event or the same
SharedFunctionInfo (SFI) in that log. A bytecode size can disambiguate only
with a unique package mapping established in that trace. An address alone
or a size from an older build cannot prove ownership. The default trace may
supply neither. Keep the existing flags.

Show resolved labels such as `hasStatus [sim]` separately from bots in the
report and summary. For missing or conflicting evidence retain `hasStatus*`
and list its candidates in the legend, for example `hasStatus* = bots or sim`.
Keep known packages separate when matching stints. Preserve name-based
matching across SFI addresses within each group. Update only the runner
description in docs/architecture/bots.md.

## Not now

No changes to #318 drop classification, timing, bot or sim behaviour, trace
instrumentation or historical measurements. No performance investigation,
unrelated cleanup, GitHub issue changes or CI changes.
