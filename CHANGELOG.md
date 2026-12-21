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
  6. Run `pnpm check`.

---

## 0.2.0 (unreleased)

### Units

- **New** Large units can't be knocked back, swapped or thrown; the rest of the ability still lands.
- **Changed** Sam's Loyal swaps places with the ally with the lowest Health % within 2 hexes and heals it for 0.8 H, in place of shielding himself and the nearest ally.
- **Changed** Grishnákh's Sneak executes an enemy it leaves below 15% Health.
- **Changed** The Ringwraith's Black Breath silences its target for 3 s in place of a 1.5 s stun.
- **Changed** Boromir's Horn of Gondor taunts enemies within 2 hexes for 2 s in place of his shield.
- **Changed** Théoden's Forth Eorlingas! knocks the enemies it hits back 1 hex in place of a 1 s stun.
- **Changed** Treebeard's ability is Hoom, hom!: he throws his target onto the largest group of enemies, for 1.0 D to it and to the enemies next to where it lands, in place of Boulder's 1.5 s stun. A Large target is too big to lift, so he throws a boulder there instead.
- **Changed** Sauron's Sweep knocks the enemies it hits back 2 hexes in place of a 1 s stun.
- **Nerf** Grishnákh's Sneak: 1.4 D → 1.2 D.
- **New** Gríma (1-cost, Isengard, Sorcerer and Sage): Wormtongue deals 0.8 D magic damage to the enemy with the most mana, and it loses 40 mana.
- **New** Shagrat (2-cost, Mordor, Guardian and Captain): Captain of the Tower deals 0.7 D to adjacent enemies, and he gains +20 Armor and Magic Resist for the rest of the fight, stacking.
- **New** The Olog-hai (4-cost, Mordor, Guardian, Large): Troll's grip seizes the farthest enemy within 3 hexes, drags it next to him and smashes it for 1.2 D.
- **New** The Mouth of Sauron (4-cost, Mordor, Sorcerer and Sage): The Herald's tokens deals 0.8 D magic damage to the target and enemies next to it, and they fall into Despair for 4 s, dealing 25% less damage.
- **Changed** Uglúk is an Archer and a Captain with Range 3, no longer a Guardian Tank. Bred for war makes Isengard allies within 2 hexes, Uglúk included, unstunnable for 3 s and gives them +25% Attack Speed for 4 s, in place of his shield and 4 s of stun immunity.
- **Changed** Gothmog's Unleash the Orcs buffs Mordor allies, in place of Orcs.
- **Changed** Frodo's Sting deals ×1.5 against Mordor and Isengard units, in place of Orc units.
- **Changed** Grishnákh, Gorbag and Gothmog are Mordor; Lurtz, Sharku, Uglúk and Saruman are Isengard. Bilbo and Elrond are Sages too, Galadriel is a Sage in place of a Sorcerer, and Saruman is a Sorcerer and a Sage.
- **New** Glóin (1-cost, Dwarf, Captain): Cleaving blow strikes the target for 0.9 D true damage.
- **New** Bandobras (2-cost, Hobbit, Rider): Bullroarer swings his club at the target for 1.2 D and knocks it back 2 hexes.
- **New** Arwen (3-cost, Elf, Rider and Sage): Evenstar gives the ally within 2 hexes with the lowest Health %, Arwen included, Grace for 5 s: the next damage that would kill it leaves it at 1 Health instead, and it heals 1.0 H. An execute goes through Grace, and a new Grace replaces an old one. On the One Ring's bearer at Grip, Grace saves it but heals it only if the bearer gave itself the Grace.
- **New** Alatar (3-cost, Istari, Sorcerer): Blue fire's bolt bounces between 4 enemies up to 2 hexes apart, 0.6 D magic damage each.
- **New** Shelob (5-cost, Mordor, Burglar, Large): Sting of Shelob stuns the target for 1.5 s, then poisons it for 4 s: 0.4 D true damage a second, which goes on if she falls, and while poisoned it is Wounded, healing 50% less. A poison's damage can't crit or be dodged, and neither the poison nor Wounded is a control effect, so a Hobbit that shrugs the stun is poisoned all the same. In overtime, Wounded's cut and overtime's multiply.

