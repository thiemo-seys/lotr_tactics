# Changelog

What changes in the game for the people who play it: new content, changed rules and numbers, and fixes. Changes that don't show in the game, such as refactors, tests, docs and tooling, get no line. The protocol between the client and the server has its own version and changelog, `PROTOCOL-CHANGELOG.md`.

## How to keep it

- A change someone would notice in the game adds its line under the unreleased version, in the same commit.
- Group lines by area, in this order, and leave out an area with no lines:
  - **Units**: the roster and units' stats and abilities.
  - **Traits**
  - **Items**, with Smith's Tongs.
  - **Gifts of Lothlórien**
  - **The One Ring and the Rings of Power**
  - **Shop, economy and rounds**: the pool, gold, XP, the schedule, Councils and damage to players.
  - **PvE rounds**: monsters and loot.
  - **Bots**: how bots play.
  - **Interface**: the play page and the fight viewer, their panels, tooltips, controls and layouts.
  - **Art and animation**: models, clips, arenas, effects and item art.
  - **Sound and music**
  - **Online play**: lobbies, matches and what people see of them.
- Start each line with a tag, and list a section's lines in this order:
  - **New**: something that wasn't in the game.
  - **Changed**: works differently.
  - **Buff** or **Nerf**: a number made better or worse for whoever has the thing, with the old and new values, such as `Gimli: Armor 40 → 45`. Every number change gets a line, placeholders included.
  - **Removed**: taken out of the game.
  - **Fix**: a bug fixed.
- Write lines for a player: what changed in the game, not in the code. Use content names from `docs/design.md` and terms from `docs/glossary.md`.

## Versions

- The version is the `version` in the root `package.json`, which the play page's menu shows.
- While the game is at 0.x, a release that adds or changes content or rules raises the minor version (0.2.0 to 0.3.0); one with only fixes raises the patch (0.2.0 to 0.2.1).
- The unreleased version's heading says `(unreleased)`.
- Each released version has a post in the menu's news: `NEWS` in `packages/client/src/news.ts`, newest first, a title and a few lines for the people who play on what the version brings, with at most 3 of the units it adds. The unreleased version can have a post too, shown on the menu as in development; once it has one, the post stays true to its changelog lines as they change, though it need not list each one. `test/news.test.ts` fails when a released version has no post, and when a post's units aren't among its version's **New** units; it can't tell whether a post covers what its version brings.
- To release a version, do all of this in one commit:
  1. Read its lines here from the top, and bring them up to date with the game as it is: each line says what the version brings, not the fixes along the way to it.
  2. Write its news post, or bring the one it has up to date with those lines: what it says is still true, and its points cover the version's main additions.
  3. Replace `(unreleased)` with the release date, as `(2027-01-15)`, and set the root `package.json`'s `version` to its number.
  4. If `PROTOCOL-CHANGELOG.md` has an unreleased protocol version, its heading names this release, as `(game 0.2.0)`.
  5. Open the next version above it, as `## 0.3.0 (unreleased)`.
  6. Run `pnpm bot-numbers`, so the statistics compare people with this version's bots (`docs/data-spec.md` section 5.1).
  7. Run `pnpm check`.
- Tag a release once its commit is on `main` and CI has passed there, not before: merging by rebase gives the commit a new hash. `gh release create v0.2.0 --target <commit> --title "0.2.0: <the post's title>" --notes-file <file>` makes the tag, `v` and the version, and the GitHub release, whose notes are the news post and a link to this file. A server runs a tag, not `main`, so a version in an error report always means the same code (`README.md`, Deploying).
- A tag never moves. A fault in a release is fixed in a patch: branch from its tag, release the fix there with its own line, post and tag, and bring the fix to `main` too.

---

## 0.3.0 (unreleased)

### Units

