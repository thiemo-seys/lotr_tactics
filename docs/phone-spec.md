# Phone Spec

Implementation spec for the play page on phones: its layout, touch, and what happens when a phone puts the game away. `game-spec.md` section 12 says what the play page shows and does; this file says only where a phone differs. Nothing here is built yet; section 9 has the order.

- **The aim** is a game that feels like Teamfight Tactics on a phone, for the many people who have only a phone.
- **The same game:** phones and desktops play in the same lobbies, by the same rules and timers. So a person on a phone can do everything a person on a desktop can, as quickly (`design.md` section 1, Decisions over dexterity).
- Sizes are in CSS pixels. Times and sizes are *placeholders* until section 8's device check.

The design was tried as a playable mock-up before this was written. Its pictures are in `docs/screenshots/phone-design/`; where one differs from this text, the text is right. `docs/reports/mobile-ui-vs-tft.md` is about an earlier layout, since taken out.

---

## 1. Scope

**In scope**

- The play page in a phone's own browser, in landscape: the menu, lobbies and whole games.
- The phone layout, touch, and coming back to a game.

**Out of scope (later)**

- Tablets. They are touch devices, so they get the phone layout and can play, but nothing is designed for them or checked on them.
- Portrait. A cover asks for landscape (section 5).
- Apps in the stores (`design.md` section 13).
- The fight viewer, a tool for tuning, which stays a desktop page. A phone's Settings don't link to it.

---

## 2. Which layout, and which phones

- **Touch devices get the phone layout, everything else the desktop's.** A touch device is one whose main pointer can't hover and is coarse (`(hover: none) and (pointer: coarse)`), read once as the page loads. Size doesn't decide it: a small window on a desktop keeps the desktop layout, and a laptop with a touch screen is not a touch device.
- **`phone`** in a play page's link (`play.html#phone`, `#bots&phone`) shows the phone layout on any device and in any build, so people can try it on real phones before touch devices get it by themselves.
- **A HUD of its own:** the phone layout has its own markup, styles and modules, over the same views and actions. It isn't the desktop HUD restyled, so neither can break the other. What is worked out without the DOM, such as tooltips' contents, the trait tracker's lines and the tray's order, is shared, and so are the unit card and the art.
- **Smallest screen:** 568 × 300. Everything fits there and can be read, without the page scrolling. Nothing goes under a notch or a rounded corner (the safe-area insets).
- **Supported phones** are the best-sellers of the last two years, cheap ones as much as flagships, and older phones still among the most used. The list is looked at again once a year. As of November 2026:

| Phones | Landscape page, under the browser's bars |
|---|---|
| iPhone 17 and 17 Pro | 756 × 352 |
| iPhone 17 Pro Max | 838 × 390 |
| iPhone 16 and 17e | 734 × 343, 726 × 340 |
| iPhone 11 to 15 | 800 × 364, 750 × 342 |
| Galaxy A17, S26 and S26 Ultra | about 788 × 332 |
| Galaxy A07 and Redmi A5, the weakest | about 756 × 308 |

The Android sizes are worked out, not measured: a device check confirms them.

---

## 3. The game screen

There is no top or bottom bar. The board and bench fill the screen, and the HUD keeps to the corners and edges, where thumbs are and units aren't.

- **The camera** has the desktop's angle and never moves: planning, fights and other players' boards share one framing. It is as close as it can be with the furthest row under the top row of buttons, the bench along the bottom edge, and all nine bench slots between the bottom corners. There is no free camera.
- **Nothing covers a bench slot,** at any supported size, with the shop open or closed.

| Where | What |
|---|---|
| Top left | A switch between the trait tracker and the items, with a count of the items while they are hidden. Beside it the person's Gifts, a gem each, and for the holder the One Ring with its Corruption |
| Left edge | The trait tracker or the items, as switched; Smith's Tongs come last among the items |
| Top centre | The round ("3-1"), the timer and its seconds, and Ready. In a fight, the opponent's name takes Ready's place |
| Top right | The menu button, then a switch between the players list and the damage meter |
| Right edge | The players list, each player's HP and crest in standings order, or the damage meter, as switched |
| Bottom left | The level disc, with its XP and the cost of Buy XP: a tap buys XP |
| Bottom right | The shop disc, which opens and closes the shop. While it is open, the Reroll disc is beside it. The streak and the gold are above |
| The board's floor | The board count ("4/5"), in planning |

