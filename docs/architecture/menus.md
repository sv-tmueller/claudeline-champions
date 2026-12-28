# Menus

The menus are the screens before a match, over it and after it. They are DOM
elements under `#menus`, built in `packages/client/src/menus/`, one CSS file per
screen over `base.css`. `#hud` belongs to the match and is described in
[Client](client.md#hud).

| `data-screen` | Built by | What it is |
| --- | --- | --- |
| `start` | `start.ts` | The bare address: against bots, with friends, settings |
| `champions` | `champions.ts` | The champion and the match setup, or in a room the champion only |
| `numbers` | `numbers.ts` | All numbers of one champion's abilities |
| `settings` | `settings.ts` | Sound, volume, the zoom a round starts with, the keys |
| `pause`, `menu` | `pause.ts` | The menu over a match against bots, or with friends |
| `result` | `result.ts` | Victory or Defeat, the score, the ways on |
| `friends` | `friends.ts` | Name, create a room, join by code |
| `room` | `room.ts` | The teams, the code and link, the setup, Ready |

`lost.ts` adds a notice (`[data-lost]`) over a match. It is no screen.

## The board

Every screen is drawn on a board of 1280 x 720 pixels (`[data-stage]`).
`stage.ts` scales it to fit the window and writes on `#menus`: `--s`, the scale,
and `--side` and `--below`, how far the window reaches past the board, in board
pixels. The screen covers the whole window, so what reaches past the board stays
in sight. The figures that keep to an edge move out with `--side` and `--below`.

## The stack, Escape and focus

`createScreens` (`screens.ts`) keeps the open screens, the topmost last. It is
called once in `main.ts`.

- `open(focus?)` puts the screen on top and makes the one below `inert`. The
  focus goes to `focus`, else to the first enabled button.
- `close()` gives the focus back to what had it before. `remove()` also takes
  the screen out of the page.
- A screen that is closed stays in the page, hidden (`data-visible="false"`).
- Escape runs the topmost screen's `back`, and nobody else hears that press.
  `champions`, `numbers` and `settings` close. `pause` and `menu` resume.
  `friends` loads the start screen. `start`, `result` and `room`
  have no `back`.
- A held key presses once. A press beside the controls does not take the focus
  away. The later clicks of a double click do nothing on another screen.
- Arrow keys, Home and End move inside a `[data-group]` (`keys.ts`,
  `data-columns` for a grid). A radio group is one Tab stop (`choices.ts`).

## Parts

- `parts.ts`: the graduated ring, its orb and needle, the disc, the plinth, the
  buttons, the pictures, the champion's medal and figure. A button is `go` (the
  one filled button for the next step), `line`, `quiet` or `link`.
- `choices.ts`: one of several, as a gallery, a row of maps or a scale.
- `abilities.ts`: the seven abilities beside the champion, the open one
  explained. The texts and numbers come from `kit-panel.ts`
  ([Client](client.md#ability-text)).
- `champion-texts.ts`: title, role, a sentence on how to play, and colour.

The colours are custom properties of `#menus` in `base.css`, and
`contrast.test.ts` holds text and marks to their contrast. The fonts are in
`assets/menus/fonts`, and the frames of the filled and outlined buttons in
`frames/` beside the CSS. Code builds every element and writes names and codes as text.

## Pictures

Figures, busts and arena maps are drawn beforehand from the game's models into
`assets/menus`, with `assets/menus/pictures.json` for where each figure's feet
are. `npm run pictures` (`tools/menu-pictures.mjs`) draws those that are missing
or older than their model; `npm run pictures -- --all` draws all. It runs in the
Playwright Chromium and opens no port. `tools/menu-pictures.test.ts` fails when
a picture is missing or out of date. A new champion needs an entry in `FIGURES`
of the tool. `pictures.ts` gives the addresses.

## Settings

`PlayerSettings` (`player-settings.ts`) holds the bindings, the mute, the volume
and the zoom. There is one per page, loaded before the first menu, and whoever
shows or uses them reads them there and follows `onChange`. A key, a reset and
the mute save at once. A slider applies as it moves and saves on release, when
the settings close, or when the page goes. While the settings ask for a key,
every key answers and nothing else hears it. The stored format is in
[Client](client.md#platform-interface).

## What is built when

- With the page: the stack of screens, and `settings`.
- A bare address: `start`, before any renderer. "Play against bots" opens
  `champions`; "Start match" writes the setup into the address and builds the
  match under the screens, which go when it shows. If the match cannot load,
  the champion screen comes back, and its "Start match" is a plain link. The last
  setup is not stored. A stored one may only fill in the champion screen, never
  skip it or win over the address.
- "Play with friends", or an address that names a server or a room: `friends`
  and `room` (`online.ts`), which run the flow of `online-flow.ts` and only
  write into what they built. When the match starts they rest, and are removed
  once it shows.
- With a match: `pause` or `menu`, with its `numbers`, and `result`, all
  hidden. A page that names its setup goes straight to this.
- `champions` is built each time it opens and removed when it closes.

## Menus and the match

- While any screen is open, no key and no mouse button starts anything in the
  match (`bindInput` in `input.ts`); releases still count. The wheel and the
  zoom keys do nothing (`stepZoom` in `match-scene.ts`).
- Escape opens `pause` or `menu` only when no screen is open (`bindMenu` in
  `menu.ts`).
- Tab shows the scoreboard over the match and over `result`, and under every
  other screen moves the focus.
- Under any screen but `menu`, only the scoreboard of the HUD can show
  (`#hud[data-behind='true']`).
- `pause` stops the match. With friends the match goes on, and every input sent
  under a screen has no buttons and no step.
- `result` clears all screens, and its buttons take no press for half a second.

## Marks for tests

Tests find things by these attributes, not by classes or texts.

- A screen: `[data-screen="<name>"]`, open with `data-visible="true"`.
- A control: `data-action`. A field: `data-field` (`name`, `code`, `link`).
- A choice: `data-champion`, `data-arena-id`, `data-team-size`,
  `data-ally-difficulty`, `data-difficulty`, `data-graphics`, `data-sound`. On the
  champion screen `data-difficulty` is the enemy bots, in the room all bots.
- A key row: `data-binding` and `data-rebind`. An ability of the list: `data-ab`.
  A line of all numbers: `data-kit-slot` and `data-ex` under
  `data-part="kit-panel"`.
- The room: `data-team`, `data-place`, `data-free`, and `data-seat` with
  `data-lit` on the pieces of the ring.
- A written text: `data-part`.

The browser tests are in [Testing](testing.md#playwright-e2e).