### Traits

- **Changed** Hobbit: stout hearts shrug off the first control effects an enemy puts on a Hobbit, silences, taunts, knockbacks and throws as well as stuns.
- **New** Isengard (2/4: Gríma, Lurtz, Sharku, Uglúk, Saruman): the breeding pits gain 1 / 2 stacks each round your fight starts with Isengard active, kept for the game; while the trait is active, Isengard units deal +1% damage and have +15 Health for each stack.
- **New** Sage (2/4/6: Gríma, Bilbo, Elrond, the Mouth of Sauron, Galadriel, Saruman): when a Sage's ability goes off, the non-Sage ally holding the most items gains 10 / 20 / 35 mana.
- **Changed** The Orc origin is Mordor, its grunts and breakpoints as they were; Orc grunts are Mordor units.
- **Changed** Dark Lord's +15% damage goes to Mordor and Nazgûl units, so no longer to Lurtz, Sharku and Uglúk, who are Isengard.
- **Changed** Istari has 2 units, Gandalf and Radagast, with Saruman gone to Isengard.
- **Changed** Hobbit: stout hearts shrug off pulls too.
- **Changed** Hobbit, Elf, Dwarf and Istari have a unit more than their top breakpoint, with Bandobras, Arwen, Glóin and Alatar: 7, 5, 4 and 3 units. Rider has 8 units, Captain 10, Sorcerer 8 and Sage 7.
- **Changed** Mordor and Burglar have a unit more than their top breakpoint, with Shelob: 7 units each, and Burglar has a 5-cost.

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
- **Changed** Bots value Isengard for the breeding pits: more the earlier in the game they can start it, and more for each stack already in their pits, so a bot that starts it early keeps it.
- **Changed** A bot keeping the unit the Nazgûl would hunt out of its front row counts its breeding pits stacks in working out which unit that is.

### Interface

