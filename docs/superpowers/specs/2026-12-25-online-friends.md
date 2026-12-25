# Play With Friends

Milestone `online-friends`. Status: **written on 2026-12-25 for Thomas's approval, nothing built.** It finishes what the approved [online design](2026-10-17-online-design.md) and [fog design](2026-12-07-fog-of-war-design.md) already describe. The server, the rooms and the online match exist, but no page leads there. Where this page differs from those two, this page wins.

**Result for players:** you open a room and send your friends a link. You play together or against each other, and bots fill the free places. Walls hide enemies as they do offline. If you reload the page or lose the connection, you get back to your champion.

## Decisions
1. **Where do friends connect?** I recommend one command, `npm run online`. It starts the server, which also hands out the page. Friends in your network or VPN open one address and install nothing. While it runs, everyone in that network can open the page, and it hands out nothing but the game. A public server on the internet stays a separate decision, because it needs a host, costs money and needs protection against abuse.
2. **Remember your place in the browser tab?** I recommend yes. The approved design forgets it on a reload, so pressing F5 would lock a friend out until the match is over.
3. **Plain look for now?** I recommend yes, like today's select screen. All menus get their new look together, once you have picked one of the mockups.

## Approaches
- **Chosen: every way back is the same one.** A reload, a lost connection and the way from a finished match to the lobby all open the page anew and return to the remembered place. After a lost connection the page first waits until the server answers again. The offline game already reloads the page for every restart.
- **Rejected: take a finished match down inside the page.** Every model, panel and key listener would need its own clean-up, and one missed piece costs memory or doubles a key press.
- **Rejected: fog later.** Until then every browser would receive the positions of all enemies, and the bots would see through walls, which they do not do offline.

## Design
- **Start:** the select screen gets "Play with friends". You enter a name, then create a room or type a code. A link that contains the code fills it in.
- **Lobby:** a large code, the link with "Copy link", both teams with their places, and who is ready or away. If you opened the game as `localhost`, the lobby shows one link for each network of your computer, because `localhost` would lead your friends nowhere. The link can also be selected by hand, since browsers restrict copying on plain network addresses. Everyone picks a team and a champion, with the same ability texts as offline. The host sets arena, team size and bot difficulty. The match starts when everyone is ready.
- **After the match:** "Back to the lobby" leads to the same room, with team and champion kept. Until you click it, the others see you as not ready.
- **Lost connection:** the page says so and tries again for 60 s. Your champion stands still for 10 s, then a bot plays until you are back. In the lobby your place is kept for 10 s. If the network dies silently, the server notices after at most 6 s, and the 10 s start then.
- **Fog:** the server sends each team only what the fog design allows. That is what the team can see, plus the few facts it accepts for everyone, such as who is alive and who got a kill. Bots get the same sight as offline. The page draws what the server marks as hidden and works out nothing about enemies itself. An enemy who comes into view appears at the right place, and the ring at the last seen place works as offline.
- **Errors** say what to do: wrong code, full room, match already running, page older than the server, no server.
- **Unchanged:** rules, champions, arenas, bots and the offline game.

### Changes to the approved online design

| Section | Approved | New |
| --- | --- | --- |
| 9, address | `?server=` opens the online mode | The page uses the server it came from, and `ws://127.0.0.1:8787` under `npm run dev`. `?server=` still overrides it. `?room=` opens the join screen with the code filled in |
| 10, seat | The browser keeps the token in memory | It keeps it in the tab (`sessionStorage`) until you leave or the server refuses it |
| 5 and 10, lobby | A lost connection frees the seat at once | The seat is held for 10 s, not ready. The same 10 s start for anyone away when a match ends |
| 4, room clock | Runs only during a match | It also runs while a seat is held in the lobby |
| 10, second tab | The old connection is closed | It also gets `badToken`, so the two tabs do not take the seat from each other forever |
| 4, dead connections | The page pings every 5 s, the server closes a connection after 30 s of silence | The server also sends a WebSocket ping every 2 s and closes a connection that stays silent for 6 s. Browsers answer it even for a page in the background. The page keeps its own ping, so it notices a dead connection in a quiet lobby |
| 7, missing input | The last movement repeats without end | It repeats for 30 ticks (0.5 s), then the champion stands still |
| 11, who may connect | Only this computer. A deployment checks the `Origin` against a list | `npm run online` listens on every network of the computer and accepts only pages it handed out itself. `npm run server` stays as it is |
| 12, browser test | Ends in the first round | It also plays one shortened match to its end and goes back to the lobby |
| 6, version | 1 | 2, because messages now leave out what a team cannot see |

### Tried before writing this
In a throwaway copy, two real browsers joined one room on the real server and played a whole 2v2 with two bots: 78 s, 1,620 updates of 1.7 KB on average, no error. Afterwards the page showed "Victory" with no way on, and 30 s later the server dropped both players as idle. Both gaps are closed above.

## Done means
- [ ] After one command on the Mac, a second computer in the network opens the address and joins by link or by code. You play a whole match together, with bots in the free places.
- [ ] After the match both are back in the same room, change champion, team and arena, and play again.
- [ ] Reload the page or cut the connection in the middle of a round: the champion waits, a bot takes over, and you get the champion back.
- [ ] Walls hide enemies as offline. A test reads everything the server sends to a team and finds nothing about an unseen enemy beyond what the fog design accepts.
- [ ] Each error above shows a sentence that says what to do.
- [ ] The offline game plays as before. `npm run check` and `npm run build` pass.

## Plans, in order
1. **online-connect**, about 2 h: "Play with friends", name, create, join, the connection of the browser, the ping of the server, the error sentences.
2. **online-lobby**, about 2 h: the lobby, one match from ready to result, a browser test with two players.
3. **online-return**, about 2 h: held places, reload, lost connection, the bot that stands in, back to the lobby and the next match.
4. **online-fog-server**, about 2 h: what each team is sent, the sight of the bots, size and time measured again.
5. **online-fog-view**, about 2 h: drawing it, with the darkened floor and the rings.
6. **online-host**, about 2 h: `npm run online`, the links for friends, a shortened whole match in two browsers, a short guide for your playtest.

Each plan also brings the approved designs and the architecture pages up to date for what it changes. Together that is about 12 hours of agent work, judged by the champions plans. Your playtest comes on top.

## Risks
- **Your champion reacts later than offline**, by about 0.1 s plus the way to the server and back. Removing that delay means the page has to move the champion before the server answers, which is a milestone of its own. I recommend that you play first and then decide.
- **Shared code with the champions and the larger arenas.** A few lines overlap. Whichever comes later into `dev` adapts them.

## Not now
A public server and Docker, removing the delay, the aim preview online (#452), joining a running match, removing a player from a room, player names inside the match, chat, accounts, a public room list, smaller messages (P7), and realistic champions online, which wait until they are on `dev`.

## Review focus
- A room must survive any mix of leaving, reloading and returning, and must end when its last player is gone.
- No message may hold more about an unseen enemy than the fog design accepts, not even the first one after a return.
