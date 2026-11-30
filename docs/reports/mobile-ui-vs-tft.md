# Phone UI: LOTR Tactics compared with Teamfight Tactics

A comparison of the play page's compact layout (`docs/game-spec.md` section 12, Phones and tablets) with Teamfight Tactics' mobile app, made on 30 November 2026 from `main` at `45f2969`. The screenshots are of this game on an emulated iPhone 16. TFT appears only as a schematic, for the reasons given under Method.

## Status

The compact layout has since taken up recommendations 1 to 7 (`docs/game-spec.md` section 12, Phones and tablets; `docs/viewer-spec.md` section 3):
1. In planning the camera frames the near half and the bench. While the shop's drawer is open, they sit above it on screens at least about 340 pixels tall, the iPhone 16 in Safari among them, so the bench shows while you shop. Below that, the drawer still covers the bench.
2. The stage tracker writes the round, such as "2-4".
3. The Gift offer has a Hide button and a "Choose a Gift" button to bring it back.
4. One finger has to move 24 pixels before it turns the camera, and a "Reset view" button appears once the camera has moved.
5. A card you can't afford says "No gold".
6. The Council's countdown is on the strip only.
7. Units are drawn bigger in planning with the drawer shut. This is limited by the bench's width, so the gain is small.

Not done:
- a reroll for each Gift: that is a rule change for `docs/design.md`;
- an icon for each Gift: that is art work;
- recommendation 8, checking on real devices.

The screenshots below show the layout as it was before these changes.

## Summary

The two layouts are close relatives. Both games keep the board in the middle of the screen. Traits run down the left edge and the other players down the right. A stage tracker sits at the top, and a shop opens over the bottom of the board. The differences are in the details:

1. **Our open shop hides the whole bench.** When the shop drawer is open, all nine bench slots are under it (figure 1). The drawer opens at the start of every planning, so you buy without seeing what you already own. Merges are the exception: a card that would complete one is lit up. TFT's shop also opens by itself each round. Whether it hides TFT's bench as fully is worth checking on a device.
2. **We show the round as seals, not as numbers.** TFT's tracker reads "3-2". Ours shows the current round as a large seal and the rest of the stage as small seals. The words appear only in a tooltip (figure 4), so on a phone you can't read off which round it is.
3. **Selling is clearer in our game than in TFT.** While you drag a unit, our whole bottom strip turns into "Sell Háma +1" (figure 3). TFT has been fixing sell zones on mobile in 2026 and has a clearer sell indicator targeted for patch 19.2.
4. **A Gift offer covers the board, while TFT's augment screen can be minimised.** Our Gift cards are text only, with one reroll for the whole offer (figure 12). TFT's augment cards each have an icon and their own reroll, and the screen has a minimise button so you can keep arranging units behind it.
5. **One finger on an empty part of the board turns our camera.** TFT's mobile camera is essentially fixed. A missed drag on our board can tilt the view (figure 6), and a double tap is the only way back.
6. **Our units are small.** On an iPhone 16 in Safari, a 1★ unit is about 30 CSS pixels tall and a front-row hex about 35 wide. The top bar, the strip and the two edge columns take a good share of the 343-pixel height.
7. **Some things we do better or differently.** We have a Ready button and fight speed and skip controls; TFT runs on fixed timers. There is an explicit "Viewing Bot 3 · Your board" bar when you look at another player's board. There is no tactician to steer and no loot orbs to pick up: items go straight into the tray.

The recommendations at the end are ordered by how much they would help.

## Method

**This game:**
- The play page ran offline against 7 bots (`play.html#seed=7`) in Chromium, using Playwright's *iPhone 16 landscape* profile. That profile is 734 × 343 CSS pixels, Safari's room in landscape with its bars showing, with touch and a mobile user agent, captured at 2× (figures 1 to 13). The iPhone 16 is one of the supported phones (`docs/game-spec.md` section 12), and this is the size the spec says to check it at. Figure 14 is the full screen of a home-screen web app, 852 × 393, and figure 15 the smallest supported screen, 568 × 300.
- All touches were real touch events: taps and drags.
- Chromium doesn't emulate the notch, so the safe-area insets are 0 here. On a real iPhone the left and right columns move in by the inset.
- WebKit isn't installed in this environment, so this is not Safari's renderer.
- The planning, Council and Gift timers were lengthened in the copy of `packages/server/src/config.ts` that the browser loaded, so that each screen stayed up long enough to capture. That's why the timers in the screenshots read in the hundreds of seconds. Nothing else was changed, and nothing of it is committed.

