# Play with friends

1. You need Node 22.15 or later. In the game's folder run `npm ci` once, then `npm run online`.
2. macOS may ask whether "node" may accept incoming network connections. Click "Allow", or nobody gets in.
3. Open the first address it prints, click "Play with friends", enter your name and "Create a room".
4. Send your friend the link ("Copy link"). They open it, enter a name and "Join". On a Mac, a browser other than
   Safari may ask to find devices on the local network: click "Allow", or the link does not open.
5. Choose your champion ("Change champion") and your team ("Switch team"), then click "Ready". After the match, "Back to
   the lobby" leads to the same room.

The link works in the same network and over a VPN, not across the open internet. With several links, send the one
of the network you share. Your computer has to stay awake. Ctrl+C stops the game.

**Try:** both on one team and on opposite teams, 3v3, another arena, reload the page during a round, turn off
a friend's Wi-Fi for a moment, a second match.

**Not there yet:**
- Realistic champions.
- A champion reacts later than offline, about 0.15 s with both on one computer, plus the way to the server and back.
