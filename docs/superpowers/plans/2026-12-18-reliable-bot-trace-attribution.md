# Reliable bot trace attribution implementation plan

Use superpowers:executing-plans, Native, one developer for both tasks.
Review base: b176593f5157adf0c485865e200be2db35f0d61c

**Goal** — Exclude false bots names and identify shared functions in #470.
**Architecture** — Scan TypeScript syntax by package. Use evidence from the
current log to label shared events before matching stints.
**Tech stack** — Existing TypeScript 6, Vitest and Playwright Chromium.
**Spec** — [Approved design](../specs/2026-12-18-reliable-bot-trace-attribution-design.md)

## Done means

- [ ] The numeric bots local cannot admit sim's `sweep` into the C5 report.
- [ ] Shared names show a proven package or a star with explicit candidates.
- [ ] Focused tests, unchanged drop and stint tests and `npm run check` pass.

## Not now

No #318 classification or timing changes, instrumentation, performance
investigation, gameplay changes, cleanup, historical edits or issue updates.

## Global constraints

Work on `plan/reliable-bot-trace-attribution`. Use `npm ci` if needed.
For each task run `npx vitest run tools/trace` before and after implementation.
Commit and push each completed task. Keep the ledger local.

## Review focus

Missing evidence must preserve ambiguous drops without losing stints.

### Task 1. Identify functions in source

- [ ] In `tools/trace/parse.test.ts` add this regression first.

```ts
test('a numeric bots local cannot admit a sim drop', () => {
  const names = botsNames(['const sweep = Math.ceil(t * 60);'], ['function sweep() {}']);
  expect(names.bots.has('sweep')).toBe(false);
  expect(parseTrace([bailout('sweep', 882), window(29)], names).stints).toEqual([]);
});
```

- [ ] Replace only the scanner test. Keep its declaration and arrow examples,
      use `const hasStatus = function () {};`, keep numeric BIG and add
      `const bot = { think() {}, inspect() {} };`. Expect the same sorted
      names minus BIG and the same two ambiguous names. Confirm failure on sweep.
- [ ] In `tools/trace/parse.ts` replace the regex inside
      `declared(texts: readonly string[]): Set<string>` with a recursive
      TypeScript syntax walk. Include declarations with bodies, named and bound
      function expressions, bound arrows and implemented methods. Remove
      hardcoded names and update scanner comments.
- [ ] Verify focused tests pass. Commit and push.

### Task 2. Attribute shared trace events

- [ ] Add cases in `tools/trace/parse.test.ts` with these inputs and assertions.

```ts
test('shared drops stay separate and unknown owners stay visible', () => {
  const src = ['function hasStatus() {}'];
  const names = botsNames(src, src);
  const drop = (id: string) => bailout('hasStatus', 7, 'wrong map', 'deopt-eager', id);
  const report = parseTrace([
    window(2100), drop('0xaa') + ' http://localhost/packages/sim/src/status.ts',
    drop('0xbb') + ' http://localhost/packages/bots/src/casting.ts',
    drop('0xcc'), window(2129), compiled('hasStatus', 'MAGLEV', false, '0xbb'), window(2159),
  ], names);
  expect(report.stints.map(s => s.backTick)).toEqual([null, 2159, null]);
  const text = formatReport(report);
  for (const label of ['hasStatus [sim]', 'hasStatus [bots]', 'hasStatus*']) {
    expect(text).toContain(label + '\n');
    expect(text).toContain(label + ' @7 at 2129');
  }
  expect(text).toContain('hasStatus* = bots or sim');
});
```

- [ ] Confirm failure on merged stints. In `tools/trace/run.ts` pass three
      separate source arrays. In `tools/trace/parse.ts` use
      `botsNames(bots: readonly string[], sim: readonly string[], client: readonly string[] = []): BotsNames`.
      Keep candidate packages optional for existing two-set fixtures.
- [ ] In `parseTrace` associate package URLs with matching events or same-log
      name and SFI. Use size only with a unique same-log package mapping.
      Leave missing or conflicting evidence unresolved. Match open stints by
      name and resolved package, never by address alone. Preserve the raw name.
      Use the same labels in `formatReport` groups and summary, listing
      unresolved candidates in the legend. Update only the runner explanation
      in `docs/architecture/bots.md`.
- [ ] Verify focused tests pass. Run once
      `npm run trace -- --champion lumeth --teamsize 3 --arena arena03`.
      Check rows and summary for no sweep. Report whether the raw log contains
      a sweep event, even if none fired. Commit, push, record the ledger and stop.

The session dispatches one reviewer for the recorded range at medium effort.
Apply the AGENTS.md fix gate once and run `npm run check` once at the end.
The lead records measurements and Outcome before ledger cleanup and final push.