**TFT:**
- TFT is a native app, and there's no phone in this environment to run it on. I haven't put TFT's screenshots in this repository.
- Its layout comes from Riot's patch notes and mobile announcement, its *Follow the Fix* tracker, and guides. They are listed under Sources.
- Riot has never published a full description of the mobile HUD, and most guides describe the PC client. Where a TFT detail comes from the PC client or from memory rather than a mobile source, it's marked *(unconfirmed on mobile)*. These are worth checking on a device.
- If you add your own TFT captures next to the figures here, the comparison becomes direct.

## The layouts side by side

The schematics below use the same colours for the same jobs:
- gold: economy;
- purple: shop;
- blue: stage, traits and HP;
- green: other players;
- red: items;
- grey: system.

![TFT mobile, planning, shop open (schematic)](../screenshots/mobile-vs-tft/wire-tft.svg)

![LOTR Tactics compact layout, planning, shop drawer open (schematic)](../screenshots/mobile-vs-tft/wire-lotr.svg)

| Element | TFT mobile | LOTR Tactics compact layout |
|---|---|---|
| Stage and round | Top centre: "3-2" with the round icons and a phase timer. | Top centre: seals only; the round's name is in the tooltip. |
| Timer | In the stage tracker. Fixed timers, no Ready. | In the bottom strip, as one button with Ready. |
| HP | Your HP is in the player list. | A tile at the top left, and on your medallion. |
| Units on the board | *(unconfirmed on mobile)* | A tile at the top left ("1/2"), gold while there's room. |
| Traits | Left edge, icons that expand when tapped. | Left edge: icon and "1/2", scrolling. |
| Other players | Right edge: portraits with HP; tap one to look at that board. | Right edge: medallions two to a row with HP; tap one to look at that board. |
| Shop | Opens by itself each round and has a toggle. It sits along the bottom, with Buy XP and Reroll inside it. | A drawer above the strip that opens by itself each planning. Buy XP and Reroll are on the strip. |
| Lock | At the shop's right end. | At the drawer's right end. |
| Level, XP, gold | Over the shop. | On the strip. |
| Items | Their own inventory panel, near the bench *(placement unconfirmed on mobile)*. | Two columns of chips under the traits, scrolling. |
| Tactician | Little Legend on the board; walks to orbs and to the carousel. | None. Items and Council picks arrive directly. |
| Fight controls | None (live multiplayer). | Speed and Skip. |
| Damage | A sword icon opens the combat stats; mobile also has a combat recap. | A meter handle at the foot of the left column opens a drawer. |
| Camera | Essentially fixed; pinch to zoom *(source: fan wiki, 2020)*. | One finger off the units turns it; two fingers pinch and pan; a double tap resets. |
| Orientation | Landscape only. | Landscape only, with a cover screen in portrait (figure 16). |

## Walkthrough

### Planning and the shop

![Figure 1. Planning, shop drawer open](../screenshots/mobile-vs-tft/01-planning-shop-open.webp)

*Figure 1. Round 1-1 with the shop drawer open.* The drawer covers the bottom third of the board, and the bench is entirely beneath it. The five cards are large: portrait, cost gem, name and trait icons. The strip below holds the level, gold, the timer with Ready, Buy XP (greyed out), Reroll and the Shop button.

TFT's mobile shop also opens on its own at the start of every round (Riot's mobile announcement). Riot's *Follow the Fix* lists two open mobile issues: "owned champions are easy to miss in the shop" and "the Planning banner covers the mobile shop". Our cards do mark a merge (figures 1b and 4), which helps with the first. Nothing on our card says how many copies you already own short of a merge.

![Figure 1b. A card that would merge](../screenshots/mobile-vs-tft/02b-merge-hint.webp)

*Figure 1b. Two Pippins bought.* The third Pippin's card has a gold frame and a ★★ badge, because buying it makes a 2★ Pippin. This is the one place the shop shows what you own.

![Figure 2. Planning, shop drawer closed](../screenshots/mobile-vs-tft/02-planning-shop-closed.webp)

*Figure 2. The same round with the drawer closed.* Now the bench shows: Háma and the 2★ Pippin, merged from three purchases. The bench sits right at the bottom edge, just above the strip. The units are small.

