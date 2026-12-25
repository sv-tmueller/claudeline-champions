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
- [ ] Failing tests first, over real HTTP and `ws`: index, a model, an unknown path, `/../package.json` raw and encoded, a broken escape, POST, 304, the addresses, an upgrade with the right, a wrong and no `Origin`, a room created through it, and `close()` freeing the port.
- [ ] Implement. Commit.

### Task 2: Links that reach a friend

**Files:** Modify `packages/client/src/lobby-link.ts`, `lobby-dom.ts`, `lobby.css`, `main.ts` and tests.

- `isLocal(hostname)`: `localhost`, `127.0.0.1`, `[::1]`. A page there, outside the dev server, reads `addresses.json` once and shows one link per address, each with its own "Copy link". Without an answer, or with none, it shows its own link and "Friends cannot open this link. Connect this computer to a network."
- [ ] Failing tests first for the choice of links. Implement. Commit.

### Task 3: A whole match on the built page

**Files:** Modify `e2e/online.spec.ts`, `playwright.config.ts`, `e2e/short-match-server.ts` (page and short match on one port). Create `docs/online-with-friends.md`. Modify `docs/architecture/online.md`, `AGENTS.md` (commands), the online design (sections 9, 11, 12).

- [ ] The spec: two browsers open the address of the hosted build, one creates, one joins by the copied link, they play a one-round match to the result, go back to the lobby, change the arena and start again. The server Playwright starts for it builds the page itself: the browser job on GitHub does not build first, and `.github` stays as it is. No request leaves the host's address, and no console error.
- [ ] By hand on this computer: `HOST=127.0.0.2 npm run online`, because without it this server would be open to the internet. Open that address in the browser (to the page it is a network address like any other), check the printed text, the link, Ctrl+C and that no process and no port is left. What it prints with several networks is a unit test's job.
- [ ] The guide, at most 25 lines, in the words of the page: start, the question macOS asks about incoming connections, the link, VPN, what to try, what is not there yet (realistic champions, look, the later reaction with the measured 0.15 s).
- [ ] Run lint, typecheck, the unit tests, `npm run build` and `e2e/online.spec.ts`. Commit.