- **Changed** Settings, a gear in place of the top bar's ☰, opens a panel with Sound, Display and Game tabs, and Leave game under each in a game. Free camera and Performance stats are under Advanced in the Game tab.
- **Changed** The top bar's buttons look the same on the menu as in a game.
- **Fix** Ticks in the settings and the name of the chosen battle music can be read in a game again.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you are Ready, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, even if you reload the page, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, even if you reload the page, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons. A lesson's card keeps clear of your board, bench, shop, tiles, traits and the Gift and Council choices, and lets clicks and drags through to what is under it.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, even if you reload the page, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons. The first planning's lessons end with Ready, and if you do nothing for a while, Ready pulses and Gandalf reminds you to press it. A lesson's card keeps clear of your board, bench, shop, tiles, traits and the Gift and Council choices, and lets clicks and drags through to what is under it.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, even if you reload the page, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons. The first planning's lessons end with Ready, and if you do nothing for a while, Ready pulses and Gandalf reminds you to press it. His rune in the top bar shows his last lesson again, or brings him back after No more lessons, which asks first. A lesson's card keeps clear of your board, bench, shop, tiles, traits and the Gift and Council choices, and lets clicks and drags through to what is under it.
- **New** The first game: Play asks "First game?" until you finish a game or choose a normal one, and Learn to play starts one at any time. Nothing moves on until you pick or press Ready, even if you reload the page, the bots play gentler, and Gandalf gives lessons: short lines the first time something comes up, such as your first pair of copies or your first Council, each pointing at what it is about with a dashed frame or ring, with Got it and No more lessons. The first planning's lessons end with Ready, and if you do nothing for a while, Gandalf points at your next step: a unit to place or buy, a Gift or Council pick, or Ready, which pulses. His rune in the top bar shows his last lesson again, or brings him back after No more lessons, which asks first. A lesson's card keeps clear of your board, bench, shop, tiles, traits and the Gift and Council choices, and lets clicks and drags through to what is under it.
- **Changed** Gifts have metallic frames in their tier colour. Gift choices, the Codex, damage meter and About screen share the shop’s dark panels and fine borders. Both Compendium looks use the same headings and search controls. Lórien keeps its light pages.
- **Changed** The round tracker, player list, traits, level, gold, timer and tooltips now match the shop. A gold rim marks the current round.
- **Changed** The lobby and shop now share the Council’s lighting. Shop cards have thinner frames and more room for long names, and the item tray and recipes use matching dark panels.
- **Changed** The board dims as three illustrated Gift cards appear. Each shows its tier emblem, when it acts and its effect, with key numbers highlighted. Click a card or press 1, 2 or 3 to choose it. Hide is now See the board.
- **Changed** The menu is a landing screen: the title large on the left, your name as a player's card, Play as a gold banner, then Create lobby and Join under "Play online", with key art on the right and the versions along the bottom.
- **Changed** A fight no longer starts the moment it appears: both sides stand still for a second, then each side's Gifts take their turns, a second each, with their plaques, and only then do the opening leaps and first moves play out. The fight step is longer to allow for it.
- **Changed** The results after a fight last 6 seconds instead of 4: they stay at full strength for 4.5 seconds instead of 3, then fade out completely instead of staying half-seen over the board. The fight step is 2 seconds longer to allow for it.
- **New** See the board on the Council puts it away so your board shows, and Back to the Council brings it back; it also comes back when your turn starts or ends. The B key does the same there and on the Gift offer, and both show it.
- **New** A Recipes button beside your items opens a grid of what every pair of components makes, ticking the items you can make now and counting them on the button.
- **New** The menu has a News panel: posts on each version and other news, the newest open, with some of a version's new units, each its portrait, cost and traits, and a link to the full changelog; not in small windows.
- **New** The Compendium: a book button in the top bar, or H, opens a drawer of every unit, with its stats and ability at each star level, every trait, the recipe grid and every item, the statuses and who gives them, and the rules and keys in short, with a search. It doesn't pause the game. Its look, the dark codex or Lórien's light pages, is chosen under Compendium in the Settings.
- **New** The menu shows the protocol version beside the game's version, as `v0.1.0 · protocol 1`.
- **New** Copy fight link, in the Settings while your fight plays and in its results, copies a link that plays the fight again in the fight viewer, for a bug report.
- **New** The fight viewer plays a fight from a link, with a note saying it came from a game, from another version's game, which may play out differently, or that the link is broken and why.
- **New** Performance stats, a switch in the Settings and beside the fight viewer's clock, shows a panel with the frame rate, frame times and a graph of them, how long the graphics card takes where the browser can tell, what is drawn, where each frame's time goes, and in a game the connection's round trip and traffic. Copy stats copies it all for a bug report. It is off until you turn it on, and remembered.
- **Changed** Shop cards show each trait as a hexagon badge in the trait's own colour, icons only, beside the unit's name on the strip along the bottom; hovering a card still names its traits.
- **Changed** In fights, the far side's health bars end in a forked swallowtail and the near side's stay square, so the sides can be told apart without telling green from red.
- **Changed** A unit card's raised and lowered stats, and a trait count that reaches a new level, have a small triangle pointing up or down as well as their green or red.
- **New** When something goes wrong on the play page or in the fight viewer, a small panel says so, sends an error report to the server, and can copy the report.
- **Changed** The end of the game is a screen over the whole page, in two halves: on the left the round it ended in, your place with its medal, who beat you in your last fight, and the standings, the top three on a podium with each player's strongest unit and active traits; on the right your Fellowship, the board you ended the game with, four cards to a row with each unit's star level and items, your last fight's MVP with its share of your board's damage, and your active traits in the metal of the level they reached.
- **Changed** The Council of Elrond is a screen over the whole page. A chip at the top says whose turn it is, with your seconds in it, or which pair is choosing. The pick order is a row of seals, a pair to each bracket, each pair numbered and marked once it has picked or while it picks; a seal becomes the unit its player took, with its item. The options are tall cards, five to a row, filled by their unit's portrait, with the cost on a diamond and the item they bring in large, and a taken option has its picker's wax seal stamped on it as the pick comes. The One Ring's option smoulders and a Ring of Power's has a gilded double frame.
- **New** Isengard and Sage have icons, colours and tooltips of their own on the trait tracker, and Mordor an icon of its own, Barad-dûr, in place of the Orc's face.
- **New** Hovering a trait on the trait tracker highlights its units: a sigil, a ring with the trait's icon, turns under each unit on the board and bench that counts towards it, and the shop's cards with the trait take a frame with its badge, with the trait's badge grown on their strip.
- **New** The trait tracker's Isengard row shows your breeding pits' stacks, or the player's you are looking at, and its tooltip what they give; the Sage tooltip names the unit your Sages would feed; the Nazgûl tooltip's prey counts your stacks.
- **New** A unit in Despair has the broken circlet among the icons on its label, and its card says how much less damage it deals.
- **New** The event log has lines for pulls, mana drains, Despair and Sages feeding, saying when a feed was wasted.
- **New** The fight viewer has a shadow board with Isengard's and Mordor's units, and Pits fields for each team's breeding pits stacks, which fight links keep.
- **New** A unit with Grace has the Evenstar, a gem in a crescent, among the icons on its label, and its card names who gave it and what it heals.
- **New** The event log has lines for Grace, and a save's line, marked as a death's is, says whose Grace saved the unit at 1 Health; the damage meter counts a save's hit without its overkill and Grace's heal as healing by the unit that gave it.
- **New** The fight viewer has a gaps board with Glóin, Bandobras, Arwen and Alatar.
- **New** A Wounded unit has a cracked heart among the icons on its label, and a unit card in a fight lists each poison on the unit, with its poisoner and damage a second, and Wounded, with how much less healing it receives.
- **New** A poison's damage number has a drop of venom before it. The event log has lines for a poison, Wounded and each tick of a poison's damage, which names whose poison it was, and a heal on a Wounded unit says so; the damage meter counts a poison's damage for its poisoner, after its death too.
- **New** The fight viewer has a lair board with all seven Mordor units, Shelob among them.
- **Changed** The loading screen before a game waits only for what round 1-1 can show: the 1-cost units and their portraits, the goblins, the arena, and the item components' and Smith's Tongs' art. Everything else loads behind it while you play, cheapest units first; a unit you see before its model has arrived stands in as a pawn for a moment.
- **Changed** Browsers keep the game's models, arenas, portraits, item art and music between visits, and download them again only when they change, so the game starts much sooner the second time.
- **Changed** Smith's Tongs are no longer in the item tray, where they looked like an item: they hang on an iron rack of their own beside it, under "Take off items", and the rack keeps their empty place, which says you have none, once they are used. Another player's are set apart after their items in the bar over their board.
- **Changed** The board count moves from the top-left corner into the level's tile above the shop, beside your XP. While your board has room for more units in planning it turns red, pulses and says how many, such as "+1 free", even with nothing on the bench to fill them.
- **Changed** The camera on the play page stays where it starts, behind your back row. A Free camera switch in the Settings lets the mouse turn, pan and zoom it as before, and locking it again puts it back.
- **Removed** The play page no longer supports phones and tablets: the compact layout, touch controls, the cover asking to turn the device to landscape, the Full screen switch and adding the game to the home screen are gone. Phones and tablets are to get apps of their own later.
- **Removed** The play page's fight speed button and Skip fight: your fight plays at normal speed to its end. The fight viewer keeps its speed control, pause and single steps.
- **Fix** Fights and planning run much more smoothly: a frame of a fight takes about 40% of the time it did, and the first ability of each kind no longer freezes the fight for most of a second.
- **Fix** While a unit that can be sold is dragged, the shop's cards dim with the rest of the shop bar, and fade further while it is over the bar.
- **Fix** A unit dragged to a new place, or onto the shop to sell it, no longer shows back where it was for a moment before moving there or going.
- **Fix** The fight viewer's top bar keeps every control on screen from 1280 pixels wide: where one row can't hold them all, the playback controls take a second row, and the clock no longer wraps.
- **Fix** A unit card's name too long for one line no longer runs under its traits: the banner grows to fit it, and the name has more room before it wraps, so the Mouth of Sauron's fits on one.
- **Fix** An item, the One Ring or Smith's Tongs being dragged no longer jumps away from the pointer when the reason it can't go somewhere, such as a unit with no items to take off, appears under it.
- **Fix** The results no longer open as soon as your own fight ends while other players' fights are still on: your units celebrate or idle on the board until every fight of the round has ended, and then everyone's results open together.