- **Changed** Legolas: Flurry is now Shield-surf. He slides on a shield up to 3 hexes away from enemies, keeping his target in range, and looses his 5 arrows on the way at the enemies near his path, his target first. A lone enemy still takes all five.
- **Changed** Units no longer chase one enemy around the board: when their target is out of range, they go for whichever enemy they can attack soonest, starting with any already in range. Nazgûl still hunt their prey, and taunted units their taunter.
- **Nerf** Skirmishers (Grishnákh, Merry, the Ringwraith, Bilbo, Gollum and Frodo), who now spend more of the fight fighting: base Health 500 → 450 and Attack Damage 55 → 50, before cost and star level.

### Traits

- **Changed** Burglars leap to the farthest enemy at the start of a fight, then fight whoever is near, instead of crossing the board for the farthest enemy after every kill.

### Shop, economy and rounds

- **Changed** The interest and base income of the round after a Council come as the Council starts, so the results of the fight before it show them. The amounts stay the same.

### Interface

- **New** A fight against another player opens with who it is against: both crests, levels and names, for a second. Crossed swords mark your opponent in the players list until the next round, with a dashed outline when you fight a ghost of their board.
- **New** On phones and tablets, the screen stays on during a game, Back closes what is open instead of leaving the game, and opening the page again takes you back to the game you were in.
- **Changed** The menu has two large buttons, Play against bots and With friends, which has Create lobby, joining with a code and the open lobbies. Your name and the settings, sound among them, are behind the circle in the top right corner. The news is behind its own button, with a dot while there is a post you haven't opened. In a narrow window the menu is one column that scrolls.
- **Changed** In planning, the enemy's half of the board is darkened and hatched, with a bright line along the front, so you can see at a glance where your units can go. It gets darker while you drag a unit, and clears for the fight.
- **Changed** With Mirror of Galadriel, hovering your level or the Gift's badge on it compares your level's own shop odds with the ones the Mirror gives you, marking which go up or down. At level 9 the badge says your shop already has the best odds.
- **Fix** A fight keeps going while you are in another browser tab: you come back to the moment it has reached, or to its results, instead of where you left it. The stage tracker shows how the rounds you missed went.
- **Fix** Once you are knocked out, you keep spectating between fights too, following the same player through planning and Councils, instead of being sent to the end screen each round. The end screen opens when the game is over, or when only bots are left in it.

### Art and animation

- **Changed** The Mordor arena is now its painting in 3D, with the free camera too: the board stands on a ledge above the burning plain, among black crags and war banners, with the Eye watching from Barad-dûr. The lava glows, the Eye flickers and the banners sway, unless Ambience is off.

### Online play

- **New** Open lobbies: a lobby's host can open it to everyone, and With friends on the menu lists the open lobbies with their host and how many of the 8 seats are taken, to join with a click. Lobbies start unlisted, and codes and links work as before.
- **New** Accounts, on a server set up for them: sign in with Discord from the menu, pick a name nobody else can have, and use it on any device. A tick beside a name in a lobby and in the list of open lobbies shows it is an account's. Playing without one works as before.
- **New** The end screen offers to keep a game you played without an account: sign in there and the game is added to it.
- **New** Profile pictures: choose one of 24 characters for your account. It shows on the menu, the leaderboard and your open lobbies, and a new account starts with one at random.
- **New** Match history, behind your picture on the menu: your past games with your place, board and traits, each opening to its standings and your final board, level, items, traits and Gifts.
- **New** Leaderboard, always open on the menu: everyone with an account ranked by a rating, with a full table of their average place, wins and games. Games count when at least two people in them are signed in, leaving early counts as 8th, and a rating is provisional for the first 5 games. The end screen shows how a game changed your rating, or why it didn't count.
- **New** Someone signed in who joins a lobby they already have a seat in gets that seat back, from another device or in a game that has started too.
- **New** A server can keep data about its games, anonymous unless you are signed in, such as boards, places and how long they took, to balance and improve the game. The menu says so when it does, with a link to a Privacy page.
- **Changed** A game against bots waits for you when your connection drops, you close the page or you put your phone away. Nothing happens in it for up to 10 minutes, less if the server is full, and planning or a Council goes on with the time it had left, at least 10 seconds.
- **Changed** In a game with other people, losing your connection no longer hands your seat to a bot at once. The bot acts for you only when planning or your Council turn runs out of time, so a short absence costs nothing. If planning ran out without you, it keeps your seat until you are back.
- **Changed** The page keeps trying to reconnect for 10 minutes instead of 15 seconds, says so while it does, and is back at once when you return to it. The fight goes on from the moment it has reached, not from its start.
- **Fix** Reloading the page on a poor connection could throw you out of your game.
- **Fix** Losing the connection after a game has ended no longer takes its end screen away.