![Figure 3. Dragging a unit: the strip becomes the sell zone](../screenshots/mobile-vs-tft/03-drag-sell.webp)

*Figure 3. Dragging Háma from the bench.* The strip turns into a single "Sell Háma +1" target across the whole width. TFT sells by dropping onto the shop or the XP and Reroll area. Patch 18.3 fixed sells "above the XP/Reroll UI", and a clearer mobile sell indicator is targeted for 19.2. Ours is already explicit about the price.

![Figure 4. Round 3: level 3, Gifts button and an upgrade highlighted](../screenshots/mobile-vs-tft/04-shop-round3.webp)

*Figure 4. A later planning (stage 2).* Several things are visible here:
- The level tile now shows "2/6 XP" with a bar.
- A Gifts button with a badge has joined the strip.
- Háma's card has a gold frame and a star badge, because buying it would merge.
- The stage tracker shows the whole stage as seals: the red one is the current PvP round and the green one a PvE round.

TFT's "3-2" is easier to read than our seals. On our page, the seals' meaning is only in their tooltip.

![Figure 5. A compact card's warning, cut off](../screenshots/mobile-vs-tft/05-card-warning-truncated.webp)

*Figure 5. Cards you can't afford.* At 734 pixels wide the red label is already cut off to "Not enoug…". A small bug: "No gold" or a gold icon would fit.

### Camera

![Figure 6. One finger on the empty board turns the camera](../screenshots/mobile-vs-tft/06-camera-turned.webp)

*Figure 6. A drag that starts off the units turns the camera.* This was a drag meant for a unit that started a few pixels away from it. TFT's mobile camera doesn't turn. A phone screen leaves little room for error, so tilting the board by accident is easy. A double tap on the board puts it back, but nothing on screen says so.

### Information: units, traits, items

![Figure 7. A unit's card](../screenshots/mobile-vs-tft/07-unit-card.webp)

*Figure 7. A tap on Háma on the bench shows his card,* beside him. The card holds his role, traits, stats, ability with its mana bar and star-level numbers. It takes about half the screen's width and most of its height, which the spec allows for the compact layout. It stays until the next tap. In TFT a press on a champion opens its info panel at the side of the screen *(unconfirmed on mobile)*.

![Figure 8. Trait tooltip](../screenshots/mobile-vs-tft/08-trait-tip.webp)

*Figure 8. A tap on a trait shows the trait's tooltip.* It lists the breakpoints and every unit with the trait, with their costs; the unit you own is lit. It is about as wide as half the screen and covers the middle of the board while it's open. TFT's trait tooltip on mobile works the same way: tap to expand.

### Looking at another board

![Figure 9. Looking at Bot 3's board](../screenshots/mobile-vs-tft/09-scouting.webp)

*Figure 9. A tap on a medallion shows that player's board.* A bar names the player with their HP, level, board count and gold, and has a "Your board" button. The medallion being looked at is ringed in red. TFT also scouts by a tap on a portrait. Our bar makes the way back explicit.

### Fights

![Figure 10. A fight](../screenshots/mobile-vs-tft/10-fight.webp)

*Figure 10. A fight in progress.* The speed (1×) and skip buttons appear at the top right. The meter handle (the blade icon) appears at the foot of the left column. Health bars carry the mana bar underneath, and damage numbers float above. TFT shows no speed or skip controls in a live match; ours make sense offline and against bots.

![Figure 11. The damage meter on a phone](../screenshots/mobile-vs-tft/11-fight-meter.webp)

*Figure 11. The damage meter's drawer, opened from the blade button in the left column,* over the left of the board, with Dealt, Taken and Healing tabs. TFT opens its combat stats from a sword icon. They show your team first and expand to the enemy's.

### Gifts of Lothlórien and the Council

![Figure 12. A Gift offer](../screenshots/mobile-vs-tft/12-gift-offer.webp)

*Figure 12. The Gift offer at 2-1.* Three text cards and a single reroll for the whole offer sit between the edge columns. The traits and players stay in view, but the board is covered. TFT's augment screen differs in three ways:
- each card has an icon and its own reroll;
- the screen has a minimise button;
- the board stays usable behind it (18.3 fixed dragging on the bench "when the Augment Armory is open").

Our cards have no art, so the three choices read alike at a glance.

![Figure 13. The Council](../screenshots/mobile-vs-tft/13-council.webp)

*Figure 13. The Council at 2-4, on your turn.* Nine options fit without scrolling. Each shows its cost, name, trait icons and the item it brings, and the bot that took it. The traits, the players and the bench stay in view. The same countdown, 292, appears twice: in the panel's header and on the strip. One of them could go. TFT's equivalent, the carousel (Shared Draft), is played on the board: you walk your Little Legend to a champion. Ours is a panel, which is faster to read and easier on a small screen. It loses the carousel's spectacle and the race between players.

### Other screen sizes

![Figure 14. Full screen on iPhone 16](../screenshots/mobile-vs-tft/14-fullscreen-852x393.webp)

*Figure 14. The same page at 852 × 393, as a home-screen web app with no Safari bars.* iPhone Safari has no Fullscreen API for pages, so this size needs the home-screen install. TFT always has the full screen. In Safari the page loses 50 pixels of height to the bars, about 13% of the height.

![Figure 15. The smallest supported screen](../screenshots/mobile-vs-tft/15-smallest-568x300.webp)

*Figure 15. The smallest supported screen, 568 × 300.*

![Figure 16. Portrait cover](../screenshots/mobile-vs-tft/16-portrait.webp)

*Figure 16. Held upright, the page shows a cover asking you to turn the phone.* TFT is landscape only too.

## Recommendations

In order of how much they'd help:

1. **Let the bench show while buying.** There are three ways to do it:
   - lift the board and bench above the drawer while it's open, by moving the planning camera up;
   - or make the drawer a single row of smaller cards over the board's front, not over the bench;
   - or at least put the number of copies owned on each card ("2/3").

   This is the change most likely to make the phone feel like TFT, and it addresses the problem Riot also lists for its own shop.
2. **Write the round as text.** For example "2-4" in or under the current seal, keeping the other seals beside it. TFT players read "3-2" without thinking.
3. **Give the Gift offer a "Hide" switch,** so the board shows behind it and can be arranged, as TFT's augment screen can. Consider an icon per Gift; this is art work for `low-poly-artist` or the item art pipeline.
4. **Make an accidental camera turn harder:**
   - widen the reach within which a press counts as on a unit, or
   - require a longer movement before one finger turns the camera, or
   - show a small "reset view" button once the camera has moved.

   TFT doesn't let the camera turn at all.
5. **Fix the cut-off "Not enough…" label** on compact cards (figure 5): a gold icon with a strike-through, or "No gold", fits.
6. **Show the Council's countdown once** (figure 13). Space is tight in the compact layout, and the strip's timer is enough.
7. **Look at unit size on phones.** The planning camera could frame the player's half and the bench more tightly in the compact layout. The opponent's half is empty in planning anyway. This would also help with recommendation 1.
8. **Check on real devices,** with the iPhone notch and Safari's bars. `docs/game-spec.md` already notes this is only checked in emulation.

## Sources

- Riot, *Teamfight Tactics mobile update* (2020): the shop opens automatically each round and can be toggled; items have a dedicated panel; touch emotes; tablets later. <https://teamfighttactics.leagueoflegends.com/en-gb/news/riot-games/teamfight-tactics-mobile-update>
- Riot, *TFT Unreal migration FAQ* and patch 18.1 notes (August 2026): mobile controls kept; the Shared Draft (carousel) returns. <https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/faq-tft-unreal-migration/>, <https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-18-1/>
- Riot, patch 18.3 notes: mobile sell fix above the XP and Reroll buttons, and bench drag fixed while the Augment Armory is open. <https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-18-3/>
- Riot, patch 18.7 notes: mobile graphics Auto mode, resolution setting, 30 fps default on some devices. <https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-18-7/>
- Riot, *Follow the Fix*: open mobile issues ("owned champions are easy to miss in the shop", "Planning banner covers the mobile shop"); the clearer sell indicator targeted for 19.2. <https://followthefix.teamfighttactics.leagueoflegends.com/en-us/>
- League of Legends Wiki, *TFT: Augment*: three options at 2-1, 3-2 and 4-2, with a reroll for each card. <https://wiki.leagueoflegends.com/en-us/TFT:Augment>
- Mobalytics, *TFT mobile tips*: tap a portrait to scout; a sword icon opens the combat stats. <https://mobalytics.gg/blog/tft/tft-mobile-how-to-play-tips-tricks/>
- tft.ninja, *The board* (PC): traits on the left, players on the right, stage at the top. <https://tft.ninja/guides/getting-started/the-board>
