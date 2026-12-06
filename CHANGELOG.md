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
- The unreleased version's heading says `(unreleased)`. To release it, replace that with the release date, as `(2027-01-15)`, set the root `package.json` to its number in the same commit, and open the next version above it.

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

### Traits

- **Changed** Hobbit: stout hearts shrug off the first control effects an enemy puts on a Hobbit, silences, taunts, knockbacks and throws as well as stuns.

### Interface

- **New** The menu shows the protocol version beside the game's version, as `v0.1.0 · protocol 1`.
- **New** Copy fight link, in the top bar's menu while your fight plays and in its results, copies a link that plays the fight again in the fight viewer, for a bug report.
- **New** The fight viewer plays a fight from a link, with a note saying it came from a game, from another version's game, which may play out differently, or that the link is broken and why.
- **Fix** A unit dragged to a new place, or onto the shop to sell it, no longer shows back where it was for a moment before moving there or going.

### Art and animation

- **New** Fights show the new control effects: knocked-back units slide away, Sam and his ally trade places, a thrown unit flies with Treebeard's lob, an execute slashes across the unit it finishes, a silenced unit's mana bar greys, and a unit's card names its silence and its taunter.
- **Changed** The far side's red on the edges of telegraphs and aim lines, and on the mark over the Nazgûl's prey, is the same red as its health bars.

### Online play

- **Changed** Play against bots is played on the game server, as a lobby with you alone in it that starts at once, so it needs the server like any other game. A reload rejoins it. `play.html#bots` starts one straight away.
- **Removed** Offline games against bots, which ran in the page, and the `play.html#seed=7` links that started one.
- **Fix** The server sends the unit portraits, the music and the app manifest with their proper file types.

## 0.1.0 (2026-12-06)

The game as it stood when this changelog started, not listed here.