## 0.2.0 (2026-12-22)

### Units

- **New** Gríma (1-cost, Isengard, Sorcerer and Sage): Wormtongue deals 0.8 D magic damage to the enemy with the most mana, and it loses 40 mana.
- **New** Glóin (1-cost, Dwarf, Captain): Cleaving blow strikes the target for 0.9 D true damage.
- **New** Shagrat (2-cost, Mordor, Guardian and Captain): Captain of the Tower deals 0.7 D to adjacent enemies, and he gains +20 Armor and Magic Resist for the rest of the fight, stacking.
- **New** Bandobras (2-cost, Hobbit, Rider): Bullroarer swings his club at the target for 1.2 D and knocks it back 2 hexes.
- **New** Arwen (3-cost, Elf, Rider and Sage): Evenstar gives the ally within 2 hexes with the lowest Health %, Arwen included, Grace for 5 s: the next damage that would kill it leaves it at 1 Health instead, and it heals 1.0 H. An execute goes through Grace, and a new Grace replaces an old one. On the One Ring's bearer at Grip, Grace saves it but heals it only if the bearer gave itself the Grace.
- **New** Alatar (3-cost, Istari, Sorcerer): Blue fire's bolt bounces between 4 enemies up to 2 hexes apart, 0.6 D magic damage each.
- **New** The Olog-hai (4-cost, Mordor, Guardian, Large): Troll's grip seizes the farthest enemy within 3 hexes, drags it next to him and smashes it for 1.2 D.
- **New** The Mouth of Sauron (4-cost, Mordor, Sorcerer and Sage): The Herald's tokens deals 0.8 D magic damage to the target and enemies next to it, and they fall into Despair for 4 s, dealing 25% less damage.
- **New** Shelob (5-cost, Mordor, Burglar, Large): Sting of Shelob stuns the target for 1.5 s, then poisons it for 4 s: 0.4 D true damage a second, which goes on if she falls, and while poisoned it is Wounded, healing 50% less. A poison's damage can't crit or be dodged, and neither the poison nor Wounded is a control effect, so a Hobbit that shrugs the stun is poisoned all the same. In overtime, Wounded's cut and overtime's multiply.
- **New** Large units can't be knocked back, swapped, pulled or thrown; the rest of the ability still lands.
- **Changed** Grishnákh, Gorbag and Gothmog are Mordor; Lurtz, Sharku, Uglúk and Saruman are Isengard. Bilbo and Elrond are Sages too, Galadriel is a Sage in place of a Sorcerer, and Saruman is a Sorcerer and a Sage.
- **Changed** Sam's Loyal swaps places with the ally with the lowest Health % within 2 hexes and heals it for 0.8 H, in place of shielding himself and the nearest ally.
- **Changed** Grishnákh's Sneak executes an enemy it leaves below 15% Health.
- **Changed** The Ringwraith's Black Breath silences its target for 3 s in place of a 1.5 s stun.
- **Changed** Boromir's Horn of Gondor taunts enemies within 2 hexes for 2 s in place of his shield.
- **Changed** Uglúk is an Archer and a Captain with Range 3, no longer a Guardian Tank. Bred for war makes Isengard allies within 2 hexes, Uglúk included, unstunnable for 3 s and gives them +25% Attack Speed for 4 s, in place of his shield and 4 s of stun immunity.
- **Changed** Frodo's Slip away deals ×1.5 against Mordor and Isengard units, in place of Orc units.
- **Changed** Théoden's Forth Eorlingas! knocks the enemies it hits back 1 hex in place of a 1 s stun.
- **Changed** Gothmog's Unleash the Orcs buffs Mordor allies, in place of Orcs.
- **Changed** Treebeard's ability is Hoom, hom!: he throws his target onto the largest group of enemies, for 1.0 D to it and to the enemies next to where it lands, in place of Boulder's 1.5 s stun. A Large target is too big to lift, so he throws a boulder there instead.
- **Changed** Sauron's Sweep knocks the enemies it hits back 2 hexes in place of a 1 s stun.
- **Nerf** Grishnákh's Sneak: 1.4 D → 1.2 D.