### Art and animation

- **New** Units cast a soft shadow at their feet, on the board and the bench, so they stand on the ground rather than float over it.
- **New** A back light in each arena's colour picks out the edges of every unit, so units stand out from the board and the scenery behind them: red-orange in Mordor, cold blue in Moria.
- **Changed** Sauron raises the Ring, then drives his fiery mace forward and keeps it at chest height through the hit.
- **Changed** Units run more steadily and flow into attacks. Melee fighters finish their swing before stepping back and recover sooner if they move away. Aragorn now cuts diagonally across his target and raises Andúril to finish his ability.
- **Changed** Melee fighters and mounts push off, plant their feet through the hit and step back to their hex. Shelob shifts her weight between pairs of legs.
- **Changed** Gimli, Glóin, Balin, Éowyn, Gothmog, Sam and Shagrat swing through their overhand strikes without jerking the elbow at impact. Glóin raises his axe smoothly after his ability lands.
- **Changed** The Gifts' marks at the start of a fight play more slowly, each in its own turn, so each reads: a stat Gift's sweep and rings, the fireworks, Light of Valinor's columns and the Horn's rings.
- **Changed** Abilities that strike an area leave their marks longer: a telegraphed hex's flash as it lands, the shockwave and the ally wave, a signature strike's burning wave, dust and cracks, and a horn's blast, dust and columns.
- **Changed** Summons erupt: the seams of their hex flash white-hot, a roaring column of fire bursts up with embers, rocks and a ring of fire, and the grunt rises out of the ground inside it, glowing and cooling. The Mordor trait's grunts and Gothmog's Unleash the Orcs come this way.
- **Changed** A unit immune to stuns wears an iron skin: riveted plates of steel light close up it from the feet over a hex of iron, a stun that bounces off flares them with sparks as its gold stars break, and as it ends the plates peel away in falling flakes. Uglúk's Bred for war and Miruvor have it.
- **Changed** A unit that can't be targeted goes into the unseen: it burns away from the feet up into motes of pale light, with a dark ripple across the ground, and stays only as a faint wavering outline with motes drifting round it until the motes rush back and it forms again. Frodo's Slip away, the One Ring's bearer at the start of a fight and Orcrist have it.
- **Changed** Spell bolts fly as living fire in their ability's colour: kindled in the caster's hand, a roiling ball white-hot at its heart trails fire and smoke and lights the ground as it passes, then bursts on each unit it strikes, catching and burning on it a moment and leaving a scorch and embers. Alatar's Blue fire and the Ringwraith's Black Breath have it.
- **Changed** A blow struck at the hexes round its striker, in a cone or on an area lands as a cataclysm: its hexes heat up as grit lifts off the ground, a trail of fire sweeps round the striker, a burning shockwave crosses the ground with dust and flying rock, and the hexes flash white-hot and cool to glowing cracks. Gimli's And my axe!, Dáin's Iron Hills, Gandalf's You shall not pass and the Balrog's Whip of flame are among them.
- **Changed** A horn sounds as one: gold light gathers at the caster's hand, then a dome of rippling air and light bursts out over the hexes it reaches, throwing up dust, a column of light rises from each ally it rallies as it gets there, and a chain of light snaps out to each enemy it taunts. Boromir's Horn of Gondor and Gamling's Horn of the Hornburg have it, as do the rallies of Balin, Uglúk and Gothmog.
- **Changed** Buffs, slows and Armor or Magic Resist cuts each have their own living aura in place of the same thin ring: a buffed unit stands in a turning circle of runes and a column of light, its armour lit; a slowed one on spreading frost, ice spikes round its feet; a weakened one on scorched, glowing ground, its armour cracked and flaking.
- **Changed** Lifesteal shows as a ribbon of gold light torn out of the unit struck into the unit that drinks it, its health bar filling as it arrives. Gollum's bites rip shards from his target and feed a gold ring turning at his feet, brighter with every bite.
- **Changed** An ability's heal shows as one: a circle of runes turns under the healer as it gathers the light, ribbons of light whip to each unit it heals, and a sigil blooms under each with a column of rising light and motes, while its health bar fills and glows.
- **Changed** A shielded unit stands in an aegis of living light: it pops in, drops on in a column of light when an ability gives it, ripples and sparks where blows strike it, dims, cracks and flickers as it wears, and bursts into shards when it is used up.
- **New** Key art on the menu: Gandalf, Aragorn, Legolas, Gimli, Frodo and Éowyn at 3★ before the Balrog, rendered from their models, their faces lit and their heads raised to meet it, with embers rising.
- **New** Fights show the new control effects: knocked-back units slide away, Sam and his ally trade places, a thrown unit flies with Treebeard's lob, an execute slashes across the unit it finishes, a silenced unit's mana bar greys, and a unit's card names its silence and its taunter.
- **Changed** The far side's red on the edges of telegraphs and aim lines, and on the mark over the Nazgûl's prey, is the same red as its health bars.
- **New** Models for Gríma, Shagrat, the Mouth of Sauron and the Olog-hai at every star level, with idles and victories of their own, and their portraits on shop cards.
- **New** Models for Glóin, Alatar, Bandobras on a horse smaller than the Men's and Arwen on white Asfaloth at every star level, with idles and victories of their own, Bandobras's full swing and Arwen's raised hand for their abilities, and their portraits on shop cards.
- **New** A model for Shelob at every star level, a huge spider rearing and scuttling on eight legs, striking with her fangs and curling her sting under her for Sting of Shelob; at 2★ she wears the leavings of her prey in her web, at 3★ she rears over a bundle bound in her cords; and her portrait on shop cards.
- **Changed** Isengard's units wear its pale bone white: Lurtz, Uglúk, Gríma and now Sharku, whose portrait is redrawn in it, as Lurtz's and Uglúk's are.
- **Changed** Uglúk draws a yew bow in place of his cleaver and shield, at every star level, with a quiver at his hip; his 2★ war-horn hangs at his left hip.
- **Changed** Aragorn has a new, finer model at every star level: a cut face and beard, layered hair, his hood down on a cloak that falls in folds, his coat open over his jerkin, laced bracers, a buckled sword belt and scabbard, and Andúril and the White Tree banner remade, and at 3★ his winged crown and Arwen's standard too. His portrait on shop cards is redrawn from it.
- **Changed** Every other unit has a new, finer model at every star level too, at Aragorn's level of detail, and its portrait on shop cards is redrawn from it. The Riders' horse is remade with Éomer's, so Arwen, Bandobras, Gamling, Théoden, Khamûl and the Witch-king ride the new one, and their portraits show it. The Eye's Nazgûl, built on the Ringwraith, is remade with him. The menu's key art is drawn again from the new models.
- **Changed** Mordor is the high-poly arena that was Mordor 2b, and Mordor 2 and Mordor 2b leave the arena list; a browser that had either picked shows Mordor.
- **New** Fights show Grace: a pale gem in a crescent glints at the chest of a unit with Grace, arriving on a fall of light; when Grace saves the unit, its health bar stops at a sliver, the gem bursts into rays of white light and the fight holds on it a moment, then the bar fills with the heal. Alatar's Blue fire is a sea-blue bolt.
- **New** Fights show the poison: drops of venom gather at a poisoned unit's chest and fall to the ground, leaving small rings, until the poison ends or the unit dies, or a still bead under reduced motion. A poison's tick doesn't jolt the unit as a blow does.
- **New** Mordor moves: embers rise off its rivers of fire and its cracks, ash falls, the fire breathes and lights its banks, the air shimmers over it, and smoke and steam drift on the wind from Mount Doom, all kept clear of the board. Under reduced motion it holds still, and an Ambience switch, after the arenas in the play page's Settings and beside the Arena select in the viewer, holds it still for good, sparing the graphics card.
- **New** Fights show the new units' effects: the Olog-hai's chain dragging a unit to him, or reaching it and snapping back when it can't be moved; the mana Gríma drains as a pale chunk off the bar and a wisp flying to him; a broken circlet hanging over a unit in Despair; and a thread of light from each Sage to the unit it feeds, with the mana gained glowing on its bar, fainter and without the glow when the mana is wasted.