- **The stage tracker** drops down from the round when it is tapped, and closes at the next tap. The damage meter opens in full the same way.
- **The menu button** opens the Compendium, Settings, Full screen where the browser has it, the mentor in a first game, and Leave game.
- **Units waiting** for a bench slot show as a count at the bench's right end.
- **Gift badges** (`game-spec.md` section 12.1) go on the level disc, the Reroll disc and the gold.
- **Health bars** show in fights only. In planning a unit's label has its star level and items.
- **The One Ring's** tooltip has the Mount Doom button, so destroying it takes two taps.
- **No Recipes button:** an item's tooltip lists what it makes, the ones the person can make first and lit, and the whole grid is in the Compendium.
- **The trait highlight** shows while a trait's tooltip is open.

### The shop

- It drops from the top, over the enemy's half, which is empty in planning, so the person's half and bench stay in view.
- It opens by itself as each planning starts, after the Gift in a Gift round. It closes as the fights start, and the shop disc opens it again over them. The disc or a tap on the empty board closes it.
- It has the five shop cards and Lock. A card shows its cost, its traits' icons, a star for each copy owned, and its name, never one over another.
- **Reroll is a disc of its own,** apart from the one that closes the shop, so a double tap never spends gold. On a screen too narrow for both beside the bench, it goes above the bench's right end.
- In a Council the corner discs are put away: nothing can be bought.

### Selling

While a unit that can be sold is dragged, the shop fades and both bottom corners become places to sell it, each saying "Sell" and its gold. Its unit card has a Sell button too.

---

## 4. Touch

- **A tap does** what a click does: it buys, rerolls, picks, opens. On something with no action of its own (a trait, an item, a Gift, a unit), it shows its tooltip.
- **A hold,** 0.4 seconds without moving, shows the tooltip of something a tap acts on, such as a shop card or the level disc. Lifting the finger then does nothing else. A tap on a greyed button says why it can't be used.
- **Tooltips** open at the side away from what was touched, one at a time, as tall as the screen allows and scrolling inside. The next tap outside closes them, and only that. A unit's card opens at the right.
- **A drag** starts once a finger has moved 7 pixels from a unit or an item. What is dragged is drawn above the finger, and the hex or unit it would go to is marked as on the desktop, gold or a dashed red with the reason. A drag that the system interrupts puts everything back.
- **Items** scroll when there are more than fit: a finger moving up or down scrolls them, and one moving sideways drags.
- **Hit areas** are at least 44 × 44, bigger than what is drawn where they must be, and a unit within half a finger's width of a touch counts as touched. The players list and the trait tracker can't be, with eight lines on a screen this low: each takes the finger as one control. The line under it is lit as the finger slides along, a player's growing to show their name, level and streak, and lifting opens it.
- **The outer 30 pixels** at the left and right are where swiping goes Back, on Android and in Safari, so nothing that is dragged starts there: the items stand further in.
- **Text** is 11 pixels or bigger; only stars and other marks may be smaller.
- **No keys** are shown. The page never zooms, scrolls, selects text or opens the browser's own long-press menu.

---

## 5. The other screens

Each fits the smallest screen without the page scrolling. A list inside one may scroll.

- **Gift offer:** the three cards side by side, over the whole screen, with Reroll all three and See the board under them. While it is put away, Choose a Gift is in Ready's place.
- **Council:** the nine options in rows of five and four, under one line with whose turn it is, the person's seconds left, See the board and the pick order. While it is put away, Back to the Council is in Ready's place.
- **Another player's board:** a bar over the empty half, where the shop drops, names them, with their level, gold and Your board, so their bench stays in view. Opening the shop brings the person's own board back. In another player's fight, both names stand in Ready's place, with Your fight.
- **Results:** at the board's centre, over nothing the person can touch: the outcome, then the HP and the gold in one line.
- **End:** its two halves side by side, each scrolling by itself.
- **Compendium and Settings:** over the whole screen, with a close button.
- **Menu and lobby:** the ways to play in reach of the right thumb; the news, the leaderboard and the profile behind buttons.
- **The first game:** the lessons are the same, and point at the phone's parts. A lesson about the shop, the items or the players opens that part first. Lines that name the mouse or a place on the desktop's screen ("Click", "Point at", "Drop a unit on the shop", "at the top right") get a second wording in `mentor.json` for touch.
- **Portrait:** while the page is taller than it is wide, a cover shows a phone being turned, and says that the phone's rotation lock may be on. Where the browser can, its button goes to full screen and turns the page itself. The game goes on behind it.
- **Full screen:** Android's browsers have it. iPhone Safari has none for pages, so there the game is added to the home screen, for which it has a web app manifest and icons.