### Traits

- **New** Isengard (2/4: Gríma, Lurtz, Sharku, Uglúk, Saruman): the breeding pits gain 1 / 2 stacks each round your fight starts with Isengard active, kept for the game; while the trait is active, Isengard units deal +1% damage and have +15 Health for each stack.
- **New** Sage (2/4/6: Gríma, Bilbo, Arwen, Elrond, the Mouth of Sauron, Galadriel, Saruman): when a Sage's ability goes off, the non-Sage ally holding the most items gains 10 / 20 / 35 mana.
- **Changed** The Orc origin is Mordor, its grunts and breakpoints as they were; Orc grunts are Mordor units.
- **Changed** Dark Lord's +15% damage goes to Mordor and Nazgûl units, so no longer to Lurtz, Sharku and Uglúk, who are Isengard.
- **Changed** Hobbit: stout hearts shrug off the first control effects an enemy puts on a Hobbit, silences, taunts, knockbacks, pulls and throws as well as stuns.
- **Changed** With the new units, Mordor, Hobbit, Burglar and Sage have 7 units each, Elf 5, Dwarf 4 and Istari 3, a unit more than their top breakpoint. Captain has 10, Rider and Sorcerer 8 each. Burglar has a 5-cost, Shelob.

### Items

- **Fix** A Dragon-helm that kills the last enemy ends the fight at once: its holder's Elven Cloak, Nenya, Vilya and Hands of the King no longer heal or shield after it that second.

### Gifts of Lothlórien

- **New** The Black Gate, a Mithril crest for Mordor, and The Red Book, a Gold crest for Sage.
- **Changed** Pits of Isengard is the Isengard crest, in place of the Orc crest.

### Shop, economy and rounds

- **Changed** The pool holds 702 copies, with 9 units at every cost, so a given unit shows up in the shop a little less often.
- **Changed** A 3★ leaves your shop: while you own a unit at 3★, on the board or the bench, your shop no longer offers it and nor do your Gifts' units, so the other units of its cost come up more often for you. Its copies stay in the pool for everyone else, a Council still offers it, and selling it brings it back from your next roll.

### Bots

- **New** In a first game the bots play gentler: they stay a level lower, roll later and less, chase one trait, and leave Captains' files, the Nazgûl's prey, Smith's Tongs and Gift rerolls alone, so a new player usually finishes in the top 4.
- **Changed** Bots value Isengard for the breeding pits: more the earlier in the game they can start it, and more for each stack already in their pits, so a bot that starts it early keeps it. They count those stacks in working out which unit the Nazgûl would hunt.

### Interface

- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, even if you reload the page, the bots play gentler, and Gandalf gives lessons: your first fight a step at a time, then short lines the first time something comes up, such as your first pair of copies or your first Council. If you do nothing for a while, he points at your next step. His rune in the top bar shows his last lesson again, or brings him back after No more lessons.
- **New** Watch other players' fights: while the fights play, click a player in the players list to see their fight from their side, at the moment it has reached. Escape, your own row or Your fight takes you back. Once you are out, each round opens on the fight of a player still in, in place of the No fight card.
- **New** The Compendium: a book button in the top bar, or H, opens a drawer of every unit, with its stats and ability at each star level, every trait, the recipe grid and every item, the statuses and who gives them, and the rules and keys in short, with a search. It doesn't pause the game. Its look, the dark codex or Lórien's light pages, is chosen under Compendium in the Settings.
- **New** A Recipes button beside your items opens a grid of what every pair of components makes, ticking the items you can make now and counting them on the button.
- **New** Click a unit to take it in hand, then click a hex or bench slot to put it there, as well as dragging it. Escape, a right click or a click anywhere else puts it back. Dragging a unit over the enemy's half of the board says why it can't go there.
- **New** Hovering a trait on the trait tracker highlights its units: a sigil, a ring with the trait's icon, turns under each unit on the board and bench that counts towards it, and the shop's cards with the trait take a frame with its badge.
- **New** Isengard and Sage have icons, colours and tooltips of their own on the trait tracker, and Mordor an icon of its own, Barad-dûr, in place of the Orc's face. Isengard's row shows your breeding pits' stacks, or the player's you are looking at, and the Sage tooltip names the unit your Sages would feed.
- **New** Units show their new statuses among the icons on their labels: a broken circlet for Despair, the Evenstar for Grace and a cracked heart for Wounded. Their cards say what each does, who gave it where that matters, and each poison's damage a second. A poison's damage numbers have a drop of venom before them.
- **New** The damage meter counts a poison's damage for its poisoner, after its death too, and Grace's heal for the unit that gave it.
- **New** See the board on the Council puts it away so your board shows, and Back to the Council brings it back; it also comes back when your turn starts or ends. The B key does the same there and on the Gift offer.
- **New** The menu has a News panel: posts on each version and other news, with some of a version's new units and a link to the full changelog; not in small windows.
- **New** The menu shows the protocol version beside the game's version, as `v0.2.0 · protocol 2`.
- **New** An About link on the menu opens a panel saying the game is an unofficial, non-commercial fan project, not affiliated with or endorsed by the owners of The Lord of the Rings, with links to its source code, licence and credits.
- **New** Copy fight link, in the Settings while your fight plays and in its results, copies a link that plays the fight again in the fight viewer, for a bug report. The viewer says when a link comes from another version's game, which may play out differently, or is broken and why.
- **New** When something goes wrong on the play page or in the fight viewer, a small panel says so, sends an error report to the server, and can copy the report.
- **New** Performance stats, a switch in the Settings and beside the fight viewer's clock, shows a panel with the frame rate, what each frame's time goes on, and in a game the connection's round trip and traffic. Copy stats copies it all for a bug report.
- **New** The fight viewer has three more boards, shadow, gaps and lair, with the new units, and Pits fields for each team's breeding pits stacks. Its event log has lines for pulls, mana drains, Despair, Sages feeding, Grace, poison and Wounded.
- **Changed** The game has one look, of dark panels and fine gold borders, across the menu, lobby, shop, round tracker, players list, traits, tooltips and damage meter. Shop cards have thinner frames and more room for long names, and a gold rim marks the current round.
- **Changed** The menu is a landing screen: the title large on the left, your name as a player's card, Play as a gold banner, then Create lobby and Join under "Play online", with key art on the right and the versions along the bottom.
- **Changed** Settings, a gear in place of the top bar's ☰, opens a panel with Sound, Display and Game tabs, and Leave game under each in a game.
- **Changed** The Gift offer dims the board as three illustrated cards appear, framed in the metal of their tier. Each shows its tier emblem, when it acts and its effect, with key numbers highlighted. Click a card or press 1, 2 or 3 to choose it. Hide is now See the board.
- **Changed** The Council of Elrond is a screen over the whole page. A chip at the top says whose turn it is, with your seconds in it, or which pair is choosing. The pick order is a row of seals, a pair to each bracket; a seal becomes the unit its player took, with its item. The options are tall cards with their unit's portrait, cost and item, and a taken option has its picker's wax seal stamped on it as the pick comes. The One Ring's option smoulders and a Ring of Power's has a gilded double frame.
- **Changed** The end of the game is a screen over the whole page. On the left are your place with its medal, who beat you in your last fight, and the standings, the top three on a podium. On the right is your Fellowship: the board you ended the game with, your last fight's MVP and your active traits.
- **Changed** A fight no longer starts the moment it appears: both sides stand still for a second, then each side's Gifts take their turns, a second each, with their plaques, and only then do the opening leaps and first moves play out. The fight step is longer to allow for it.
- **Changed** The results after a fight last 6 seconds instead of 4: they stay at full strength for 4.5 seconds instead of 3, then fade out completely instead of staying half-seen over the board. The fight step is 2 seconds longer to allow for it.
- **Changed** Shop cards show each trait as a hexagon badge in the trait's own colour, icons only, beside the unit's name; hovering a card still names its traits.
- **Changed** In fights, the far side's health bars end in a forked swallowtail and the near side's stay square, so the sides can be told apart without telling green from red.
- **Changed** A unit card's raised and lowered stats, and a trait count that reaches a new level, have a small triangle pointing up or down as well as their green or red.
- **Changed** Smith's Tongs are no longer in the item tray, where they looked like an item: they hang on an iron rack of their own beside it, under "Take off items", and the rack keeps their empty place once they are used. Another player's are set apart after their items in the bar over their board.
- **Changed** The board count moves from the top-left corner into the level's tile above the shop, beside your XP. While your board has room for more units in planning it turns red, pulses and says how many, such as "+1 free", even with nothing on the bench to fill them.
- **Changed** The camera on the play page stays where it starts, behind your back row. A Free camera switch, under Advanced in the Settings' Game tab, lets the mouse turn, pan and zoom it as before, and locking it again puts it back.
- **Changed** The loading screen before a game waits only for what round 1-1 can show. Everything else loads behind it while you play, cheapest units first; a unit you see before its model has arrived stands in as a pawn for a moment.
- **Changed** Browsers keep the game's models, arenas, portraits, item art and music between visits, and download them again only when they change, so the game starts much sooner the second time.
- **Removed** The play page no longer supports phones and tablets: the compact layout, touch controls, the cover asking to turn the device to landscape, the Full screen switch and adding the game to the home screen are gone. Phones and tablets are to get apps of their own later.
- **Removed** The play page's fight speed button and Skip fight: your fight plays at normal speed to its end. The fight viewer keeps its speed control, pause and single steps.
- **Fix** Fights and planning run much more smoothly: a frame of a fight takes about 40% of the time it did, and the first ability of each kind no longer freezes the fight for most of a second.
- **Fix** The results no longer open as soon as your own fight ends while other players' fights are still on: your units celebrate or idle on the board until every fight of the round has ended, and then everyone's results open together.
- **Fix** A unit dragged to a new place, or onto the shop to sell it, no longer shows back where it was for a moment before moving there or going.
- **Fix** While a unit that can be sold is dragged, the shop's cards dim with the rest of the shop bar, and fade further while it is over the bar.
- **Fix** An item, the One Ring or Smith's Tongs being dragged no longer jumps away from the pointer when the reason it can't go somewhere, such as a unit with no items to take off, appears under it.
- **Fix** The fight viewer's top bar keeps every control on screen from 1280 pixels wide: where one row can't hold them all, the playback controls take a second row, and the clock no longer wraps.