- **New** An About link on the menu opens a panel saying the game is an unofficial, non-commercial fan project, not affiliated with or endorsed by the owners of The Lord of the Rings, with links to its source code, licence and credits.
- **Fix** Shield Wall's and High Ground's sweep at the start of a fight lights only the row the Gift reaches, the front row or the back row, rather than the team's whole half.

### Sound and music

- **New** A Master volume for all sound. Click the speaker in the top bar to mute, or hover over it to change Master; its waves show how loud it is.
- **New** Basic attacks have sounds in your fight, by kind of weapon: blades, heavy weapons, spears, beasts' claws and fangs, Treebeard's wood, and arrows, sling stones and bolts as they leave and land. Crits, dodges and hits a shield takes all of each sound different. Your own team's attacks lead; the other team's are quieter. The Effects volume covers them.
- **New** Gríma, Shagrat, the Olog-hai and the Mouth of Sauron have ability sounds of their own, in place of ones borrowed from other units.
- **New** Glóin, Alatar, Bandobras, Arwen and Shelob have ability sounds of their own, in place of ones borrowed from other units.
- **New** Winning or losing your fight plays music in place of the short sting: the call to arms answered in brass and choir for a Victory, broken off onto a tolling bell for a Defeat. The battle music fades out under it and comes back after. With the music off, the stings play as before; a Draw keeps its sting.

