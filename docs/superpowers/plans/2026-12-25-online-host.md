# Online host implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 04e6165dd5f32c77b6afbd5491867ad333d3ab1c

**Goal:** Thomas types `npm run online`, sends a friend one link, and they play.

**Architecture:** The router can take an HTTP server instead of a port, so page and WebSocket share one address. The page is the production build, read into memory once at the start from a fixed list of files, so no request ever reaches the disk. A page opened as `localhost` asks the server for the computer's network addresses and shows one link for each.

**Spec:** `docs/superpowers/specs/2026-12-25-online-friends.md` (Decision 1, Lobby, sections 9 and 11 of the table).

## Done means

- `npm run online` builds the page, starts the server and prints one address per network plus the one for this computer.
- A second computer opens the address, or the link from the lobby, and plays a whole match. Nothing of the page comes from anywhere else.
- The server hands out the files of the build and nothing else, and accepts a WebSocket only from a page of its own address.
- `npm run server` and `npm run dev` work as before.
- A short guide says how to start, what macOS asks, how to invite and what to try.

## Not now

HTTPS, a public server, Docker, a list of rooms, starting on login, a custom name in the network.

## Review focus

- No request, whatever its path or method, may read a file outside the build or end the process.
- Stopping with Ctrl+C ends every room process and frees the port.

## Global constraints

- No new dependency: `node:http`, `node:os` and `ws`.
- The server still imports neither `client` nor anything built from it. It reads the build folder by path.

### Task 1: Page and WebSocket on one address

**Files:** Create `packages/server/src/page-files.ts`, `host.ts`, `host-main.ts` and tests. Modify `router.ts`, `package.json` (`"online"`).

```ts
// page-files.ts
export interface PageFile { type: string; etag: string; body: Buffer }
/** Every regular file under `root`, by its URL path ("/" is index.html). Links are left out. */
export function loadPage(root: string): ReadonlyMap<string, PageFile>;
export function networkAddresses(interfaces: ReturnType<typeof networkInterfaces>, port: number): string[]; // IPv4, not internal, not 169.254.* (an adapter without a network)
// host.ts
export interface HostOptions extends RouterOptions { root: string }
export function startHost(options: HostOptions): Promise<Router>;
// router.ts
interface RouterOptions { /* as before */ server?: HttpServer; accept?(request: IncomingMessage): boolean }
```

- Requests: GET and HEAD of a listed path, with type, `ETag`, `Cache-Control: no-cache` and `X-Content-Type-Options: nosniff`. A matching `If-None-Match` gives 304. `/addresses.json` gives `networkAddresses`. Anything else is 404, another method 405. Paths are looked up in the map after `decodeURIComponent`. A path that does not decode is 404.
- The upgrade is accepted when `Origin` is present and its host equals the `Host` header, else 403.
- `startHost` listens on `0.0.0.0` unless `host` says otherwise. `npm run online` takes `PORT` and `HOST` as `npm run server` does. With a `HOST` of its own, that is the only address it prints and gives to the page. A missing build says "Run npm run online, which builds the page first." The build before it prints warnings only, so that the addresses are what the player reads.
- [x] Failing tests first, over real HTTP and `ws`: index, a model, an unknown path, `/../package.json` raw and encoded, a broken escape, POST, 304, the addresses, an upgrade with the right, a wrong and no `Origin`, a room created through it, and `close()` freeing the port.
- [x] Implement. Commit.

### Task 2: Links that reach a friend

**Files:** Modify `packages/client/src/lobby-link.ts`, `lobby-dom.ts`, `lobby.css`, `main.ts` and tests.

- `isLocal(hostname)`: `localhost`, `127.0.0.1`, `[::1]`. A page there, outside the dev server, reads `addresses.json` once and shows one link per address, each with its own "Copy link". Without an answer, or with none, it shows its own link and "Friends cannot open this link. Connect this computer to a network."
- [x] Failing tests first for the choice of links. Implement. Commit.

### Task 3: A whole match on the built page

**Files:** Modify `e2e/online.spec.ts`, `playwright.config.ts`, `e2e/short-match-server.ts` (page and short match on one port). Create `docs/online-with-friends.md`. Modify `docs/architecture/online.md`, `AGENTS.md` (commands), the online design (sections 9, 11, 12).

- [x] The spec: two browsers open the address of the hosted build, one creates, one joins by the copied link, they play a one-round match to the result, go back to the lobby, change the arena and start again. The server Playwright starts for it builds the page itself: the browser job on GitHub does not build first, and `.github` stays as it is. No request leaves the host's address, and no console error.
- [x] By hand on this computer: `HOST=127.0.0.2 npm run online`, because without it this server would be open to the internet. Open that address in the browser (to the page it is a network address like any other), check the printed text, the link, Ctrl+C and that no process and no port is left. What it prints with several networks is a unit test's job.
- [x] The guide, at most 25 lines, in the words of the page: start, the question macOS asks about incoming connections, the link, VPN, what to try, what is not there yet (realistic champions, look, the later reaction with the measured 0.15 s).
- [x] Run lint, typecheck, the unit tests, `npm run build` and `e2e/online.spec.ts`. Commit.