### Art and animation

- **New** Each arena is a battlefield of its own: painted scenery fills the view behind the board, the grid is laid into its ground, and your bench stands between its landmarks, golden horses in Edoras, forges in Moria, domed lanterns in Osgiliath, stone lions in the Ruins, crystal lamps in Lothlórien and braziers in Mordor. With Free camera on, the arena is in 3D, its ground marked with an emblem of its own.
- **New** Mordor moves: embers rise, ash falls, and smoke and steam drift on the wind from Mount Doom, all kept clear of the board. With Free camera on, and in the fight viewer, its fire breathes and lights its banks too, and the air shimmers over it. An Ambience switch, after the arenas in the Settings and beside the Arena select in the viewer, holds it still, as reduced motion does.
- **New** Models for the nine new units at every star level, with idles and victories of their own, and their portraits on shop cards.
- **New** Units at 3★ move and fight in full, in their book outfits, where they stood still before, each with an idle and a victory of its own as who it has become; banners and long cloaks fly.
- **New** A unit coming up to 3★ strikes its pose from the books as the gold shell cracks off it, then takes up its fighting stance.
- **New** Key art on the menu: Gandalf, Aragorn, Legolas, Gimli, Frodo and Éowyn at 3★ before the Balrog, with embers rising.
- **New** Fights show the new control effects: knocked-back units slide away, Sam and his ally trade places, a thrown unit flies with Treebeard's lob, an execute slashes across the unit it finishes, a silenced unit's mana bar greys, and a unit's card names its silence and its taunter.
- **New** Fights show the new units' effects: the Olog-hai's chain dragging a unit to him, or snapping back when it can't be moved; the mana Gríma drains flying to him; a broken circlet hanging over a unit in Despair; and a thread of light from each Sage to the unit it feeds.
- **New** Fights show Grace: a pale gem in a crescent glints at the chest of a unit with Grace; when Grace saves the unit, its health bar stops at a sliver, the gem bursts into rays of white light and the fight holds on it a moment, then the bar fills with the heal.
- **New** Fights show the poison: drops of venom gather at a poisoned unit's chest and fall to the ground, leaving small rings, until the poison ends or the unit dies.
- **New** Units cast a soft shadow at their feet, on the board and the bench, and a back light in each arena's colour picks out their edges, so they stand on the ground and out from what is behind them.
- **Changed** Every unit has a new, finer model at every star level, and its portrait on shop cards is redrawn from it. The Riders' horse is remade too.
- **Changed** Isengard's units wear its pale bone white: Lurtz, Uglúk, Gríma and now Sharku.
- **Changed** Uglúk draws a yew bow in place of his cleaver and shield, at every star level, with a quiver at his hip.
- **Changed** Units run more steadily, and melee fighters and mounts push off, plant their feet through the hit and step back to their hex, finishing their swing first and recovering sooner if they move away. Overhand strikes no longer jerk at the elbow.
- **Changed** Aragorn cuts diagonally across his target and raises Andúril to finish his ability. Sauron raises the Ring, then drives his fiery mace forward and keeps it at chest height through the hit.
- **Changed** The Gifts' marks at the start of a fight play more slowly, each in its own turn, and abilities that strike an area leave their marks longer.
- **Changed** Summons erupt: the seams of their hex flash white-hot, a roaring column of fire bursts up with embers, rocks and a ring of fire, and the grunt rises out of the ground inside it, glowing and cooling.
- **Changed** A unit immune to stuns wears an iron skin: riveted plates of steel light close up it from the feet, a stun that bounces off flares them with sparks, and as it ends the plates peel away in falling flakes.
- **Changed** A unit that can't be targeted goes into the unseen: it burns away from the feet up into motes of pale light and stays only as a faint wavering outline until the motes rush back and it forms again.
- **Changed** Spell bolts fly as living fire in their ability's colour, trailing fire and smoke, then burst on each unit they strike and leave a scorch and embers. Alatar's Blue fire and the Ringwraith's Black Breath have it.
- **Changed** A blow struck at the hexes round its striker, in a cone or on an area lands as a cataclysm: a trail of fire sweeps round the striker, a burning shockwave crosses the ground with dust and flying rock, and the hexes flash white-hot and cool to glowing cracks.
- **Changed** A horn sounds as one: a dome of rippling air and light bursts out over the hexes it reaches, a column of light rises from each ally it rallies, and a chain of light snaps out to each enemy it taunts.
- **Changed** Buffs, slows and Armor or Magic Resist cuts each have their own living aura in place of the same thin ring: a buffed unit stands in a turning circle of runes and a column of light, a slowed one on spreading frost, and a weakened one on scorched, glowing ground.
- **Changed** Lifesteal shows as a ribbon of gold light torn out of the unit struck into the unit that drinks it. Gollum's bites feed a gold ring turning at his feet, brighter with every bite.
- **Changed** An ability's heal shows as one: a circle of runes turns under the healer, ribbons of light whip to each unit it heals, and a sigil blooms under each while its health bar fills and glows.
- **Changed** A shielded unit stands in an aegis of living light: it ripples and sparks where blows strike it, dims, cracks and flickers as it wears, and bursts into shards when it is used up.
- **Changed** The far side's red on the edges of telegraphs and aim lines, and on the mark over the Nazgûl's prey, is the same red as its health bars.
- **Removed** The arenas Mordor 2 and the first Mordor: Mordor is now the one that was Mordor 2b.
- **Fix** Shield Wall's and High Ground's sweep at the start of a fight lights only the row the Gift reaches, the front row or the back row, rather than the team's whole half.
- **Fix** A unit that merged while the game was in a background tab shows its new model when you come back, rather than its old one until your board next changed.