### Online play

- **New** A page left open from before the game was updated reloads itself to the new version as it connects, once, and rejoins its game; with no game to rejoin, its menu says the game was updated. A page from another protocol version that can't update this way is turned away with a message instead of playing.
- **New** If the page would play your fight out differently from the server, it doesn't show it: the results come at once, saying so, instead of a fight that didn't happen.
- **Changed** Play against bots is played on the game server, as a lobby with you alone in it that starts at once, so it needs the server like any other game. A reload rejoins it. `play.html#bots` starts one straight away.
- **Changed** In a Council, bots pick one at a time, about a second and a half apart, so you can watch each pick come in, instead of every bot ahead of you having picked before the panel opens.
- **Changed** Making more than 10 games a minute from one connection is refused for a moment.
- **Changed** A game that hits an error on the server ends with a message, back to the menu, instead of stopping the server and every game on it.
- **Removed** Offline games against bots, which ran in the page, and the `play.html#seed=7` links that started one.
- **Fix** The server sends the unit portraits and the music with their proper file types.
- **Fix** A game whose people have all left or been knocked out no longer holds up every other game on the server while the bots finish it. A game everyone has left closes without being played on, and one a knocked-out person is still watching finishes over a second or two, showing them the standings as it goes.
- **Fix** A request for a malformed address on the game server's WebSocket no longer stops the server and every game on it.
- **Fix** A player could work out a game's seed from the fight seeds sent after its first round, and from it everyone's shops and Gift offers to come. Seeds are now too long to guess, and nothing a player is sent gives them away.

## 0.1.0 (2026-12-06)

The game as it stood when this changelog started, not listed here.