## Outcome

Built as planned, in three tasks. `npm run online` builds the page and hands it out together with the game on one address. The lobby shows one link for each network of the computer, and [the guide](../../online-with-friends.md) says how to start, invite and what to try.

The review found nothing that breaks Done means, no crash and no data loss, and three minor points. The reviewer sent about 30 broken and hostile requests over raw connections, opened 3,000 silent ones, cut 300 in the middle, stopped the server in every phase (Ctrl+C during the build and in a match, a closed terminal, a hard kill), and brought two browsers into a match. The copied link and the match to its result are what the browser test covers. No file outside the build came back, and no process was left.

Three things are changed after the review, in 3acb03e:
- **The addresses of the computer are told only to the computer itself.** Before, everyone in the network could read all of them, a VPN address included. The approved design promises that friends get nothing but the game. The test failed for every other sender before.
- **The guide names the second question a Mac asks.** Since macOS 15 a browser other than Safari needs a permission to open an address in the local network.
- **The build before the start prints errors only.** The plan allowed warnings, and two technical blocks stood above the addresses.

**A browser test from online-fog-view failed in the first full check** (0ea24c4, 1 of 106), and the game was right. The test walked the host past the wall and released the key in the frame that showed her at 2.2 m. The opposing team sees her from 2.01 m to 5.28 m, then a pillar hides her until 7.53 m. How far she came depended on how fast the page drew: 4.0 m on a quiet machine, 5.3 m with 300 ms between two frames. Since ce260ad a player without a page walks an exact way: the server takes one message a tick and repeats the last for 30, so one message ends at 4.84 m and six at once lead back behind the wall. The test passes 8 of 8 with 0, 300, 600 and 1,000 ms between two frames on both pages. The older test of two players passes 9 of 9 with up to 600 ms and is unchanged.

**Checks** on ce260ad: all pass, in 963 s next to another browser suite on the same computer. 5,943 unit tests (23 skipped), 225 asset tests (3 skipped) and 106 Playwright tests, none repeated. A key press shows after 8 ms offline and after 157 ms online with everything on one computer, 149 ms later (medians of 20 presses).

**Rulings**
- `/addresses.json` and the page name whole addresses (`http://<address>:<port>`).
- `HOST=0.0.0.0`, `::` or an empty `HOST` counts as no `HOST`.
- A request has 10 s to arrive, and a connection on which nothing moves for 30 s is closed. Sockets that became a WebSocket are not affected.
- Reading `PORT` moved to `port-env.ts`, which both commands use.
- With several links the room shows them in two smaller columns, so that it still fits 1280 × 720.
- Until the addresses arrive, the page shows its own link without a warning. It stops waiting after 5 s.
- With `HOST=127.0.0.1` the lobby shows that address as the link, as the plan says, although no friend can open it.
- The page for the browser test is built into `node_modules/.cache/claudeline-e2e-page-<port>`, so that it does not collide with a build that runs at the same time. Playwright waits up to 180 s for it.
- The browser test "after a match" became the test of the hosted page.

**Deferred**
- On a Mac, `npm run online` may start although `npm run server` holds the port on 127.0.0.1, and that address then opens the wrong one. Known from how macOS shares ports, not tried.
- Someone could make a site name resolve to this computer, and its page would pass the `Origin` check. It could create or join rooms like any program in the network, but reads no files and no seat tokens. HTTPS, a check of the host name and limits for connections and rooms belong to a public server.
- With ten networks the lobby is taller than a 1280 × 720 window. "Ready" is just visible, and with more it would not be.

**Not verified:** a Mac and its question about incoming connections, a second computer, a run without `HOST` (it would open this server to the internet; tests cover what it listens on and prints), and a real computer with several networks.

**Measurements:** plan started 19:25 UTC, developer 19:25 to 19:43, review 19:44 to 19:49, fixes 19:50, first full check done 20:01, test repaired 20:14, second full check done 20:30. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (29 answers, 53,451 output tokens, 4,309,197 input tokens with 4,111,956 from the cache, peak input 197,181), reviewer Opus 5.6 (11 answers, 18,506 output tokens, 893,952 input tokens with 781,284 from the cache, peak input 112,648), both at medium effort. Review findings: 3 minor, 1 fixed (the guide), 2 deferred. Besides, the answer to a question put to the reviewer led to the change about the addresses. Scope changes none. Added lines: source 414, tests 585, documents 171 without this section.