### Sound and music

- **New** Winning or losing your fight plays music in place of the short sting: the call to arms answered in brass and choir for a Victory, broken off onto a tolling bell for a Defeat. The battle music fades out under it and comes back after. With the music off, the stings play as before; a Draw keeps its sting.
- **New** Basic attacks have sounds in your fight, by kind of weapon: blades, heavy weapons, spears, beasts' claws and fangs, Treebeard's wood, and arrows, sling stones and bolts as they leave and land. Crits, dodges and hits a shield takes all of each sound different. Your own team's attacks lead; the other team's are quieter. The Effects volume covers them.
- **New** The nine new units have ability sounds of their own.
- **New** A Master volume for all sound. Click the speaker in the top bar to mute, or hover over it to change Master; its waves show how loud it is.

### Online play

- **New** A page left open from before the game was updated reloads itself to the new version as it connects, once, and rejoins its game; with no game to rejoin, its menu says the game was updated. A page from another protocol version that can't update this way is turned away with a message instead of playing.
- **New** If the page would play your fight out differently from the server, it doesn't show it: the results come at once, saying so, instead of a fight that didn't happen.
- **Changed** Play against bots is played on the game server, as a lobby with you alone in it that starts at once, so it needs the server like any other game. A reload rejoins it. `play.html#bots` starts one straight away.
- **Changed** In a Council, bots pick one at a time, about a second and a half apart, so you can watch each pick come in, instead of every bot ahead of you having picked before the panel opens.
- **Changed** Making more than 10 games a minute from one connection is refused for a moment.
- **Changed** A game that hits an error on the server ends with a message, back to the menu, instead of stopping the server and every game on it.
- **Removed** Offline games against bots, which ran in the page, and the `play.html#seed=7` links that started one.
- **Fix** A player could work out a game's seed from the fight seeds sent after its first round, and from it everyone's shops and Gift offers to come. Seeds are now too long to guess, and nothing a player is sent gives them away.
- **Fix** A game whose people have all left or been knocked out no longer holds up every other game on the server while the bots finish it. A game everyone has left closes without being played on, and one a knocked-out person is still watching finishes over a second or two, showing them the standings as it goes.
- **Fix** A request for a malformed address on the game server's WebSocket no longer stops the server and every game on it.
- **Fix** The server sends the unit portraits and the music with their proper file types.

## 0.1.0 (2026-12-06)

The game as it stood when this changelog started, not listed here.
