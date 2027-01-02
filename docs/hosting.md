# Host the game for invited friends

One server on [Railway](https://railway.com) for people you invite. It costs nothing: the Free plan needs no credit card,
includes $5 of usage a month and stops the server when that is used up. Nobody needs a server on their own computer. The
modes on your own computer and in your own network ([play with friends](online-with-friends.md)) stay as they are, without
codes.

What Railway does is taken from its documentation of 2026-12-29 (links below). It can change.

## The first deployment

You need a Railway account. Add no credit card. A new account starts with a
[trial](https://docs.railway.com/reference/pricing/free-trial): $5 once, for 30 days. The steps are the same. When the trial
ends, Railway stops the server and waits for you: choose Free on the [plans page](https://railway.com/workspace/plans), then
`railway up`.

1. Install the command line tool and sign in: `brew install railway`, then `railway login`.
2. In a clean checkout of `main`: `railway init` makes a project, `railway add --service game` a service in it and
   `railway link` chooses it.
3. `railway domain` gives the service its address, such as `https://example.up.railway.app`. The server reads it from
   Railway and answers no other one. (Elsewhere, set `PUBLIC_ORIGIN` to the address.)
4. In the service's settings: Healthcheck Path `/health`, one replica, Serverless on. Connect no GitHub repository, so
   nothing deploys by itself.
5. Invite yourself (below).
6. `railway up` uploads this folder, builds the `Dockerfile` and starts it. The log ends with
   `Claudeline Champions is running at https://… Valid invitations: 1.`

## Invitations

Each person gets a code of their own. It works as often as they like, on each of their devices, until you take it back.

- **Invite:** `npm run invite -- anna` prints a code and a variable. Set the variable in Railway: in the
  browser under Variables, where you then deploy the change, or with `railway variable set INVITE_ANNA=…`, which deploys by
  itself (`--skip-deploys` before the first deployment). Send the person the address and the code, in a private
  message. The code is shown only this once. The variable holds a hash, from which nobody can read the code.
- **Take back:** delete the variable `INVITE_ANNA` and deploy the change. The code, the browsers that used it and a running
  connection end with it.
- **Replace a lost code:** run the command again with the same name and overwrite the variable.
- **Check:** the log says how many valid invitations the server started with. It also names a variable whose value is
  damaged. That one lets nobody in.

A change of the variables starts the server again, which ends a running match. The others stay signed in.

The link of a room asks for a code too, so it is safe to send. Never commit a code, and never put one into a link.

## A new version, and back to an old one

- **Deploy:** `git switch main`, `git pull`, `railway up`. It ends a running match.
- **Go back:** `git switch --detach <commit>`, `railway up`, `git switch main`. This keeps the invitations as they are now.
- Railway's own Rollback also brings back the **variables** of the old deployment, and with them invitations you have taken
  back since. If you use it, compare the variables afterwards and deploy again. On Free it works for 24 hours.

A deployment that fails leaves the old one running. After you take an invitation back, look for the new line in the log.

## What it costs

| | Price | One 3v3 with six players, one hour |
|---|---|---|
| Network, server to players | $0.05 a GB | 1.36 GB, $0.068 |
| Memory | $10 a GB and month | 0.27 GB, $0.004 |
| Processor | $20 a vCPU and month | 0.15 vCPU, $0.004 |

Measured on 2027-01-02 on the real server in Amsterdam, on Railway's trial, with six scripted players for 60 s. From a home
network the ping was 42 ms in the median and 49 ms at the 95th percentile. That is about $0.08 an hour, so **$5 are about 65
hours a month** of full 3v3. The network is nearly all of it and goes with the number of people, not of bots: two people have
about three times as long. The first visit of a browser loads the page once more on top, a few MB.

To measure the real server, give the code to `read`, so that the shell does not keep it, and play a 3v3 with six scripted
players. It prints the traffic and the ping. Memory and processor for the same minute are in the service's Metrics. It needs
the one room to be free, which is a minute after the last person has left a match.

```bash
read -rs INVITE_CODE && export INVITE_CODE   # paste the code, then Enter: nothing is shown
npm run measure:hosted -- https://example.up.railway.app 60
```

- **Watch:** the workspace's Usage page shows what is used of the $5, and the service's Metrics shows memory and processor.
  Minutes after the measurement neither had counted its traffic. The hours above take it at the full price, so they are the
  cautious figure.
- **Used up:** Railway stops the server until the next month. It buys nothing, as long as you add no card and no plan.
- **Sleep:** after 5 to 10 minutes in which the server sends nothing, it sleeps and costs nothing. An open room keeps it awake,
  the open start screen does not. The next visit wakes it. The first try can fail with "502": load the page again.

## Stop it

- **For now:** `railway down` removes the running deployment. `railway up` starts it again.
- **For good:** delete the project in its settings. That deletes the variables too, and every code ends.

## What it stores and logs

The game stores nothing. Its own log has the address of the page, the number of invitations and the names of damaged
variables. It has no address of a player, no code, no cookie, no token of a seat and no message. It counts wrong codes by the
visitor's address, in memory only.

Railway logs each web request itself: the time, the visitor's IP address, the browser, the path and the status. On Free it
keeps logs for [3 days](https://docs.railway.com/guides/logs). A code is never in there: the browser sends it in the body
of a form, not in an address. The variables carry the names you choose, so choose ones you may write down.

## Limits

One room at a time, with up to six people. Whoever wants to open a second one reads that there is no space. A room whose
people are all gone is free again after 10 seconds, or 60 in a match. The other limits stop abuse, and a player does not
meet them:

| Limit | Value |
|---|---|
| Wrong codes from one address | 5, then one every 12 s |
| Wrong codes from everyone | 60, then one a second |
| Connections to the game | 8 for an invitation, 32 in all |
| Messages of a connection | 120 a second, 600 at once |

## Another host

The image runs anywhere that runs a container behind HTTPS and passes WebSockets on. It needs `PUBLIC_ORIGIN`, the
`INVITE_…` variables and, if the host does not set it, `PORT` (8787). The proxy has to set `X-Real-IP` itself, or wrong codes are
counted for all visitors together. To try it on your own computer:

```bash
docker build -t claudeline .
docker run --rm --memory 512m --cpus 1 -p 8787:8787 -e PUBLIC_ORIGIN=http://localhost:8787 -e INVITE_ANNA=… claudeline
```

Railway's pages: [Free plan](https://docs.railway.com/reference/pricing/free-trial),
[prices and limits](https://docs.railway.com/reference/pricing/plans),
[Serverless](https://docs.railway.com/reference/app-sleeping),
[variables](https://docs.railway.com/variables),
[rollback](https://docs.railway.com/reference/deployments),
[logs](https://docs.railway.com/guides/logs) and
[what a request log holds](https://docs.railway.com/observability/railql/data-sources).