---

## 6. Leaving and coming back

Phones ring, lock and switch apps, and may soon cut the page's connection. Today the seat's bot plans at once when that happens, spending the person's gold, and a game against bots is gone 60 seconds later.

- **Coming back:** as the page shows again, it rejoins at once if its connection is closed, or if a `ping` gets no `pong` within 2 seconds. Its tries (`server-spec.md` section 10, Reconnecting) are counted from then.
- **A game with one person waits for them,** on any device. While they are disconnected everything in it stands still, other groups' Council turns and the bots' Council picks included, and the lobby is kept for 10 minutes rather than 60 seconds. When they rejoin, the match step goes on with the time it had left, and at least 10 seconds. A first game waits the same way, in place of today's 15 seconds (`server-spec.md` section 5.5), and its steps still have no time on their return. On a touch device, a page that is hidden in such a game closes its connection itself, so the wait starts at once.
- **A game with other people goes on,** and the seat of a disconnected person stays as it is until time runs out, so a glance at a message costs nothing.
  - A Council turn waits for their pick until its time is up. Then the bots of those who are away pick, in the group's order, before anyone else gets a random pick.
  - Planning doesn't end early without them. When its time is up, their bots plan, in the order bots plan in, before Gifts left are picked at random and the fights start. From then on the bot has the seat until they rejoin, so someone who is gone for good holds up one planning, no more.
- **The seat** is kept in local storage on a touch device, not session storage, so that a game opened from the home screen, or a page the phone threw away, finds its game again.
- **The screen stays awake** from a game's start to its end (`navigator.wakeLock`), since a fight can outlast the time a phone waits before it dims.
- **Back,** Android's button or gesture, closes what is open, as Escape does on the desktop. In a game it never leaves the page.
- **Sound** stops while the page is hidden, as on the desktop.

---

## 7. Performance

The weakest supported phone sets the target: it holds 30 frames a second through a fight with two full boards, and is still doing so after a whole game, when it is warm.

- **30 fps** is on until the person turns it off, on a touch device.
- **The arena is its painting,** Mordor's too, since the camera never moves: no 3D arena, no Ambience, and none of the passes that blur the distance. Mordor's painting is a tenth of its 3D arena's download. The painting has to fill screens more than twice as wide as they are high, and its ground has to meet the board's hexes.
- **At most two device pixels** are drawn per CSS pixel, as on the desktop, and fewer if the device check needs it.

---

## 8. Checks

- **Without the DOM, tested:** which layout a device gets, the camera's framing (every hex and bench slot on screen and clear of the HUD at each size in section 2), and how touches are read: tap, hold, drag, scroll and slide.
- **Tested on the server:** section 6's waiting, the time left on return, and that a match record with a wait in it replays.
- **In an emulated phone:** the playtester plays a whole game by touch at 756 × 308 and 734 × 343, and looks at every screen at 568 × 300.
- **The device check:** people play on real phones, at least a cheap Android phone in Chrome and an iPhone in Safari. Emulation doesn't show what matters most there: the browsers' bars, how touch feels, sound starting, and speed and heat. It is done on a merged build, so no pull request waits for it, and what it finds is fixed before touch devices get the phone layout by themselves.

---

## 9. Building it

In this order, a pull request or more each. Until step 7 the phone layout shows only with `phone` in the link, and phones get today's page. Delete this section once it is built.

1. **Coming back** (section 6), which helps desktops too. `server-spec.md` takes over its rules for the server.
2. **The board:** choosing the layout, the camera's framing, the painting, and the corners and edges with taps, enough to buy, level up and press Ready. Once merged, a first device check, for speed above all: if a cheap phone can't hold 30 fps, that is better known early.
3. **Touch:** drags, selling, items, holds, tooltips and the unit card.
4. **The round's screens:** the Gift offer, the Council, other players' boards and fights, results and the end.
5. **Around the game:** the menu, lobbies, the Compendium, Settings, loading, the cover, full screen and the home screen.
6. **The first game** by touch.
7. **Switching it on:** once a full device check has passed, touch devices get the phone layout, with a line in `CHANGELOG.md`.

---

## 10. Open

- **How much a first game downloads:** about 15 MB today, which is a lot on mobile data.
- **Whether a line of the players list can be picked well** by sliding a finger. The mock-up had plain taps on lines 18 to 24 pixels high, which is small.
- **Which arenas' paintings** can be widened, and which need painting again.
