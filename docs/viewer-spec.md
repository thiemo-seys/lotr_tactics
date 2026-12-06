# Fight Viewer Spec

A browser tool that runs one fight with `packages/sim` and plays it back in 3D. It is for watching fights while the sim and the numbers are tuned, and it is the first piece of the game client. It replays the sim's events; it never changes the fight.

## 1. Scope

**In scope**

- Pick both boards from presets, plus seed and stage, and run the fight.
- Play it back at 30 ticks per second with pause, single-step and speed control.
- Show the board, units, health, shields, mana, attacks, projectiles, abilities (their wind-up, where they will land, their travel and their impact), statuses, deaths and the result.
- Each unit as its own model for its star level, and each monster and summon as its own model (section 4), playing its clips from the fight's events if it is rigged (section 5).
- A readable event log.
- A damage meter (section 8).

**Out of scope (later)**

- Placing units by drag and drop, the shop and the rest of a round.
- Sound in fights. The viewer is silent; the play page has sounds for its interface, ability sounds in the person's fight, and music (`game-spec.md` section 12, Sound).
- Networking. The viewer runs the sim itself, as the game client will (`sim-spec.md` section 14).
- Phones. The viewer is a desktop tool; the play page is the one that works on phones and tablets (`game-spec.md` section 12, Phones and tablets).

---

## 2. Package

- `packages/client`: Vite, Three.js and TypeScript, using `@lotr-tactics/sim` from the workspace, and the browser-safe part of `@lotr-tactics/server` for the play page.
- `pnpm dev` serves it; `pnpm build` writes a static build to `packages/client/dist`, with the licences of the libraries bundled into it in `dist/licenses.md` (`CREDITS.md`). CI builds it too.
- The client may use time APIs and all of `Math`, and the modules whose job is drawing or the page (below) may use Three.js or the DOM. The sim's determinism rules don't apply, because the client only displays the fight.
- Layout:

```
packages/client/
  index.html       the fight viewer
  play.html        the play page (game-spec.md section 12)
  art/             the models' and arenas' Blender scripts, the rig kit, the clip library and the clash check (art/README.md, sections 3 and 4)
    portraits/     renders the shop cards' portraits from the 1★ models (section 4, Portraits)
    items/         draws the item chips' art, three designs to an item, and picks.json, which chooses one (section 2, Item art)
    music/         the play page's music as scores, rendered with FluidSynth by `pnpm music` (`game-spec.md` section 12, Sound)
    sound-study/   the ability-sound study, which chose each unit's take, and levels.mjs, which measures the takes' loudness for ability-levels.ts
  public/models/   one .glb per unit and star level (<id>, <id>-2, <id>-3), built from art/ and committed, which both pages load
  public/portraits/  one .webp portrait per unit, rendered by art/portraits/ and committed, which the shop cards show
  public/items/    one .svg per item, and one per Corruption tier for the One Ring, written by art/items/ and committed, which the item chips show
  public/arenas/   one .glb per arena, built from art/arenas/ and committed (section 3, Arena)
  public/music/    the play page's music tracks, rendered from art/music/; the page plays them only if they are there
  public/manifest.webmanifest  the play page's web app manifest: landscape, full screen, the name and icons (`game-spec.md` section 12, Phones and tablets)
  public/icons/    the game's icon, as SVG and rendered to PNG for the manifest and the home screen
  src/
    brand.json     the game's name, tagline, notice that it is an unofficial fan project, and source, which vite.config.ts puts into both pages (`%GAME_NAME%` and the like) and the play page's code reads (`docs/ip-swap.md`)
    assets.ts      the one place that knows the folder and extension of the models, portraits, item art, arenas and music in public/ and builds their URLs, which vite.config.ts lists the folders from too (`docs/ip-swap.md`; no Three.js, no DOM)
    main.ts        viewer page setup, controls, URL state
    play.ts        play page setup: connections, keys, the frame loop, and which panels show
    flow.ts        the play page's steps from the game's messages, what it sends back, the timer, a round's results with what it does to the person's HP and gold and who beat them (fights.ts), what the HUD shows while a fight plays, and whose board is on screen (no Three.js, no DOM)
    connection.ts  the WebSocket connection to the game server (server-spec.md section 10)
    fight-link.ts  a fight as a link to the viewer, and reading one (section 6, Fight links)
    loading.ts     what the play page's loading screen waits for before a game shows, and how far it has got (game-spec.md section 12, Loading; no Three.js, no DOM)
    fights.ts      which fight in a round is the person's, which team they played, and who beat them
    boards.ts      preset, PvE round and random boards
    layout.ts      hex and bench positions, and finding the place under a point
    captain-file.ts  which places on the half on screen a Captain's file lights in planning (section 5, The Captain's file; no Three.js, no DOM)
    playback.ts    stepping the fight, what to draw at a moment, and what each unit has done, for animation.ts (no Three.js, no DOM)
    animation.ts   which clip each unit plays at a display time, and how far into it (no Three.js, no DOM)
    effects.ts     which effects of abilities, hits and statuses are live at a display time, and how far through (section 5, Effects; no Three.js, no DOM)
    fx.ts          drawing them: one instanced mesh for each kind of piece, made once, and the two lights the effects use
    drawing.ts     when the scene draws a frame, and when pawns swap for their models (no Three.js, no DOM)
    frame-cap.ts   which of the browser's frames run while the frame rate is capped (no Three.js, no DOM)
    screen.ts      from the page's size, whether it is in portrait and whether it takes the compact layout, and whether the device is a touch device (no Three.js, no DOM)
    gestures.ts    what a touch is from its pointer events: a tap, a long press, a drag, or two fingers for the camera (no Three.js, no DOM)
    models.ts      loading the models, each file once, and a copy for each unit with its own materials and clips
    livery.ts      each unit's, monster's and summon's livery colour, from livery.json, which the art tools read too (section 4, Models; no Three.js, no DOM)
    aim.ts         how far to its left each archer's model points its arrow, so the viewer turns it back to face its target (section 5, Animation; no Three.js, no DOM)
    stars.ts       which model, scale, label height and colours a star level gets (no Three.js, no DOM)
    starup.ts      which units of a player's view have just gone up a star level, the copies they took, and how far each star-up has got (section 4, Star-up; no Three.js, no DOM)
    look.ts        the camera's views and limits, the arenas with each one's lights, fog and grade, the blur, the tiles' stone pattern, and the effects' colours, sizes and times (no Three.js, no DOM)
    arena.ts       loading an arena by its id
    post.ts        the blur, grade and vignette laid over each frame
    tiles.ts       the stone pattern on the board's hexes, in their shader
    scene.ts       Three.js scene, units as models or pawns, playing their clips, the planning view, the marker where a drag would drop, and the unit under the pointer
    units.ts       names and sizes of units, monsters and summons, whether each has an ability, and the star level its model is drawn at
    items.ts       item and Ring of Power colours, and what each item is and does, from the item data
    gifts.ts       Gift tiers and effects from the Gift data, and what the page shows of Gifts in planning: a lasting Gift's total, what a Gift drew, the HUD's badges, the rows row Gifts reach, and The Fellowship's amp before and after a drop (no Three.js, no DOM)
    callouts.ts    a fight's Gift callouts and when each shows, and the part of a mana bar a Gift gave (section 5, Effects, Gifts; no Three.js, no DOM)
    rewards.ts     what a Gift just picked gave at once, where each piece lands, and the arcs they fly along (game-spec.md section 12, The reward arriving; no Three.js, no DOM)
    ring.ts        the One Ring's tier and effects at a Corruption
    traits.ts      what each trait does at each breakpoint, each trait's colour, and the trait tracker's rows from the sim's count
    tips.ts        what each tooltip says: items, rings, Gifts, traits, units and actions
    tip-place.ts   where a tooltip's card goes: above or below what it describes, beside it in the compact layout, clear of a lit Captain's file, inside the window (no DOM)
    abilities.ts   what an ability does, in words, from its steps and the sim's ability values
    hud.ts         the HUD's stats, streak, timer, One Ring status and stage tracker
    shop.ts        how a shop card marks a unit the person already has, and what a click on one does
    tray.ts        the item tray's chips in order, Smith's Tongs, the One Ring and the items, and what dropping each on a unit or a chip asks the game to do (game-spec.md section 12; no DOM)
    portraits.ts   where a unit's portrait is, if it has one
    item-art.ts    where an item's art is, and the One Ring's at each Corruption tier
    players.ts     the players list's rows
    meter.ts       the damage meter's figures for each unit, added up from a fight's events (section 8; no DOM)
    sound.ts       the play page's sound: which sound goes with what, each made from tones, which music track plays, and the settings (game-spec.md section 12, Sound; no DOM, no Web Audio)
    ability-sounds.ts  each unit's ability sound, the take chosen in art/sound-study/, in its cast, release and impact parts (no DOM, no Web Audio)
    ability-watch.ts   when each part of an ability sound plays in the fight on screen, and at what level (no DOM, no Web Audio)
    ability-levels.ts  how loud each unit's ability sound plays, written by art/sound-study/levels.mjs
    icons.ts       the icon set, and the icon for each trait, Gift tier, round type and status
    log.ts         event log text
    audio.ts       playing the sounds, the ability sounds and the music with Web Audio, with the crossfades between tracks
    style.css      the design system and both pages' styles
    livery.json    the factions' colours and each unit's, monster's and summon's livery
    ui/            DOM pieces both pages use
      dom.ts       building elements and icons, `rebuild`, and disabled buttons that still say why
      tooltip.ts   the tooltip card: when it shows, where, and following what it describes
      tip-card.ts  a tooltip's contents
      unit-card.ts a unit's card, the tooltip for a unit (section 4, Unit cards)
      chips.ts     item and ring chips, trait badges and costs
      labels.ts    the overlay above each unit
      callouts.ts  the Gift callouts over the 3D view, from callouts.ts
      float.ts     a floating number: the element CSS2DRenderer positions, and the one in it that pops in
      unit-hover.ts  the card for the unit under the pointer in the 3D view
      frame-cap.ts   the button that caps the frame rate, and remembering the choice
      arena-choice.ts  the Arena setting, the play page's in its top-bar menu and the viewer's select, and remembering the choice
      dropdown.ts    a button that opens a list under it (the play page's top-bar menu)
      touch.ts       fingers' pointer events read by gestures.ts, one touch at a time, handed to tooltips, dragging, the camera and the shop's drawer
      fullscreen.ts  the Full screen switch, and the landscape lock while full screen
      meter.ts       the damage meter's panel, on both pages, from meter.ts (section 8)
      loading-screen.ts  the play page's loading screen: the cover, its bar and caption, from loading.ts
      preload.ts     loading and decoding images ahead of a game, the portraits and item art, for the loading screen
      sound-panel.ts the play page's sound button and its panel: mute, the music and effects volumes, and the battle music
    play/          the play page's parts
      hud-bar.ts      the HUD
      shop-bar.ts     Buy XP, Reroll and Lock, the shop cards with their portraits, the items, Ready on the timer, and selling
      side-panels.ts  the trait tracker, and the players list with the person's Gifts
      viewing-bar.ts  the bar over another player's board, and the way back to the person's own
      panels.ts       the Council, the Gift offer, the end, and the fight's banner
      results.ts      a round's results, and their animation: the outcome's own entrance, the victor of a Defeat, the HP lost, the gold coming in and the fade
      menu.ts         the menu and the lobby screen
      drag.ts         dragging units and items, and what the drop would do, by mouse and by touch
      rewards.ts      a Gift's reward arriving: the card folding into a spark and what it gave flying to where it landed, from rewards.ts
      compact.ts      the portrait cover and the compact layout: moving the overlay's pieces to their compact places, and the room it leaves the board
  test/
```

- Only the modules that draw may import Three.js: models.ts and arena.ts, which load the models and the arenas, post.ts, tiles.ts, scene.ts and fx.ts. Only those, the pieces in ui/ and play/, the two pages' main.ts and play.ts, audio.ts, which plays the sounds and the music, and connection.ts, whose WebSocket connection keeps the tab's seat in its session storage and connects to the page's own host, may use the DOM and the browser's own globals. Every other module uses neither, so it runs in Node and is tested (section 7): flow.ts, loading.ts, playback.ts, animation.ts, effects.ts, callouts.ts, rewards.ts, drawing.ts, frame-cap.ts, screen.ts, gestures.ts, stars.ts, livery.ts, aim.ts, look.ts and the modules from units.ts to log.ts among them. A type from either in a signature, such as an `HTMLElement` or a `PointerEvent`, is fine, since nothing of it is left when the code runs. ESLint enforces this: `eslint.config.js` lists the modules that may import Three.js and those that may use the DOM, so a new module may use neither until it is added to a list, with the reason beside it. The modules that draw, and the pieces in ui/ and play/, are checked in a browser.
- **Look:** both pages share one design system in style.css: a deep slate background with gold accents; tokens for colours, spacing, radii, shadows and motion; buttons (primary, secondary, ghost, danger and icon-only), fields, panels and chips. Headings use Cinzel and everything else Inter, both bundled from `@fontsource` packages, so the built client needs nothing from the network. Text has a contrast of at least 4.5:1, focus shows a gold ring, and motion stops when the system asks for reduced motion. The play page has its own look, Banner & Seal (`game-spec.md` section 12): stitched leather, parchment, ink and wax seals, with tokens of their own. On that page the surface and text tokens turn from slate to leather, so everything drawn from them follows, and its panels, side-panel rows, tooltips, damage meter and fight banner get leather edges and stitching; the fight viewer keeps the slate look.
- **Icons:** inline SVGs from icons.ts, all drawn on one 24-unit grid with a rounded stroke in `currentColor`. Each trait has its own icon, keyed by its id, so a new one fails the typecheck until it has an icon. Icons next to text are hidden from screen readers; buttons with only an icon have a label.
- **Item art:** every item's chip is a small painted picture of the item rather than an icon (item-art.ts, ui/chips.ts): the object itself, shaded in its own materials (steel, gold, wood, glass, cloth) with an ink outline, glints and glows, on a well tinted by the item's colours, with grain and a vignette, in a frame for its kind. A part has a bronze frame with rivets; a finished item a gold one with curled corners and gems in its colour; a Ring of Power a round gold one with four gems. The One Ring has a round dark iron frame in its tier's colour, and the Ring burns hotter at each tier: embers at Burden, flames at Grip, and smoke and taller flames at Betrayal; its chip carries its Corruption in the corner. Smith's Tongs, which aren't an item (`game-spec.md` section 7.7), have a chip of the same kind: a smith's tongs in blackened iron, in a plain square iron frame with no gems, so it isn't taken for a part or a finished item, with their count in the corner when there are more than one. Each picture is drawn on a 64-unit grid by the scripts in `art/items/`, which hold three designs per item; `art/items/picks.json` chooses one, and `pnpm items` writes the chosen designs to `public/items/<id>.svg`, `public/items/one-ring-<tier>.svg` and `public/items/smiths-tongs.svg`, committed like the portraits (`pnpm items --gallery` also writes `art/items/gallery.html`, every design side by side). Chips come in four sizes: 18 px on other players' bars and tooltips' recipes, 22 px in the Council, 32 px at the head of a tooltip, and 44 px in the item tray and while dragging; unit labels draw theirs at 24 px, with the 22 px chip's Corruption badge. The chip names its item for screen readers; the picture itself is decorative.
- **Tooltips:** hovering or focusing anything with a tip shows one card for it (ui/tooltip.ts), laid out from tips.ts: an icon, name and subtitle, a recipe, stats, effects, a trait's breakpoints, a key, and a hint or the reason a button can't be used. A unit's card has a layout of its own (section 4, Unit cards). It stays on screen, follows chips on moving units, never takes the mouse, and hides while something is dragged. Buttons that can't be used now are marked `aria-disabled` rather than disabled, so they can still say why. By touch, a long press or a tap shows the card, and it stays until the next tap (`game-spec.md` section 12, Phones and tablets).
- **Phones and tablets:** the play page has a compact layout for pages at most 500 CSS pixels tall, a cover asking for landscape while the page is taller than wide, hit areas of at least 44 × 44 CSS pixels for touch, and no keys shown on a touch device; `game-spec.md` section 12, Phones and tablets, has the whole of it. The design system's tokens hold the compact sizes, so the pieces follow them rather than each choosing its own.

---

## 3. Board and camera

- **Board:** pointy-top hexes, odd-r offset, matching `sim-spec.md` section 5.
  - Board offset (col, row) sits at `x = √3 × (col + 0.5 × (row mod 2))`, `z = 1.5 × row`, centred on the board.
  - Each hex is a stone tile with a bevelled top edge, its top at 0, set in the arena's dark mortar, which shows in the gaps between them. Each is worn stone (tiles.ts): its colour mottled and grained, crossed by a few hairline cracks, darker and chipped towards its edges, with a border carved in from them and pale scuffs, each tile different, worked out in the shader so it needs no image and stays sharp at any zoom (the strengths in look.ts). The tiles are a little translucent (72% opaque), so the paving under them shows through and the board sits in the arena; they are drawn before anything else translucent, such as a fading unit or the drop marker.
  - Team A's half (rows 0–3) and team B's (rows 4–7) are different stone: the half of the side drawn near in pale sandstone, and the other in a darker, redder stone. Each half alternates two shades by column.
  - The bench's tiles are square, of a darker stone, set into the paving in front of the near side.
- **Camera:** starts behind the near side's back row, looking across the board. The mouse orbits, pans and zooms, within limits (look.ts) that keep it looking down into the arena and never past its edge: at most 60° from straight down, 8 to 24 units from what it looks at, and that point panned along the ground at most 9 from the board's centre, which lets the compact layout's planning view reach the bench above the shop's drawer. Every view the scene starts with is within them. A double click on the board, off the units, puts the camera back where it started. By touch, one finger off the units turns the camera once it has gone 24 CSS pixels, two pinch to zoom and pan, and a double tap puts it back. The camera stays where the person puts it: once a press of theirs has changed it, nothing else moves it, from fight to fight or between planning and fights. The play page starts it higher and further back, so the bench in front of the board fits too (`game-spec.md` section 12). In its compact layout, on a phone in landscape, its start is framed for the screen's shape, from 568 × 300 to the widest phones (look.ts): for fights, so the whole board and the bench fill the room the overlay leaves them; for planning and the Council, the near half and the bench, which draws the person's units bigger, and while the shop's drawer is open, the room above it, where they fit there. Until the person moves it, the camera eases between these starts over 0.4 seconds, or goes at once for a person who asks for less motion.
  - A fight with team B as the near side is drawn turned half round, so that side stands on the near, pale half. The board is symmetric under the turn.

### Arena

The board stands in an arena, as a lens with a shallow focus would see it: the board and bench sharp, the scenery round them softer the further away they are, the whole in close colours of its own, so the units and their health bars are what stand out. There are eight, and the person picks one (Choosing, below). It is only scenery: the sim never sees it, and a fight is the same in any of them.

- **The ruins** (`ruins`, `art/arenas/ruins.py`): a court of old Gondor gone to grass, its paving round and under the board, with frames of mortar along the hexes' edges, ringed by rubble and grass, with broken columns, tumbled drums, walls fallen to rubble and the plinths of two fallen kings beyond, on all four sides, since the camera looks from behind either team's back row. Warm browns.
- **Osgiliath** (`osgiliath`): the ruins' court on the bank of the Anduin at dusk: grass and reeds, the river along the far side and the left, a broken bridge, ruined towers and cypresses across the water. A low orange sun and dusk-blue fog.
- **Edoras** (`edoras`): a paved terrace on a green hilltop, golden grassland falling away, a great hall's gable with gilded horse-head beams, green banners, and the White Mountains in a pale sky-blue haze.
- **Moria** (`moria`): a dark stone platform over a sheer drop in the Dwarrowdelf, bridges to vast pillars rising out of the deep, braziers and glowing silver inlay. Near-black fog and warm firelight.
- **Lothlórien** (`lothlorien`): a glade of pale elven stone among silver mallorn trunks, golden leaves above and underfoot, elanor and niphredil, blue-white lanterns and a flet. Cool blue-green fog.
- **Mordor** (`mordor`): cracked black basalt on the slopes of Orodruin, rivers of fire, glowing cracks, jagged spurs and Orc stakes, with Mount Doom burning and Barad-dûr in the red haze.
- **Mordor 2** (`mordor-fine`) and **Mordor 2b** (`mordor-refined`, the default): two high-poly versions of Mordor, the designs 2 and 2b of a study (`art/mordor-study/`), in the game beside it while playtesting picks one of the three. They have its layout, lights, fog and grade, and are still shaded flat, but every surface is broken into many small facets: bevelled and chipped slabs, fissures, crust floating on the rivers of fire, fractured spurs, and Orc debris and stakes. Mordor 2b, design 2 refined, lays the floor as a pavement of mixed slabs in staggered courses inside a kerb, keeps the fissures' glow away from the board, breaks the rivers' banks into shelves of cooled basalt, and adds two Orc gate pillars and banners of the Red Eye.

The ones with fire, lava, lanterns or inlay have glowing materials, which the viewer draws as they come in the file.

- **Build:** Blender 4.5 LTS, one Python script per arena in `packages/client/art/arenas/`, with what arenas share in `art/arena.py`, exported as glTF binary to `public/arenas/<id>.glb` and committed, as the models are. Faceted like the models (section 4): low-segment shapes, chunky squared stone, shaded flat, no textures. Ambient occlusion is baked into its vertex colours, so corners, gaps and the feet of things are darker. It is exported without normals, and the viewer shades every face flat.
- **Room for the game:** nothing in the court round the board and the bench (|x| < 8.6, |z| < 9.6) stands higher than 0.3, a pebble or a tuft of grass, and nothing under a hex reaches its top. Nothing in the band round the court (|x| < 10.6, |z| < 11.2) stands higher than 1.2, so the cameras over either back row see past it. Taller things stand beyond.
- **Budget** *(placeholder)*: 48,000 triangles; 250,000 for the two high-poly versions of Mordor while they are playtested, whose files are about 5 MB each.
- **Lights:** each arena's own sky and ground colours and its sun, with the sun's colour, strength and direction (look.ts); the ruins' are a warm sky over a brown ground, and a warm, low sun from the near left.
- **Fog:** each arena has its own background colour, and the fog fades into it from 43 units from the camera to the arena's own distance (85 for the ruins, further for the other seven), so the ground never ends at an edge. It starts past the furthest unit, on the board or the bench, from anywhere the camera can go, so it never dims a unit.
- **Over each frame** (post.ts): the scene is drawn into a multisampled texture with its depth, then
  - blurred, across and then down, by how far each pixel is along the ground from what the camera looks at: none within 11, growing smoothly to 8 CSS pixels at 20 and beyond, and on the background. What each view frames, the whole board or the compact planning view's near half, and the bench, is within 11 of its starting point. Pixels in focus count for little in the blur round them, so units don't smear into it.
  - graded, in display colours, by each arena's own grade (look.ts): for the ruins, warmer, a little less saturated and more contrasted; the board and units get 35% of it, so the livery and health bars stay true, and the rest of the arena all of it, as the blur grows.
  - darkened towards the corners by a vignette, by each arena's own strength, to 58% at the furthest for the ruins.
- **In the viewer** (arena.ts): both pages load the chosen arena, in the background, and draw a frame when it arrives; each arena's file loads once, and one that failed to load is tried again the next time it is picked. It never moves, and nothing picks it with the pointer. If it is missing or fails to load, the board stands on the background colour.
- **Choosing** (ui/arena-choice.ts): the play page's top-bar menu has an Arena heading with the eight as a list, the chosen one marked, and the menu stays open while the person picks; the viewer has an Arena select in its top bar. The browser remembers the choice, for both pages, and Mordor 2b is the default, also for a saved choice that is no longer an arena. A choice the person has made stays theirs: a browser that remembers one keeps it. A new choice keeps the arena on screen, with its lights, fog and grade, until the new one has loaded, then swaps them all in one frame; a choice made while another is loading wins over it.

---

## 4. Units

- **Body:** the unit's model for its star level (Models and Star levels below), standing on its tile, with its `team` material in its livery colour (Livery below). A unit looks the same on either side. Its health bar, green for the near side and red for the far side, is what tells the sides apart. `public/models/` is listed when the client is built, so a missing model is never requested. Monsters and summons are drawn as their models too (Models below). Any unit, monster or summon whose model is missing or still loading is a low-poly pawn in one stone colour, the same on both sides. Large pawns are drawn bigger; summons other than the Eye's Nazgûl are smaller pawns.
- **Overlay** above each unit (ui/labels.ts):
  - a gauge in its star level's metal, bronze at 1★, silver at 2★ and gold at 3★, each bevelled light, dark, light:
    - a medallion with its star badge, one icon for the star level (icons.ts), filling most of it: the Star of Elendil, a four-pointed bronze star at 1★, an eight-pointed silver star round a dark setting at 2★, and a gold sunburst of sixteen points with a white gem and a soft glow at 3★. In planning the medallion is all of the gauge. There is no name: a unit is known by its model, and hovering it names it. The same badge, one per copy, marks the copies a person owns on the shop's cards and in a trait's tooltip
    - in fights, its health bar with the mana bar under it, in one frame of the same metal tucked under the medallion's right side. The health bar is green for the near side's units and red for the far side's, with a tick for every 250 Health and a heavier one for every 1000, the shield drawn after it, and after that the pale chunk of health just lost (section 5, Effects)
    - ornament that grows with the star level: at 1★ a thin bronze frame; at 2★ a thicker silver one with a gem on the bar's right end; at 3★ a gold frame thicker again, with a bright edge along its top, the gem, a sunburst of sixteen rays round the medallion, and a soft glow round the whole
    - summons have no star level: a plain dark frame and no medallion
  - its items as chips, each naming its effect when hovered, and the One Ring with its Corruption on the Ring's bearer
  - icons for stun, stun immunity and untargetable, in a row on top, so the gauge doesn't move when one comes or goes
  - in fights, under the health bar, a pip for each shrug a Hobbit's stout heart has left (`combat.state`, `sim-spec.md` section 12.3), each going out as a `shrug` event spends it
  - in fights, a small count with the trait's icon for the stacks of growing power on an Istari and of the tide of battle on a Rohan unit, from the `status` events whose `trait` is `istari` or `rohan` (`sim-spec.md` section 14), from the first stack on
  - Dragging an item, or Smith's Tongs, onto a planning unit lights its medallion gold.
  - Its bottom edge sits at the label height (Star levels below), so it grows upwards, and it holds still through planning and fights. A winner's rises as `victory` fades in, if it has to, to clear its victory pose, and comes down as `idle` fades in over it.
  - It only writes to the page when a value has changed, and allocates nothing otherwise.
- **Hovering** a unit, its model or its pawn as the last frame drew them (a rigged model in its pose then), or an item chip on its label, shows its card above its label, or beside it to keep clear of a Captain's lit file (section 5, The Captain's file) (ui/unit-hover.ts, from scene.ts's `unitAt`; the card is in Unit cards, below): in a fight the unit as it is now, following the fight a few times a second. Monsters are named as monsters and summons as summons. A dying unit can't be hovered, so the pointer finds the unit behind it. Hovering changes nothing in the 3D scene, so it draws no frame.
- **Facing:** each unit faces its target, except while a move or dash carries it, when it faces the way it is going. It turns from one to the other over 3 ticks (section 5, Animation). Only the model or pawn turns.
- **Untargetable:** the unit is drawn faded.
- **Death:** the unit plays its `death` clip, if its model has one, and halfway through it breaks into shards (section 5, Effects). It stays where it was when it died: one that dies part-way through a move, dash or lunge stops there, and breaks up there.

### Models

Each unit, monster and summon gets its own model in the **Faceted** art style, chosen from a study that built Gimli in five styles (`packages/client/art/style-study/`, with the comparison in its `results/`). The roster's 36 units have their models, one for each star level (`packages/client/art/`, whose README lists them), with Gimli (`art/units/gimli.py`) as the reference model. The 19 that were furthest from their film versions were remade after the films' costume and creature design, never an actor's likeness, from a study of three designs each (`art/film-study/`). Monsters and summons have theirs (`docs/animation-plan.md`, Workflow 3): one model each, since they are always 1★, rigged.

- **Look:** classic low-poly. Every form is built from low-segment shapes and hand-placed vertices and shaded flat, so the facets show. No smooth shading, bevels or textures.
- **Proportions:** grounded and heroic, with each people's own build: Hobbits short and round, Dwarves stocky, Elves tall and slim, Orcs hunched, Nazgûl hooded and faceless, Istari robed. Heads and hands are a little big, so they read at game size.
- **Heights,** to the top of the head, hood, helm or hat brim (weapons, crests and a hat's point go higher): Hobbits 0.88, Dwarves 1.15, Orcs about 1.2 to 1.3 as they stoop and Uruk-hai about 1.4, Men 1.42, Istari 1.45, Elves 1.48 and Nazgûl 1.55.
- **Large units** are built at their full size, Treebeard and Sauron about 2.25 to 2.4 tall, so the viewer doesn't enlarge their models as it does their pawns (Star levels below).
- **Monsters and summons** are built at their full size, as Large units are, so the viewer doesn't scale their models as it does their pawns *(heights are placeholders)*:
  - Moria goblins and goblin archers: smaller and scrawnier than the Orcs of the roster, of Gorbag's family (sallow skin, big ears, tusked jaw), more stooped, with long arms and big pale eyes for the dark, about 1.0 tall as they stoop. The archer is the goblin with a bow.
  - The Orc grunt: a plain Orc of Mordor, a little smaller than the roster's Orcs, about 1.1. The Eye's Nazgûl: a Ringwraith on foot, hooded and faceless, built on the Ringwraith but stooping as it hunts, so about 1.45 to the peak of its hood, with red eyes in the dark of its hood and a long pale blade.
  - The warg: a riderless warg, built on the warg Sharku rode before he was remade after the films (`art/beasts.py`), its back about 0.6 off the ground.
  - The Large monsters, within the same hex as every unit (Size below): the Cave Troll, a hulking biped with dark greenish scaly hide and great flat toeless feet, about 2.2 tall; the Balrog, after the films' (chosen by the user on 26 November 2026 from five concepts): a massive, hunched, bestial demon with a broad bull's skull carried low, a glowing mouth and great thick horns sweeping out from the brow and curving forward, a charred, rocky hide with molten cracks glowing through it, fire rising from the back of its head, its shoulders and its back, bat wings of shadow raised up and back but never spread past its hex, long heavy arms with clawed fists, digitigrade legs on clawed feet and a long tail curled round behind it, a sword of flame in its right hand and a whip of many thongs, of flame too, in its left, about 2.7 to the tips of its horns and 3.0 to the tips of its wings, its livery the crust of plates over its shoulders and down its spine and a girdle with a tattered hanging, its fire and cracks faceted faces in emissive materials, flat shaded and without textures, the one bright part of a model besides its livery; the Mûmak, chunky and stylised so it fits the hex, with tusks, red and gold trappings (its livery: the cloth over its back, a back-cloth down its rump, a band round its breast, its frontlet and its howdah's hangings and canopy) and for its war-tower a low open howdah with a light canopy, about 1.9 to the canopy's tip, so the beast is the main mass and a unit behind it shows over it from the game's camera, its trunk and ears on bones of their own; and the Watcher in the Water, six pale green tentacles, faintly emissive, rising from a dark mass in a dark pool on its hex that goes where it goes, the pool's rim its livery, about 2.1 tall.
- **Riders** ride: the Rohirrim and the Nazgûl on horses, and Sharku on a warg. The horse is shared (`art/mounts.py`); its back is at about 0.72 and its rider's head at about 1.6.
- **Size:** a model, with its weapons and mount, stays within 0.94 of its centre, the radius the hexes are drawn with, as it stands and in its clips, so neighbours have room on a full board. Its `attack` and `cast` may reach further ahead, towards what they strike: up to 1.3 from its centre within 30 degrees of straight ahead *(placeholders)*, the wedge that points at the hex in front of it, since a blow is meant to reach its target and a melee lunge carries the whole unit out of its hex anyway (section 5). To its sides and behind, they keep to the hex as the other clips do. This is each clip's room. A unit with long melee (Éomer, Treebeard and Sauron, whose blows land 2 hexes away) needs its blow to meet a unit there: its lunge goes further (section 5, Playback), or its `attack` clip reaches further ahead within that wedge; the client and art engineers choose which, checked at game size.
- **Colour:** a muted, earthy palette in which the livery is the only saturated part. Steel is a light grey with a metalness of 0.15 or less, because the scene has no environment map and metal would draw dark.
- **Livery:** on parts every model has, seen from the front, from behind and from above, in a material named `team` that the viewer gives the unit's livery colour, the same on both sides. Gimli's are his hood, cape and shield face. The material keeps its name, and its colour in the `.glb` (the authoring blue in `kit.py`), since the viewer recolours it, so the models need no rebuild. It should stand out from the rest of the model, which a near-black livery on dark robes doesn't.
  - One exception, chosen with the film look (`art/film-study/ROLLOUT.md`): Frodo, Sam and Pippin wear their Shire clothes with no cloak, and their livery on the waistcoat, so it shows from the front and from above but not from behind, where their curls, jacket or pack are seen. Merry's is on his scarf, whose long end hangs down his back.
  - Each unit wears its faction's (origin's) colour or one of its own, a shade of its faction's or another. `src/livery.json` holds them, naming each unit's faction or giving its colour, and the client (`livery.ts`) and the art tools (`art/board.mjs`, `art/preview.py`) all read it, so a model is reviewed in the colour it is played in.
  - The factions' colours: Hobbits hearth red `#a35a33`, Gondor steel blue-grey `#5d6a7c`, Rohan green `#3f6b3a`, Orcs bile olive `#6b6a2c`, Elves Lórien silver `#8c9590`, Dwarves Durin blue `#3f5d8a`, Nazgûl black `#25252a`, the Ent moss green `#4f6b3a` and the Dark Lord dark ember red `#591f16`. Each of the Istari has his own: Radagast brown `#7a5530`, Saruman white `#c9c6be` and Gandalf grey `#8a8c8e`.
  - Monsters are always the enemy, so a team colour means nothing on them, and each wears a colour of its own, which `livery.json` gives as it does a unit's *(placeholders)*: the goblins, goblin archers, wargs and the Cave Troll of Moria wear Moria rust `#7a3f2a`, as one warband; the Watcher murky water green `#4d6b5c`; the Mûmak's trappings Harad crimson `#8a2a22`; and the Balrog ember `#b0471c`. Summons wear their faction's colour: the Orc grunt the Orcs' and the Eye's Nazgûl the Nazgûl's.
- **Role:** shows in the silhouette: shields for Guardians, bows for Archers, staffs for Sorcerers, mounts for Riders, daggers and short blades for Burglars, banners or capes for Captains. Sauron, a Captain remade after the films in black plate with no cape, shows his by his spiked crown and great mace.
- **Budget** *(placeholder)*: about 800 triangles for a unit, a summon or a monster that isn't Large, 1,200 for a mounted unit and 2,000 for a Large unit or monster.
- **Build:** Blender 4.5 LTS, one Python script per model in `packages/client/art/`, exported as glTF binary. 1 Blender unit is 1 game unit, the origin is the centre of the model's footprint on the ground, and a model faces +Z in the game (−Y in Blender). One mesh per model, with colour from materials named after what they are; a rigged model adds its armature (Rigs and clips below). No model shows the One Ring or a Ring of Power, since any unit can carry them.
- **In the viewer** (models.ts), in fights and on the planning board and bench:
  - Both pages load every unit's, monster's and summon's 1★ model once, in the background; the play page shows a game only once they, their shaders and the arena have loaded or failed (`game-spec.md` section 12, Loading). A unit's 2★ and 3★ models load once the unit is drawn: its own level's and the next one's, so a unit that is upgraded has its model sooner. Each file loads once. Monsters and summons are always 1★, and have their 1★ model only (`<id>.glb`).
  - A monster's or summon's model is drawn at the size it is built, as a Large unit's is: a Large monster's starts from 1, not its pawn's 1.35, and the Orc grunt's isn't shrunk to its pawn's 0.75. A summon's gauge has no medallion (section 4, Overlay), as model or pawn.
  - Until a unit's model has loaded, or if it is missing, the unit is a pawn, so a model never breaks a fight. A unit that died as a pawn stays one, so it breaks up once.
  - Rigged or static, at any star level: a model with a rig and all its clips plays them (section 5, Animation): all seven, or the six without `cast` for a monster or summon that has no ability (Rigs and clips below). Any other is drawn still, a rigged model without all its clips included. Today the 1★ and 2★ models are rigged and the 3★ static; the client assumes neither.
  - Models that load together, or that waited together for their shader, replace pawns at most 3 units a frame, so no frame stalls setting them all up.
  - Before a model is drawn, the scene compiles the shader it needs from a copy of the first model to load that needs it, for the texture the scene is drawn into (section 3, Arena), since three.js builds a different program for it than for the canvas. One shader serves every rigged model, skinned on the GPU, and one every static model, while their materials are all of one kind. It compiles in the background where the browser can, for up to 3 seconds, or else a frame ahead. Until its shader is ready a unit is a pawn, even if its model has loaded; then the pawns swap for their models as they do when models load.
  - Each unit gets its own copy, which shares geometry and clips with the other copies but has its own materials: `team` in its livery colour, `trim` for its star level, and every material able to fade without a new shader, for untargetable and dying units.
  - When the views are rebuilt (planning gives way to a fight, a fight to planning, a restart, a drop), each copy taken off goes to the next view of the same unit at the same star level, on either side, unfaded and posed afresh, rather than being copied again. Copies not taken up are disposed of once the next frame is drawn.
  - A rigged model's meshes get bounds that hold every pose of its clips: a sphere round the column `reach` from its centre and as high as its `attack`, `cast` and `victory` reach, with 10% to spare, so hovering finds a part in any pose.
  - A full board, 9 units a side plus summons, stays smooth:
    - A frame is drawn only when something on screen changes: the fight's pose time (section 5, Animation), which moves with display time and runs on after the fight, planning units idling (not under reduced motion, when `idle` holds still), the camera, the size, the units, a dragged unit or the marker. A WebGL context restored after it was lost clears the canvas, as a resize does, so the frame is drawn again.
    - On frames between ticks the client's own code allocates nothing and writes to the page only what has changed. Three.js and the sim's ticks still allocate.
    - What is removed is disposed of.

### Portraits

The shop cards (`game-spec.md` section 12) and the unit cards (Unit cards, below) show each unit's head and shoulders, rendered from its 1★ model.

- **Rendering:** `pnpm portraits [id ...]` (`art/portraits/portraits.mjs`) serves the client with Vite and opens `art/portraits/` in headless Chromium with the Playwright installed on the machine, as `art/board.mjs` does. That page loads the models with the client's own `models.ts`, so a portrait has the unit's livery and trim, draws a rigged model in its rest pose, as built, so a portrait doesn't change when a clip does, turns it 0.45 radians to its left, and frames it from its bones: centred just below the base of its `head` bone and 2.7 times as tall as its torso, from its `hips` to its `head`, so a rider, a tall figure and one that crouches show at the same size *(placeholders)*. A model without those bones is framed by its height. `art/portraits/framing.ts` moves or zooms the frame for the models it suits badly, such as Orcs that hunch. Warm key and rim lights, as in the arena, and a clear background, since the card draws its own.
- **Files:** one 384×384 WebP per unit, `public/portraits/<id>.webp`, about 10 kB each, committed like the models. Render them again after a unit's 1★ model or its livery changes. `public/portraits/` is listed when the client is built, as `public/models/` is, so a missing portrait is never requested: that unit's card shows its origin's icon instead.

### Unit cards

A unit's tooltip is a card of its own, the Hero Banner, chosen from four designs: the same card in the shop and the Council, for a unit on a board or bench, and for a unit in a fight. tips.ts works out what it says (`unitTip`, `ownedUnitTip`, `fighterTip`), without the DOM, and ui/unit-card.ts draws it. It is 300 px wide, framed and lit in the unit's cost colour, and never takes the mouse, like every tooltip.

- **Banner:** the unit's portrait (Portraits, above) on a glow of its livery colour (Livery, above), fading to the card on the left and at the foot; without a portrait, its origin's icon, and a monster the PvE icon. Over it, top left, its role and its stars in their star colour, then its name; top right, its cost on a faceted gem in the cost colour; at the foot, its traits as pills with their icons. The role names the unit's stat template, since each unit now has its own (`design.md` section 5, Stat templates): Tank, Bruiser, Fighter, Skirmisher, Archer, Caster or Support (`ROLES` in tips.ts, keyed by template) *(placeholders)*; a monster is a Monster and a summon a Summon, with no stars, cost or traits.
- **Trait counts:** in the shop and the Council, each trait says how many of the person's board count towards it, as the sim counts them, and how many would if the unit were bought and placed, such as "1→2", in green when that reaches a new trait level; a unit already on the board adds nothing. On a board or bench, each trait the owner's board counts says how many, in the trait's own colour while it is active, as in the trait tracker. In a fight, traits are named only.
- **In a fight:** under the banner, a Health bar with the shield after it in white and the numbers on it, and a mana bar; then the unit's statuses that the sim shows (stunned, untargetable, can't be stunned).
- **Stats:** four large, then the rest small on a strip. Before a fight: Health, Attack Damage, Attack Speed and range: "Melee" for a melee unit (a melee template, or a monster or summon with Range 1), with its Range under it for long melee, "Range 2" for Éomer, Treebeard and Sauron, and a ranged unit's Range in hexes, then Armor, Magic Resist, Ability Power, Crit and Dodge when it has any. In a fight Health is the bar, so Ability Power is large instead. A stat its items raised over its star level's own is green before a fight; in a fight, one buffs or statuses raised over its stats as it spawned (which playback.ts keeps, `starts`) is green and one they lowered red, so its items and traits aren't marked. Stats are before traits until the fight starts.
- **Gifts on the card:** before a fight, a unit on its owner's board counts the stats of their Gifts that reach it where it stands (`sim-spec.md` section 12.5), and one on the bench none; in a fight, its stats as it spawned have them already. A stat that Gifts raised shows their part after it, small and in the colour of the highest tier among those Gifts, such as "1,170 +120", in the stat's own units: +10% Attack Speed on 0.70 shows +0.07. The card takes no mouse, so the part is shown on it, not on a hover. A stat that items raised too stays green.
- **Amp:** the small strip ends with Amp, when the unit has any: the damage amp that holds for every hit it deals, wherever it stands and whatever it hits (`sim-spec.md` section 9.1): its team's Gift amps (The Last Alliance, and The Fellowship by the origins among the units on its owner's board, or in a fight among its team's units at tick 0), Dark Lord on an Orc or Nazgûl, the One Ring's Corruption on its bearer, and the Nine's. Amps that depend on the target or on where the unit stands (the Nazgûl's hunt, Black Arrows, a Captain's file) are left out. The Gifts' part shows after it as for other stats.
- **Items:** its items' chips with their names, and the One Ring with its Corruption on its bearer.
- **Ability:** its name, with tabs for the three star levels and the unit's own lit; a bar of the mana it starts with, or has now in a fight, out of the mana it casts at; and what it does (abilities.ts), with each number bold. A number that changes with the star level shows all three, such as 270/**405**/608, with the unit's own star level's lit, at its Ability Power (`abilityParts`); a damage number is coloured by its type, physical orange and magic blue. A monster's numbers show only its own.
- **Foot:** in the shop and the Council, how many copies the person owns and how many more 1★ copies make a 2★, or, while three wait on the board for the fight to end, that they make one then; on the One Ring's bearer, its Corruption; in a fight, the damage it has dealt and taken so far, as the damage meter counts them (section 8). The reason a card can't be bought, or that a Council unit is taken, comes last.

### Rigs and clips

Every unit's 1★ model is rigged and carries its own animations, as every monster's and summon's model does (`docs/animation-plan.md`, Workflow 3), which the viewer plays (section 5, Animation). Its 2★ gear model is rigged too, with the 1★ model's rig: the same bones and clips (Star levels below). `docs/animation-plan.md` tells how they were rigged and checked. The 3★ book models are static for now. Gimli's is the reference rig (`art/units/gimli.py`), and each people has a reference of its own that the others follow (`art/README.md`).

- **Rigid skinning:** a model is one skinned mesh on one armature. Every vertex follows exactly one bone with weight 1, so parts move as solid pieces, like the facets they're built from. Where pieces meet they overlap, so nothing has to stretch. A vertex may follow another bone on purpose, such as the middle of a bowstring following the hand that draws it.
- **Rest pose as built:** bones sit at the joints of the model as it stands, after `lean()`, `turn()` and `stoop()`, and clips turn them from there. Nothing is rebuilt in a T-pose, but a part that has to bend is built as two that overlap where it bends, such as Gimli's legs, a thigh and a shin, and his mail, a skirt on his hips and a chest on his spine.
- **Bones,** with fixed names (the budget is a placeholder):
  - Every model has these 16, named for the model's own left (`_l`, +X in Blender) and right (`_r`): `root`, on the ground at the origin and the parent of the rest; `hips`; `spine`; `head`; `upper_arm_l`, `forearm_l`, `hand_l`; `upper_arm_r`, `forearm_r`, `hand_r`; `thigh_l`, `shin_l`, `foot_l`; `thigh_r`, `shin_r`, `foot_r`. Weapons, shields and staffs follow the hand that holds them.
  - A model may add bones of its own, in lower case with digits and underscores, named after what they move, such as `cape`, `beard`, `tail` or `robe_2` (`art/README.md`). The roster's models have these:
    - `cape`, hanging from `spine`;
    - `beard` and `hair`, a long beard or long hair, and Treebeard's `leaves`, hanging from `head`;
    - `robe`, the part of a robe or long coat below the knees, hanging from `root`, so it hangs upright as the legs stride under it;
    - `string` and `arrow`, an archer's bowstring and nocked arrow, hanging from the bow hand, for an archer built at the draw;
    - `stone`, `bird` and `boulder`, which a hand throws or lets fly, hanging from that hand.
  - The Balrog has nine of its own: its whip, a chain of three, `whip_1` to `whip_3`, hanging from `hand_l`; its wings, `wing_l` and `wing_r`, from `spine`; the fire of its head, `mane`, from `head`; and its tail, a chain of three, `tail_1` to `tail_3`, the first hanging from `root` and carried where the hips go, as a robe is, so the hips can sink past it (`art/README.md`, Balrog).
  - A rider and its mount are one model on one armature, and the rider's `hips` hang from the mount's body. The mount's bones are named `mount_…`: `mount_body` (hanging from `root`); `mount_neck` and `mount_head` on it, and `mount_tail`; and for each leg, `fore` and `hind` on its left (`_l`) and right (`_r`), an upper leg from the body, a lower leg and a foot, such as `mount_fore_upper_l`, `mount_fore_lower_l` and `mount_fore_foot_l`. The horse has these 16, and Sharku's warg adds `mount_jaw`.
  - A beast with no rider, the warg and the Mûmak, has a mount's bones and none of the 16 a figure has: `root`, and the `mount_…` bones hanging from it as they would under a rider, so the mounted clips' beast half drives it. Its `mount_body` stands where a figure's `hips` would. The Mûmak adds five of its own on `mount_head`: its trunk, a chain of three, `mount_trunk_1` to `mount_trunk_3`, and its ears, `mount_ear_l` and `mount_ear_r` (`art/README.md`, Mûmak).
  - The Watcher has neither a figure's bones nor a mount's: `root`; `body`, its mass in the pool; and its tentacles, each a chain of bones `tentacle_<n>_<k>` from the body out (`n` from 1, `k` from 1 at the body): six arms of four, `tentacle_1_1` to `tentacle_6_4`, the first the foremost, with the pool and its rim on `root`. Its clips are its own (`art/README.md`, Watcher in the Water).
  - At most 24 bones on foot, 32 for a Large unit or monster and 40 for a mounted one.
- **Clips:** a rigged model's `.glb` holds exactly these animations, by name (without `cast` for a monster or summon with no ability, which never casts: the goblins, goblin archers, wargs, Orc grunts and the Eye's Nazgûl), at 30 frames a second, one frame per tick, each starting at frame 0:

| Clip | When it plays (section 5) | How | Length *(placeholder)* | What it shows |
|---|---|---|---|---|
| `idle` | when nothing else applies | loops | 1.5 to 4 s | ready to fight in the unit's own way, never a polite breath: a combat stance, a swagger, a prowl, a mount that can't stand still |
| `move` | stepping or dashing | loops, one cycle per hex moved | 0.4 to 1 s | a run, two footfalls a cycle, in the air with the legs apart a quarter of the way through |
| `attack` | from each basic attack | once | 0.4 to 0.9 s | the blow lands 0.22 s (7 ticks) in, or the shot leaves 0.1 s (3 ticks) in, then it recovers |
| `cast` | from each cast | once | 0.55 to 1 s | its ability, at its height at the end of its wind-up, 0.35 to 0.6 s in, and for several hits each 0.1 s after the last |
| `stun` | while stunned | loops | 0.5 to 1.5 s | dazed: swaying, weapon lowered |
| `death` | from its death | once | 0.3 to 0.5 s | falls, ending low and still inside its hex |
| `victory` | the winners, after the end | once, then holds, and comes back after a while (section 5, Animation) | 0.5 to 3 s | a celebration of two or three beats in the unit's own way, ending on a pose it holds |

- Each clip fits the unit: the attack swings, thrusts, shoots or throws its own weapon, and the cast fits its ability (`design.md` section 5). `idle` and `victory` are in the unit's own character, from who it is in the books and the films (Sam's pan, Gandalf's command, Gollum's glee, Treebeard's slow rage), and big enough to read at the game camera's distance; each unit has its own, chosen in a study (`packages/client/art/anim-study/roster/`). A monster's or summon's are the library's. A looping clip ends where it starts.
- A clip turns bones. It moves the hips, or a rider's `mount_body`, and the bones of a model's own that it places: `robe`, `string`, `arrow`, `stone`, `bird` and `boulder`. It has no track for a bone that stays at rest all through it, and none moves `root`, since the viewer places the model.
- A melee blow lands 7 ticks (0.22 s) after its `attack` event, on its `hitTick` (`sim-spec.md` section 9), so the blow in `attack` falls 0.22 s into the clip, where the lunge (section 5) is at its height. A ranged attack's shot leaves 3 ticks in, as before.
- An ability's effects leave or land at its release, `releaseTick`, its wind-up after the `cast` event (`sim-spec.md` section 10.6). The wind-up is the ability's own, from 0.35 to 0.6 s, and each unit has one ability, so its `cast` clip strikes, looses, throws or raises its horn at that time. An ability with several hits (Volley, Flurry, My precious) strikes or looses again every 0.1 s after the release (`sim-spec.md` section 10.6, Multi-hit), so its clip does too. For a dash or charge, that is when it sets off, and `move` carries it from there (section 5, Animation).
- The rig kit reads these times from the sim's data (each ability's `windupSeconds` and hits, whether the unit strikes with blows or fires projectiles, which its stat template sets (`sim-spec.md` section 7.2) rather than its Range, `meleeHitSeconds` and `multiHitSeconds`) and the viewer's `SHOT_DELAY_TICKS`, and fits every clip style's attack and cast to them; `finish()` fails a model whose attack or cast is off, and writes the frames into the armature's glTF extras as `strike` and `hits`, which the models test checks against the sim (`art/README.md`, Timing). A melee attack draws its weapon back over the first 0.13 s and lands the blow on frame 7; a cast gathers through its wind-up, slowly, and strikes, looses or stamps at its own speed into its height.
- `attack` and `cast` start at full weight, without a fade (section 5), so their first frame is seen: an attack's is its wind-up, the weapon drawn back.
- A ranged attack reads at the game camera's distance, from in front and behind: wound up from frame 0, a decisive release on frame 3 (a bow's recoil, the drawing hand flown well back; a staff thrust near level at the foe as the body lunges after it; a hand punched out at it), the follow-through held a few frames, then a recovery to where `idle` starts.
- **Muzzle:** a ranged attack's model carries where its shot leaves in its armature's glTF extras as `muzzle`, `[x, y, z]` rounded to 4 places: on the attack's strike frame, in the model's own frame as the client loads it (glTF's: metres at scale 1, y up, the origin at the model's centre on the ground, +z the way it faces). It is the arrow's rest on the bow, a little ahead of the grip; a staff's head; the middle of an open hand, a little before its palm, or the light held in it; or the stone in the fingers as they let it go. Each ranged attack style names its point, and the export poses the strike frame to place it (`art/README.md`, Building a model). Every rigged model of a unit that fires projectiles has one, 1★ and 2★; a model of one that strikes with blows, long melee included, and a static 3★ model, has none (section 5, Projectiles).
- **Limits** *(placeholders)*: a rigged unit's `.glb` stays under 225,000 bytes, or 330,000 for a Rider or a Large unit. A rigged gear model may have 12.5% more, as its triangle budget does (Star levels below): 253,125 bytes, or 371,250. The model should keep to each clip's room (Size above) and stay above the ground in every frame, and end its `death` low. Between frames, as the viewer shows them (section 5), it should keep to the room too, and no more than 0.01 under the ground, since a foot rolling on the ground dips a few millimetres there, which the board hides. `finish()` warns when one doesn't.
- **Build:** the kit builds the skeleton from joints a script gives, binds each part to a bone as it is made, and builds the clips from a shared library, from which a script picks a style for each clip or adds its own. `finish()` checks the bones, the binding and the clips, and the export keeps builds reproducible and writes the model's `reach`, and a ranged model's `muzzle`, into its armature's extras (Star levels below). A model without a rig builds exactly as before. `art/clash.py` checks a rigged model for what its hands carry passing through its head or chest.

### Star levels

A unit's star level shows four ways at once, chosen from a study of Frodo, Aragorn and Éomer on the board (`packages/client/art/star-study/`, with the comparison in its `results/`). Each is for units with a model; a unit drawn as a pawn shows its stars in its label only.

- **Label:** the gauge's medallion shows the star badge, and in fights the health and mana bars are framed in the same metal, bronze, silver or gold, with more ornament at each star level (section 4, overlay). This is where the board shows star level at a glance; there is no stand under the model.
- **Model:** a 2★ unit uses its gear model and a 3★ unit its book model, falling back to the level below when one doesn't exist yet. A gear or book model with a rig and all its clips plays them as a 1★ model does; today the gear models are rigged and the book models static.
  - **Gear** (`<id>-2.glb`): the 1★ model with one piece added that reads at game size, such as shoulder plates, a helm or a mantle. Aragorn's is steel shoulder plates. It is the rigged 1★ model with the piece on, each part of the piece bound to the bone it moves with. It keeps the 1★ model's rig, so it has the same bones and clips and moves as the 1★ model does (`art/README.md`, Gear models).
  - **Book moment** (`<id>-3.glb`): the unit as itself at its height in the books, and still recognisably the same unit: Frodo in the mithril coat, Aragorn as King Elessar with the winged crown and Arwen's standard, Éomer as Éomer King with the royal banner. The moment comes from the books: the scene, the pose and the props. The unit is shown in the same look as its 1★, its hair, face, build and costume, which for the 19 units remade after the films (`art/film-study/`) follows the films' costume and creature design, never an actor's likeness. It need not keep the 2★ piece.
  - **Budgets** *(placeholder)*: a gear model has 12.5% more triangles than its unit's budget (900, 1,350 for a mounted unit, 2,250 for a Large one), and a book model 25% more (1,000, 1,500 and 2,500). Both keep every other rule in this section, the hex included.
- **Size:** 2★ and 3★ models are drawn 10% bigger *(placeholder)*, but never past the hex as they stand: the scale is the smaller of 1.1 and 0.94 divided by the model's reach from its centre as it stands, rigged or static, and never below 1. A rigged model's clips grow with it, so at 2★ and 3★ they may reach up to 10% past their room (Size above). Large models start from 1, not the pawns' 1.35.
  - So 21 of the 36 gear models grow the full 10%. The other 15 reach 0.86 to 0.93 from their centre as they stand, with a long weapon, a wide build or a mount, and grow 1 to 10%: Sauron's the least and Merry's the most (`art/README.md`, Gear models).
  - A Rider's book model, which is static, grows 4 to 10%, since its horse already reaches 0.85 to 0.91 as it stands.
- **No base:** a model stands straight on its tile, as a pawn does. The star study's stand with a coloured rim and pips was dropped on 4 November 2026 for the label's framed health bar, which reads better from the camera.
- **Trim:** buckles, clasps, sword fittings and similar parts use a material named `trim`, which the viewer colours iron at 1★, silver at 2★ and muted gold at 3★, whatever its colour in the model.
- **Colours** *(placeholder)*: iron `#6b6f74`; silver `#c9ced4`; gold `#c4a04a`, for the trim. Gold stays muted, so the livery is still the only saturated part.
- **Label height:** the label's bottom edge rises with the model: 1.8 above the ground, times the model's scale, or 0.3 above a Large model's top if that is higher. It sits higher still if it must, to clear by 0.15 *(placeholder)* the highest point the model reaches as it stands or in its `attack` and `cast` clips, times its scale; for a static model, that is its top.
  - The height is worked out once, as the model loads, with each clip posed on every frame and halfway to the next. The label holds still at it through planning and fights.
  - A winner's rises as `victory` fades in, to clear the highest point of its victory pose the same way, if it doesn't already, and comes down as `idle` fades in over it.
  - A pawn's label sits 1.8 above the ground, times the pawn's scale.
- **No glow:** a star level never shows as an aura or light on the model or the board, which would read as an ability's effect; the 3★ gauge's glow is in the overlay only. The star-up's light (Star-up below) is a moment, gone with it.

### Star-up

When a merge takes a unit up a star level, the merged unit plays the **star-up** where it stands, on the board or the bench: the spent copies' shards gather into it and it comes up as its new model, and at 3★ the shards close into a gold shell first, which cracks off. Chosen on 1 December 2026 from six options, played side by side on a stand-in model, as "Gathering + Forge". Times, sizes and counts are in `look.ts` *(placeholders)*; what is live, and how far through, is worked out without Three.js in `starup.ts`, and `fx.ts` draws it, with the effects' instanced meshes.

- **Seeing one:** the client compares each view of a player's board and bench with the last view of the same player, by owned units' numeric ids (`game-spec.md` section 5), since a merge keeps one copy's id (`game-spec.md` section 7.3). A unit whose id is in both views at a higher star level has merged; it is the **kept copy**. Its **spent copies** are the copies of the same unit gone from the view at a lower star level than its new one, each where it stood. A copy that was never on the board or bench (bought, picked at a Council, from a Gift, or waiting for room) has no place, so its shards come from below the screen's bottom edge, under the shop, in line with the kept copy. Turning to another player's board, a fight giving way to planning for a different player, or a new game is no merge: only two views of the same player are compared.
- **Cascades:** a unit that goes up two star levels between views, 1★ to 3★, plays one 3★ star-up, with the shards of every spent copy.
- **When:** as the view showing the merge is drawn: in planning, and on the bench while a fight plays, since copies on the bench merge then (`game-spec.md` section 9.4), right away. Merges that waited for the fight phase to end (`game-spec.md` section 7.3) play once the planning board is up, those on the bench too, one after another 0.25 s apart, in the order of the kept copies' places: board hexes first, in row then column order in the player's perspective, then bench slots. So do any other merges one view shows together, and a star-up never starts less than 0.25 s after the one before, even when views one after another show them.
- **Before its swap,** the kept copy is drawn as it was: its old model, trim, scale and label. It turns into its new one at the swap, below. The spent copies are gone from the view, so they are not drawn: their shards burst from where they stood.
- **2★,** about 1.2 s *(placeholders)*:
  - 0 s: the spent copies break into faceted shards in silver, 11 for each copy, which arc through the air into the kept copy's chest over 0.55 s, each setting off up to 0.16 s after the first, up to 0.9 to 1.7 above the straight line at the middle of its arc.
  - From 0.44 s, as they land, the kept copy braces: it squashes 14% over 0.32 s and glows in silver.
  - 0.8 s, the **swap:** a flash in silver, the new model, which springs up 14% and settles over 0.6 s as its glow fades, a hex-shaped ring on the ground out to 1.15, and the label's medallion turns edge-on, swaps to the new badge and turns back over 0.46 s, with a burst of rays behind it.
- **3★,** about 1.9 s *(placeholders)*:
  - 0 s: the spent copies break into gold shards, 18 for each copy, which arc into the kept copy over 0.7 s.
  - 0.4 s: the shards close into a **shell:** the kept copy's model in gold, lit from within and following its pose, shrinking from 1.3 times its size to 1.07 and fading in over 0.44 s, so it hides the model.
  - 0.94 s: one **hammer blow:** sparks from the shell, which pulses brighter, a squash of 11%, and the camera shakes by 0.04.
  - 1.26 s: a **hit-stop** of 0.12 s, then the shell **cracks off** into 36 gold shards that fly out, fall and shrink away, with the new model inside, springing up 18% and settling. A gold flash, a pillar of light 5.5 tall that thins and fades over 1.15 s, two hex-shaped rings out to 1.7 and 2.6, the second 0.16 s behind, a camera shake of 0.09, and the medallion turns a full turn and a quarter, swaps to the gold badge and turns back over 0.66 s, with a gold burst of rays.
- **Hit-stop and shake:** the hit-stop holds the star-up and its unit's idle where they are; nothing else stops. The shake moves the camera for the frame only, as a big moment's does (section 5, Effects), never the controls' state. While a fight plays, a star-up on the bench leaves out its shake and hit-stop, which would read as the fight's; so does one that started in planning and goes on as the fight starts, its hit-stop only if the hit-stop hasn't begun, as cutting one short would make the star-up jump.
- **Sound:** each of the person's own merges rings its bell once: the `star2` bell at a 2★ swap and the `star3` bell as a 3★ shell cracks off, not as the view comes (`game-spec.md` section 12, Sound). A merge whose star-up ends before then (its kept copy dragged, sold, merged again or gone with its board), or that the screen can't show, as one made while another player's board is on screen, rings at once instead. Star-ups on another player's board play without sound.
- **Another player's board:** the same star-up, when the person is looking at it as it merges.
- **Carried on, stopped or ended:** a star-up follows its kept copy by its id, so a view drawn again while it plays (a unit moved, an item given, another merge) carries it on where the unit now stands. If the kept copy is gone (sold, or merged again into another copy), its star-up stops and the new view is drawn as it is; a kept copy that merges again starts a new star-up. Dragging the kept copy ends its star-up at once.
- **Pawns:** a unit drawn as a pawn plays the star-up too, with its pawn in place of the models and the shell.
- **Reduced motion:** the spent copies' places show nothing, and the kept copy's old model fades out as its new one fades in over 0.3 s, while the medallion swaps. No shards, shell, flash, pillar, rings, squash, shake or hit-stop. The bells still play.
- **Cost:** the shards, flash, rings, sparks and pillar are pieces of the effects' instanced meshes (section 5, Effects), and the shell is a copy of the kept copy's model in a copy of one gold material, made once and compiled as the scene starts and with the models' shaders, so a star-up compiles no new shader. Each shell has its own copy, which shares that shader, so two shells at once fade and pulse each on its own.

---

## 5. Playback

- The viewer creates the fight with `createCombat` and calls `step()` once per tick, at 30 ticks per second times the speed.
- **Display time** is the last tick processed plus the fraction of the next one, so motion is smooth between ticks.
- **The afterglow:** after the fight's end, display time runs on for 30 ticks, so effects can finish, then stops. It runs no faster than normal speed, whatever the speed control says: at 2× or 4× it slows to 1×, and 0.25× or 0.5× stays as it is.
- **What is drawn at a display time:**
  - **Positions:** a `move` is interpolated from `from` to `to` between its tick and `arriveTick`. A `dash` is interpolated the same way between its `departTick` and `arriveTick`: before it sets off, through the wind-up, the unit stands on `from`. A unit that dies stays where it was on the tick it died, part-way through a move or dash too. A unit that dies, or whose fight ends, or whose cast is interrupted (an `interrupt` event, `sim-spec.md` section 10.6), before its dash sets off never sets off, and stays on `from`.
  - **Projectiles:** a ranged `attack` fires from the attacker's position at that moment. Its projectile leaves 3 ticks later, as the shooter's `attack` clip looses the shot (section 4), or a tick before it lands if that is sooner, and flies to the target, landing on `hitTick`.
    - It flies from the shooter's muzzle to the target's chest, so it leaves the bow, staff, hand or sling it is loosed from and strikes a Hobbit and an Ent alike. The muzzle is the armature's `muzzle` (section 4, Rigs and clips): where the attack clip looses the shot, in the model's own frame, turned the way the model faces and times its scale. A model without one takes its unit's 1★ model's; with neither, a rigged archer's shot leaves its bow (0.3 ahead of the nocked arrow's nock, as the model stands, turned the way it faces), and any other's, and a pawn's, 0.3 *(placeholder)* ahead of its chest, the way it shoots. A model's chest is 0.85 of the height of its `head` bone as it stands, which sits at the neck. A model without one, such as a static one, takes its unit's 1★ model's, since a gear or book model keeps its build, or else 0.69 of its height. Either is times the model's scale, above the ground. A pawn's is 0.9, scaled with the pawn.
    - **Its look** is the shooter's, from a table in the client by unit or monster id, which has every unit and monster that fires projectiles, by its template or a monster's Range of 2 or more (a test keeps it so), with a default bolt for any other: an arrow for the archers and the Goblin archer, dark for the Orcs'; a stone for Pippin; a bolt of light for the sorcerers, the Watcher and the Balrog; each in a colour of its own. It is lighter than an ability's projectile, and rises in a shallow arc, a share of the distance along the ground: most for a stone, least for a bolt.
      - An **arrow** is the abilities' arrow model, a little smaller, pointing along its flight, with a streak behind it in its colour, thinner than an ability's (Effects below).
      - A **stone** is a small dark stone, tumbling, with a short streak.
      - A **bolt** is a faceted shard of light, stretched along its flight and spinning about it, white tinged with its colour, in a glow, with a trail of glows behind it.
      - As it leaves, a flash glows at the muzzle in its colour for 0.14 s: bright for a bolt, faint for an arrow or stone.
      - Where it lands and hits, a few sparks burst at the target's chest in its colour, with a small glow, over 0.22 s. A dodged or wasted shot has none.
  - **Melee attacks:** a short lunge towards the target, at its height on `hitTick`, when the blow lands. A long-melee blow at a target 2 hexes away lunges further, or its clip reaches further (section 4, Size), so the weapon meets the target.
  - **Numbers:** `damage` and `heal` rise from just above the target's label and fade over 24 ticks.
    - A text that starts on a unit while others of its texts show starts at the lowest height, from the bottom or just above one of them, at least 0.32 from where each of them is then. They all rise at the same pace, so they stay that far apart: texts that start together stack upwards, and so do a multi-hit's numbers a few ticks apart, rather than printing over each other (`textOffset` in playback.ts).
    - Physical damage is orange, magic blue, true white; heals are green.
    - Crits are bigger. Absorbed damage is shown separately.
  - **Casts:** its wind-up, travel and impact (Effects below). The ability's name isn't shown, to keep fights uncluttered.
- Health, shields, mana and statuses come from `combat.state`, which is the state after the last processed tick.
- At the end, a banner shows the result and the final tick, in gold for a win and grey for a draw.

### Animation

Which clip (section 4, Rigs and clips) each unit's model plays, and how far into it, is worked out in animation.ts from the fight's events. It follows the playback's **pose time**: display time while the fight plays and through its afterglow (section 5, Playback), then running on at the afterglow's pace for as long as the playback plays, so the winners' `victory` and anyone else's `idle` play out while the finished fight stays on screen: in the viewer until another fight is loaded, and on the play page through the results and the wait after them (`game-spec.md` section 12). A fight skipped before its end stays as it was. So pausing, single steps and the speed control move animation as they move everything else, and the frame rate changes nothing. The events say all of it, including when a blow lands (`hitTick`), when a cast goes off (`releaseTick`) and when a dash sets off (`departTick`) (`sim-spec.md` section 14).

- **What a unit plays** at pose time `t`, in ticks: the first of these that applies.
  1. **Dead:** `death`, from its `death` event.
  2. **Won:** `victory`, from the `end` event, for the living units of the winning team. Nobody plays it after a draw. It can last up to 3 seconds (section 4), longer than the afterglow, and plays on by the pose time: on the play page the results open over the finished fight a second after its end, and the fight stays on screen behind them, then through the wait for the other fights, at least 7 seconds in all (`server-spec.md` section 5.3), and longer when another fight runs on, up to its 45 seconds with overtime.
     - So the wait doesn't freeze: once the clip ends, the winner holds its last frame for 1.2 seconds (36 ticks), then `idle` fades in over it as usual (Fades below), running on as it always does. After 8 seconds (240 ticks) of `idle`, plus 0.3 seconds (9 ticks) for each step of a stagger of 0 to 9, (7 × its id) mod 10, `victory` comes back from its start, fading in over `idle`, and so on round, each winner at its own times so the board doesn't cheer together. *(placeholders)*
  3. **Stunned:** `stun`, from the tick a stun starts until its `expiresTick`, from the `status` events. A stun that starts while another lasts, or on the tick it ends, carries it on without restarting. An `attack` or `cast` on a tick a stun starts on plays out first, and `stun` shows once its clip ends: a stunned unit can't act, so the action came before the stun on that tick.
     - A stun that interrupts a cast (its `interrupt` event) always comes after the cast's tick, so `stun` takes over from `cast` on the interrupt's tick, fading in over it as usual (Fades below), and the interrupted cast's clip is over: it doesn't come back when the stun ends, as an action a stun hid otherwise does (Cuts below). Its dash or charge never sets off, so no `move` plays for it.
  4. **Acting or moving,** whichever started last, or the action if they started on the same tick:
     - an action: `attack` from the unit's latest `attack` event, or `cast` from its latest `cast` event, until the clip ends. More attacks on the same tick, such as the Bow of the Galadhrim's, are one action: the clip plays once, from that tick, with a projectile for each ranged attack. A cast on the same tick as an attack would win, though the sim never has one, since a unit acts once a tick (`sim-spec.md` section 6.4).
     - a move: `move` from the `move` event's tick to its `arriveTick`, one whole cycle per move, so a move that follows a move runs on without a seam. A dash or charge plays `move` at twice its speed from its `departTick` to its `arriveTick`, from the start of the clip, since one cycle a hex would run it 2.4 to 6 times too fast at 5 ticks a hex; before it sets off, the unit plays its `cast`.
  5. **Otherwise:** `idle`.
- **How far into the clip,** in seconds, with a tick 1/30 s:
  - `death`, `victory`, `attack` and `cast`: the time since the event, held on the last frame once the clip ends; a `victory` that comes back, the time since it came back.
  - `stun`: the time since the stun started, wrapped at the clip's length.
  - `move`: the move's progress from its tick to `arriveTick` times the clip's length. For a dash or charge, twice the time since its `departTick`, wrapped at the clip's length.
  - `idle`: `t` / 30 + 0.37 × the unit's id in the fight (its index in `combat.state.units`), wrapped at the clip's length, so units don't breathe together and a unit going back to idle picks up where it would have been.
  - Between two of a clip's frames, Three.js turns each bone the short way round from its turn on one to its turn on the next, and moves a bone the clip moves in a straight line. A bone that turns far in one frame, as an arm does in a blow, swings what hangs from it round in an arc, so the art checks these poses too (section 4, Limits).
- **Fades:** when the clip changes, the new one fades in over 3 ticks, its weight rising evenly from 0 to 1, while the one before carries on as it would have (a loop looping, a one-shot clip held on its last frame). Before the fight starts, every unit counts as playing `idle`.
  - **Cuts:** `attack` and `cast` start at full weight on their event's tick, and so does a dash's or charge's `move` on its `departTick`, so their first frames are seen: an attack's wind-up, the dash setting off. An action that comes back after a stun or move hid it fades in as usual, apart from an interrupted cast, which doesn't come back.
  - An action that restarts its own clip cuts back to the start without a fade, and a move that follows a move runs on without one.
- **Death:** a unit with a `death` clip plays it, and halfway through the clip it breaks into shards (Effects below), so it is gone by the time another unit can move into its hex. One without breaks up at once. A `death` clip lasts at most half a second (section 4), and the shards last 0.7 s, so a unit that dies on the last tick has finished its clip and its shards within the second of afterglow the viewer runs after the fight.
- **Melee attacks** still lunge, and the blow lands at the lunge's height, on `hitTick`.
- **Facing,** for models and pawns alike, as an angle about the vertical like `facing()` in playback.ts gives:
  - while a move or dash carries the unit, from the move's tick or the dash's `departTick` until it arrives, the way it goes, from its `from` hex to its `to` hex;
  - otherwise towards its target in `combat.state`, from the unit's `position()` to the target's, without the lunge;
  - over the first 3 ticks of a move or dash it turns evenly, the shorter way round, from the way it faced: the way the move before went if one ended on that tick, or else towards its target. Over the first 3 ticks after one ends it turns the same way from the way it went to its target;
  - with nowhere to face (no target, or the target in the same place), and once dead, it keeps the way it last faced.
  - an archer's model is built with its arrow turned to its left of straight ahead (its script's `AIM_YAW`, listed in `aim.ts`), so its bow shows its curve to the camera. Wherever it faces its target, and as it stands in planning, the model turns that far back to its right, so its arrow points where it faces. Facing its target, a rigged archer turns a little further, so its arrow's line, which runs to the side of its centre, goes through the target: by asin(the line's distance from its centre over the distance to the target). While a move or dash carries it, its front faces the way it goes, as any other unit's.
- **Planning:** on the planning board and bench, units play `idle` in real time, staggered by 0.37 s × their id.
- **Reduced motion:** when the system asks for it, `idle` and `stun` hold their first frame. `move`, `attack`, `cast`, `death` and `victory` still play, since they show what happens, though `victory` plays once and holds, without giving way to `idle` or coming back.
- **Static models,** such as today's 3★ ones, **and pawns** have no clips, and are drawn as before: turning, lunging and fading, and dying as above (Death). Monsters and summons are pawns only while their models are missing or loading (section 4, In the viewer).
- **Without `cast`:** a model with the six clips without `cast`, a monster's or summon's with no ability, is never asked for it. Such a monster or summon never casts; were it to, it would play on as if it hadn't.
- **API,** which the tests use:

```ts
export const CLIPS = ['idle', 'move', 'attack', 'cast', 'stun', 'death', 'victory'] as const;
export type ClipName = (typeof CLIPS)[number];
/** Something for each clip a rigged model plays: all seven, or the six without `cast` for a monster or summon with no ability. */
export type ClipSet<T> = Readonly<Record<Exclude<ClipName, 'cast'>, T> & Partial<Record<'cast', T>>>;
/** Each clip's length in seconds, from the unit's model; no `cast` for a model without one. */
export type ClipLengths = ClipSet<number>;
/** How long a fade between two clips lasts, in ticks. */
export const FADE_TICKS = 3;

/** The clips a unit's, monster's or summon's model needs to play them: all seven for one that casts, or the six without `cast`. */
export function clipsNeeded(casts: boolean): readonly ClipName[];

export interface Pose {
  readonly clip: ClipName;
  /** Seconds into `clip`. */
  readonly time: number;
  /** The clip fading out, and how far into it; null when not fading. */
  readonly from: { readonly clip: ClipName; readonly time: number } | null;
  /** The weight of `clip`: from 0 to 1 over a fade, 1 otherwise. `from` has the rest. */
  readonly weight: number;
}

export interface PoseOptions {
  /** The time in ticks: the playback's pose time by default (`Playback.poseTime`). Any time up to it works. */
  readonly time?: number;
  /** Reduced motion: `idle` and `stun` hold their first frame. */
  readonly still?: boolean;
}

/** What a unit plays at a pose time in a fight. */
export function fightPose(playback: Playback, unit: number, lengths: ClipLengths, options?: PoseOptions): Pose;

/** What a unit plays on the planning board or bench, `seconds` of real time in, staggered by `key`, the unit's id. */
export function planningPose(lengths: ClipLengths, seconds: number, key: number, still?: boolean): Pose;

/**
 * The way a living unit faces at the playback's display time (Facing above), given its target in
 * `combat.state`: an angle about the vertical, as `facing()` gives. null when it has nowhere to face
 * or is dead, and the scene keeps the way it faced.
 */
export function fightFacing(playback: Playback, unit: number, target: number | null): number | null;

/**
 * How long after its death a unit breaks into shards, in seconds: half its `death` clip, or 0 for a
 * model or pawn without clips.
 */
export function sinkDelay(lengths: ClipLengths | null): number;
```

- `Effects.shardsShare(unit, delaySeconds, time?)` (effects.ts) is below 0 until `delaySeconds` after the unit's death, then rises from 0 to 1 over its shards' life; the scene hides the unit from 0 and passes its `sinkDelay`.


### Effects

How abilities, hits and statuses look: the **punchy** style, chosen on 6 November 2026 from the study in `packages/client/art/effects-study/` (its README has the comparison), bold and readable at the game's camera distance. What is live at a display time, and how far through, is worked out without Three.js in `effects.ts` from the playback's events, as each tick is processed; `fx.ts` draws it. Colours, sizes and times are in `look.ts` *(placeholders)*, the ability table too (`ABILITY_LOOKS`).

- **Each ability's look:** a colour, and for a projectile its kind (an arrow, a bolt, a stone, a fireball), from a table in the client by the id of the unit or monster whose ability it is, with a default by damage type: physical gold, magic blue-white. The table has every unit's and monster's ability, and a test keeps it so.
- **Wind-up,** from the `cast` event to its `releaseTick`, or to its `interrupt` (Interrupt below), from the cast's `aims` (`sim-spec.md` section 14):
  - The caster's `cast` clip plays (section 5, Animation) and a glow gathers at it, in the ability's colour.
  - **Telegraph:** for an enemy aim with hexes, those hexes light in the ability's colour, edged in the caster's side's colour (blue for the near side and red for the far one), so a glance says whose it is, building and pulsing faster towards the release. For a charge, the hexes of its line. Each flashes on its own `landTick` and fades over 0.35 s. The fill is light added to the ground; the edge is painted over it, as light in a side's colour added to the pale stone would wash out to grey.
  - **Aim line:** for an enemy aim of units delivered by `projectile`, a thin line from the caster's chest, or a rigged archer's bow (Projectiles above), to each target's, or for a `bounce` to its first unit only, firming up through the wind-up, in the ability's colour edged like the telegraph.
- **Interrupt,** on the tick of an `interrupt` event, the stun having taken hold in the caster's wind-up (`sim-spec.md` section 10.6, Interrupts):
  - The cast's telegraph, aim lines and gathering glow cut off at once, dropping to nothing over 3 ticks (0.1 s). None of its hexes flashes, since nothing lands on them.
  - **Fizzle:** the gathered glow breaks where it was, at the caster, into a small puff of sparks in the ability's colour, dulled towards grey and fewer and dimmer than an impact's, which scatter a little and fall over 0.3 s. It is how a broken cast looks, set apart from a landing's bright burst, so a glance tells an interrupted cast from one that landed on nobody.
  - Nothing more of the cast shows: no release, no dash or charge setting off, no projectile, lob, impact or big moment, as for a caster that dies in its wind-up (Impact below).
  - No text: the fizzle, the stun's stars and `stun` clip (Statuses below, and Animation), and the mana bar, back at full from `combat.state`, already say it, and fights show no ability names either (Casts above). A word such as "Interrupted" over the caster would only restate what they show.
  - Reduced motion keeps it all, since it shows what happens.
- **Travel,** from `releaseTick` to each `landTick`:
  - **Projectile:** one for each unit of the aim, flying from the caster's chest, or for an arrow a rigged archer's bow, towards the unit's chest wherever it is, as a ranged attack's does (Projectiles above), with a long trail; an arrow is drawn thick enough to read in a volley, and an arrow's or thrown stone's streak is a bright core in the ability's colour over a wider edge painted in a deep, saturated cut of it, so it shows on pale stone and shells, where light added alone washes out; a thrown stone is dark against the sandstone; a `bounce` hops from unit to unit, landing on each one's `landTick`; a line projectile flies along its hexes. An aim with several hits looses one projectile a hit, each `hitGap` ticks after the one before, as the sim does.
  - **Lob:** in an arc from the caster's staff or hand to the aim's centre, or its first hex, with a thick trail, landing on its `landTick`. The arc is low (1.3 above the line at its middle), so from the starting camera it stays below the labels of the units between caster and target rather than passing behind them.
  - **Dash and charge:** the unit moves from `departTick` to `arriveTick` (Positions above); a charge leaves a ribbon of light in the ability's colour behind it, and dust.
- **Impact,** on each landing:
  - A burst of sparks at each unit reached, in the damage type's colour, and a glow. The units reached are those the landing's events name: the caster's ability damage, heals, shields and statuses on that tick.
  - For an aim of hexes, a shockwave ring on the ground from its centre (or the caster, for the selectors round it) out to them, a thin band (7% of its radius) that stops at the aim's furthest hex, with a fainter second ring a moment behind and a burst of sparks; for a line or charge, a small ring at each hex as it lands; for a cone, a small ring at each of its hexes, sweeping out from the caster (each 0.025 s per world unit further than the nearest), not a circle round it. And the hexes' flash. Rings fade out over 0.5 across the board's edge, so one round an area at a corner stops at the board. A lob's blast also has a glow at its heart that lights the ground round it, and leaves a scorch that fades.
  - For an ally aim, a wave on the ground from the caster through the hexes, at 40% of a shockwave's brightness, since it threatens nothing, and a glow at each unit reached.
  - If the caster dies before something of its cast that needs it comes (the wind-up's glow, telegraph and aim lines, a strike, a dash's or charge's landings, a projectile not yet loosed), that never shows; projectiles and lobs that have left land anyway, with their impacts (sparks, glows, and for a big one the big moment), as they do in the sim (`sim-spec.md` sections 10.6 and 14). A multi-hit's projectiles count as left once each is loosed, `hitGap` ticks after the one before.
  - **The end:** nothing after the fight's `end` happens (`sim-spec.md` section 13), so nothing still to come of a cast is drawn, though display time runs on through the afterglow: a wind-up's glow, telegraph and aim lines end as the fight does, and what was still to come of a cast (its release, a dash or charge setting off, projectiles, lobs and their landings) never shows; a charge's ribbon fades from the end. The landings on the end tick itself, such as the blow that ends it, still show. Basic attacks and movement already under way are not cut: a ranged attack's shot fired just before the end still flies, a melee lunge still plays, and a charge that has set off still rides to its hex, though none of them lands.
- **Every hit,** from an attack or an ability, as its `damage` event comes:
  - The target is pushed 0.22 away from the source and back over 6 ticks, and squashes 16% and springs back. It doesn't flash: the push, the squash, the impact and the health bar's chunk show the hit.
  - Its health bar shows the health lost as a pale chunk after the bar, which holds for 0.25 s and drains over 0.35 s.
  - Numbers pop in, from 1.7 times their size to their size over 4 ticks, about their bottom edge, then rise and fade as before (Numbers above). The pop scales an element inside the one `CSS2DRenderer` positions (`ui/float.ts`): CSS's `scale` on that one would multiply the screen offset the renderer writes into its `transform`, and the number would start far from its unit and fly in.
- **Big moments:** an ability landing on 3 or more enemies at once, or with a wind-up of 0.5 s or more landing on at least one. Enemies, so a heal or a horn that reaches three allies, or a long wind-up that misses, doesn't shake the board.
  - The camera shakes, by up to 0.14, dying away over 0.5 s; big moments together shake it no further. It moves the camera for the frame only, never the controls' state.
  - **Hit-stop:** the caster and the units it reached hold their clip's pose for 0.08 s, then catch it up over the next 0.08 s at twice its speed, so they are back in step 0.16 s after the hit. Their positions don't hold, nor does anything else. The clock doesn't stop, so playback keeps the sim's pace and an online fight its timing (`server-spec.md` section 5.3).
  - An area of radius 2 or a lob flashes the screen, faintly, in the ability's colour.
- **The flank charge:** a Rider's charge 2 seconds in (a `dash` of kind `flank`, `sim-spec.md` section 14) leaves a ribbon of light behind it in the Rider trait's colour, and dust, as an ability's charge does, so the charge into the second line reads. Its bonus damage lands as a hit (Every hit above), with the sparks of an impact.
- **The prey:** from each `prey` event, the prey is marked for the rest of the fight, until it dies, in the hunting side's colour (blue for the near side, red for the far one), plain enough to read on a full board at a glance wherever it stands: the Nazgûl's mark beside its medallion, level with its health bar, with the bar's frame ringed in that colour, so the mark shows wherever the bar does and goes with its own unit where labels crowd; and its hex on the ground under it, lit faintly and outlined, growing in and sending out a ping a little under once a second (none under reduced motion), so it shows even where its label is off screen or under the top bar (`effects.ts`, drawn in `fx.ts`, the numbers in `look.ts`). A new `prey` event moves the mark to the new prey.
- **Shrugs:** on a `shrug` event, a brief flare in gold where the stun's stars would have circled, at the Hobbit's head, over about 0.3 s, and one of its pips goes out (section 4, Overlay). No stars and no `stun` clip, since the stun never took hold. Reduced motion keeps it, as it shows what happened.
- **Statuses,** while they last, from their `status` events and `combat.state`, and never past their unit's death: as it dies its rings shrink away over 0.15 s, as its stun stars and shell go, so nothing is left on its empty hex.
  - **Stun:** gold stars circling the head, with the `stun` clip.
  - **Buff:** a thin ring under the unit while it lasts, in the stat's colour. Buffs that last the rest of the fight (traits, abilities and items, such as the Archer trait's, Gimli's and Grond's stacks) show nothing, as they would otherwise come on every attack; growing power's and the tide of battle's show as their count on the label instead (section 4, Overlay).
  - **Slow** and **Armor or Magic Resist reduction:** a thin ring under the unit while it lasts, icy blue for a slow and dark red for a reduction.
  - **Shield:** a faceted shell round the unit, popping in when the shield starts and rippling when it absorbs damage, until it expires or is used up. It is faint and fits the unit (0.85 of its chest height, plus a little, at most 0.82), so the unit and its swing read through it; its faceted edges carry the look.
  - **Untargetable:** the fade, as before.
- **Gifts,** from the fight's `gift` events at tick 0 and the `gift` field of `heal` and `shield` events (`sim-spec.md` section 12.5, Gift events), on both sides:
  - **Callout:** each `gift` event slides a small leather plaque with the Gift's tier icon and name in at the edge of the screen on its team's side, the near side's at the bottom left and the far side's at the top left, holds it 1.6 s and fades it over 0.3 s. Several stack in the order of their events, 0.15 s apart. Only the name: what the Gift does shows on the board.
  - **Stat Gifts** (Beorn's Honey, Swift as the Wind, Shield Wall, High Ground, Lore of the Wise, March of the Ents, and Wisdom of the Istari's Ability Power): a band of light in the Gift's tier colour sweeps across its team's half, left to right on screen, over 0.6 s, and each unit the event lists gets a ring at its feet in that colour that swells in and fades over 0.8 s. A team's stat Gifts share one sweep, in the highest tier's colour.
  - **Mana Gifts** (Gandalf's Fireworks, Wisdom of the Istari): sparks in the tier's colour burst over each unit listed, and the part of its mana bar that the Gift gave stays tinted in that colour until its first cast.
  - **Light of Valinor:** a column of warm gold light drops onto each unit listed as its shield comes, and fades over 0.6 s.
  - **Horn of Helm Hammerhand:** three thin rings in mithril roll out from the middle of the Horn's team's back edge across the enemy half, 0.3 s apart, each over 1 s, as the stuns take hold.
  - Hands of the King, The Last Alliance and The Fellowship have no mark in the fight: the damage meter shows Hands of the King's healing (section 8), and the unit's card the amps (Unit cards).
  - Reduced motion keeps the callouts, the rings at the feet and the tinted mana, which show what happened, and leaves out the sweep, the sparks, the falling columns and the rolling rings.
- **Deaths:** halfway through its `death` clip (section 5, Death), where it stands, the unit breaks into faceted shards in its livery colour (a pawn's in its stone), which fly out, fall and shrink away over 0.7 s. It does under reduced motion too, since it shows the death.
- **Reduced motion:** no shake, hit-stop, screen flash or squash. Telegraphs, flashes, projectiles, status marks and numbers stay, since they show what happens.
- **Cost:** effects use meshes and materials made once and reused, one instanced mesh for each kind of piece, and two point lights in the scene from the start (unlit until a caster's fire or a lob's blast needs them), so the first of a kind compiles no new shader: the scene compiles them all, for the texture it draws into (section 3, Arena), as it starts. Effects come only on the ticks of the events that make them, so a frame between ticks allocates nothing. The cast ring under a caster, the ability's name in a pill above it and the chevrons rising round a buffed unit are gone, as fights were cluttered.


### The Captain's file

In planning on the play page (`game-spec.md` section 12, Drag and drop), a Captain's file lights on the board, so the person can see which allies it lifts (`design.md` section 4; `sim-spec.md` section 5, File).

- **When:** while a Captain is dragged over a board place, the file of that place; while the pointer is on a Captain standing on the board on screen, the person's or another player's, the file of its hex. By touch, while a finger drags one, and while its card shows from a long press or a tap.
- **What:** the file's hexes on the half on screen light faintly, in a colour of their own (look.ts), under the drop marker. The rest of the file, on the enemy's half, which planning doesn't show, isn't drawn.
- It goes as soon as the drag ends or the pointer leaves the Captain. A Captain on the bench has no file.
- It is worked out without Three.js or the DOM, from the sim's `inFile` (`hex.ts`), and drawn with the effects' instanced meshes.
- **The Captain's card** keeps clear of its file: where the card would cover any of the file's hexes, it goes beside the Captain's label and the file together, on the Captain's side of the file, level with the label, where it fits there, and otherwise where it would have gone (`tip-place.ts`, from the file's bounds on screen).

---

## 6. Controls

- **Fight:** team A board, team B board, seed, stage, and a New fight button.
  - Presets: duel, tanks, archers, mixed, full, items (all 21 combined items), ring (a One Ring bearer), rings (the Three, the Seven and the Nine), stars (Frodo, Aragorn and Éomer at 1★, 2★ and 3★, for star levels on models), rohirrim (two Hobbits with the Rohirrim: Riders, the tide of battle and two Captains; against traits with seed 2, Sam shrugs off a stun), traits.
  - PvE rounds: `pve-1-1`, `pve-1-2`, `pve-1-3`, `pve-2-7`, `pve-3-7`, `pve-4-7`, `pve-5-7` and `pve-later`, one for each round in the sim's `PVE_ROUNDS` (`data/pve.ts`, `game-spec.md` section 9.7) and built from it, so they follow the data: the round's monsters as the game places them, 1★ and without items, on its hexes in the team's own perspective, so they fit either side. The pickers list them in a group of their own, as "PvE 1-1" to "PvE later". For example `#a=full&b=pve-later` is the Balrog's round. The stage is still the one picked.
  - Random: 7 units with star levels from 1 to 3 and up to 3 random items each, placed at random on their half, from the seed and the team.
- **Playback:**
  - Play/pause, an icon button that the space bar also toggles.
  - Step one tick, an icon button, also ArrowRight or `.`.
  - Restart, an icon button.
  - Speed: a segmented control of 0.25×, 0.5×, 1×, 2× and 4×.
  - The current tick, time and overtime.
- **URL:** the fight settings are kept in the URL hash, for example `#a=full&b=traits&seed=3&stage=2`, so a fight can be shared and reloaded.
- **Fight links:** a fight from a game, which the play page copies for a bug report (`game-spec.md` section 12, HUD), as `#fight=…&v=…`: the fight's input as JSON in URL-safe base64 (`fight-link.ts`), and the game's version it was played in. The sim replays an input exactly, so the viewer plays the fight as it went, from the side of neither player. Anyone can make a link, so the viewer checks its input as the sim checks a fight's, keeping only the fields the sim reads. A note beside the brand says where the fight came from: "Fight from a game"; "Fight from v0.1.0" in amber when it was played in another version, since numbers change between versions and it may play out differently, which its tooltip says; or "Broken fight link" in red, with the reason in its tooltip, when the link can't be read, as when it was cut short, or its fight can't be played, and then the chosen boards play instead. Where the brand shows only its icon, the note does too, and its tooltip gives its words. The seed and stage fields show the linked fight's; the board pickers keep their choices. Restart plays the linked fight again, and New fight leaves it for the chosen boards, with the hash and the note going.
- **Damage meter:** a Damage button next to Log opens and closes the meter (section 8), with a switch between teams A and B, since the viewer takes no side.
- **Frame rate:** both pages run a frame whenever the browser offers one, as many a second as the screen shows. A 30 fps toggle (in the menu of the play page's top bar, a "30 fps" button next to Log in the viewer) caps them at 30 a second (frame-cap.ts), to spare the GPU and the battery; the browser remembers the choice, for both pages. The cap skips whole frames and the next frame run counts their time, so display time still follows the clock: fights play at the same speed and timers run the same either way. Frames come on a steady grid, a little early allowed, so a 60 Hz screen gets every other frame, and after a long gap the grid starts afresh rather than catching up. It is off by default, apart from on the play page on a touch device, where it starts on (`game-spec.md` section 12, Phones and tablets).
- **Event log:** one line per event except moves, with unit names, newest last, coloured by the kind of event, with casts, interrupts, deaths and the end marked. An `interrupt` line names the caster, its ability (from the cast it interrupts) and the unit whose stun interrupted it. A `shrug` line names the Hobbit, the unit whose stun it shrugged off and the shrugs it has left; a `prey` line names the prey and the side hunting it; a `dash` of kind `flank` reads as a Rider's flank charge at the enemy it goes for.

---

## 7. Tests

The parts without Three.js are tested with Vitest:
- the hex layout;
- random boards, which are valid and the same for the same seed;
- fight links: a fight with items, the One Ring and Gifts survives the round trip and replays to the same result; links use only URL-safe characters and keep only the fields the sim reads; a link cut short, garbled, of the wrong shape or with a fight the sim won't play is broken, with the reason; the note for the same version, another version, no version and a broken link;
- the PvE round boards: one for each round in `PVE_ROUNDS`, the game's monsters for that round at 1★ without items on the data's hexes, the same on either side, and a fight against each that plays to its end with them on either side;
- playback timing, the afterglow at no more than normal speed and the pose time running on after it, paused too, interpolated positions and projectiles, a unit that dies mid-move or mid-dash staying where it died, a dash the fight ends before, or whose cast is interrupted, never setting off, floating texts on a unit starting clear of each other, and that frames between ticks keep the same lists of effects and events, so they allocate nothing;
- that a floating number pops in on its inner element, never the one `CSS2DRenderer` positions (ui/float.ts);
- the frame rate cap: every frame while off; 30 a second while on at 60, 120 and 144 Hz, on a steady grid, with frames a little early or late; a frame up to 2 ms early runs; every frame of a slower screen; no burst after a long gap; switching on and off from the next frame;
- when the scene draws a frame (a fight as its pose time moves, after its afterglow too, planning while a unit idles and motion isn't reduced, every frame while a star-up plays, otherwise only after a change), and that pawns swap for their models only once a shader is ready, at most 3 a frame, and again as more load;
- which effects are live at a display time and how far through (effects.ts), the A1 marks below among them: telegraphs and aim lines through a wind-up, a cast whose caster dies in its wind-up, a cast interrupted in its wind-up (its telegraph, aim lines and glow ending over 3 ticks from the interrupt, the fizzle, and nothing more of it, its dash or charge included), projectiles and lobs in flight as their caster dies landing with their impacts, nothing of a cast still to come as the fight ends, projectiles (one a hit for several hits, and a bounce's hops) and lobs to their landings, a charge's ribbon between its ticks, impacts (a cone's sweep over its hexes, an ally wave's dimness), hits (flash, a hit while still flashing flashing less, push, squash, the draining chunk, popping numbers) and big moments (shake, hit-stop, the screen flash) and small abilities without them, status marks and their end as their unit dies, shards, reduced motion, that every ability has a look, a ranged basic attack's sparks as its shot lands, that every unit and monster with range has a shot look, and that frames between ticks keep the same lists;
- which clip each unit plays at a pose time and how far into it, a victory longer than the afterglow playing out after it, then held, giving way to `idle` and coming back at each winner's own times, with a winner's label lifted and let down with it, fades and cuts, an action before a stun on the same tick, `stun` taking over from an interrupted cast and the cast not coming back after the stun, reduced motion, planning's `idle`, dying units breaking up from halfway through their clip (`sinkDelay`), and which way units face as they move, dash and turn back (section 5, Animation); the clips a unit's, monster's or summon's model needs, seven or the six without `cast`, and that a model without `cast` is never asked for it, through a goblin's whole fight and even for a cast it should never have;
- which units, monsters and summons have an ability, and that monsters and summons are drawn with their 1★ model (units.ts);
- the livery: every faction, roster unit, monster and summon in `livery.json` and nothing else, a roster unit in its own faction or a colour, each monster in a colour of its own and each summon in its faction's (livery.ts);
- the 1★ model files: every unit has one, a single mesh with a `team` material on it, and every one is rigged: one skinned mesh with the 16 bones within the budget, `root` at the origin with every bone below it, exactly the seven clips at their lengths keyed on whole frames, loops that end where they start, one bone per vertex, under its size, its attack striking and its cast's hits on the sim's ticks, as its armature's extras `strike` and `hits` give them, with each clip playing on past them (section 4, Rigs and clips), and its `reach` in its armature's extras (section 4, Models), and, for a ranged unit, its `muzzle` ahead of it, above the ground and within its reach, and none for a melee unit (section 4, Rigs and clips);
- each arena's file: within its budget, with its baked occlusion and no normals; the court round the board and bench clear, the band round it low, and nothing under a hex reaching its top (section 3, Arena); Mordor 2b as the default arena, and a saved choice that isn't an arena falling back to it; an arena that failed to load being tried again;
- the page's size: portrait whenever it is taller than wide, the compact layout at 500 CSS pixels tall and below and not above (screen.ts);
- touches: a tap, a press held 0.4 seconds as a long press that doesn't tap, a move of 8 CSS pixels as a drag and less as a tap, a second finger turning a press into the camera's and never a tap or a drag, and a cancelled pointer ending the gesture with nothing done (gestures.ts);
- the camera: every view starts within the limits, the compact layout's planning views among them, with the board and bench, or the near half and the bench, inside the room the overlay leaves at 568 × 300 and at 956 × 440 and on phones between, and above the open drawer on phones at least 340 pixels tall, the fog never reaches a unit on the board or the bench, and the whole board and bench are in focus from each view's starting point (look.ts);
- unit cards (tips.ts, abilities.ts): every unit's card in the shop, its role, traits, stats and ability, a shopper's copies and trait counts, an owned unit's items raising its stats and its traits counted on its owner's board, the Gifts' part of its stats on the board, by row, and none on the bench, the Gifts' part on a fighting unit, the Amp and its parts, a fighting unit's bars and the damage it has dealt, a monster's card, and that an ability's parts say the same as its text with each star level's numbers;
- the portrait files: every unit has one, a square WebP of 384 pixels (section 4, Portraits), and a unit without one gets no portrait's address;
- the item art files: every item has one, the One Ring one per Corruption tier and Smith's Tongs one (section 2, Item art), each a standalone SVG on the 64-unit grid whose `url(#…)` references resolve within it, all different, with nothing else in `public/items/`;
- the monster and summon model files: each whose `.glb` is in `public/models/` is checked as fully as a unit's 1★ model: one mesh with a `team` material, rigged, one skinned mesh with its bones within the budget (the 16 for a figure, a mount's and none of a figure's but `root` for a beast, the warg and the Mûmak, with `mount_body` hanging from `root`, and `root`, `body` and tentacles for the Watcher), exactly its clips (the six without `cast` for one with no ability, with no `hits`, or the seven), its strike and hits against the sim (a monster's range from its own stats, its ability from `data/monsters.ts`; summons are melee with none), its `reach`, a `muzzle` only if it attacks from range, and under 225,000 bytes, or 330,000 for a Large monster. None has a 2★ or 3★ file, and those listed in the test's `MONSTERS_MUST_BE_RIGGED`, all nine, must be there;
- the 2★ gear model files: every unit's is rigged, with the same checks as a 1★ model's rig but under a gear model's size, and has its 1★ model's bones, each hanging from the same one, and clips as long (section 4, Star levels);
- the event log text, an interrupt's, a Gift's, a shrug's, a prey's and a flank charge's lines included;
- what effects.ts works out for Gift events: the sweep and the rings at the feet for stat Gifts, sparks for mana Gifts, Light of Valinor's columns, the Horn's rings, and reduced motion; and what callouts.ts works out: a callout for each `gift` event, stacked in their order, and the tinted mana until the first cast;
- the A1 marks (effects.ts, playback.ts): a flank charge's ribbon between its ticks, the prey's mark from its `prey` event to its death and moving to a new prey, its ring on the ground growing in and pinging, with no ping under reduced motion, a shrug's flare and the pips going out one by one, the stacks' counts from the `status` events of growing power and the tide of battle and no others, a long-melee blow's lunge reaching a target 2 hexes away, and the Captain's file lit while one is dragged or pointed at and gone after;
- the damage meter's rows: totals and parts per tab, the Gifts' part in Healing, summons in their owner's row, the Eye's Nazgûl in its own, order and ties, and the team's total for the play page's drawer;
- item and Ring of Power colours and descriptions, Gift descriptions, the One Ring's, and Smith's Tongs';
- the icons: every trait, Gift tier, round type and label status has one, each trait its own;
- trait text, for the person's board and for another player's, and the trait tracker's rows, the forge's heat among them, as numbers and as the compact layout's embers, a crest's pip and the row of a crest with no unit of its trait;
- the Gift chips: the totals of lasting Gifts, what a random Gift drew in its tooltip, The Fellowship's amp now and on a drop, the rows a dragged unit would get a row Gift on, and the HUD's Gift badges with the highest tier's colour;
- where a tooltip's card goes (tip-place.ts): above or below what it describes, beside it in the compact layout, inside the window, and clear of a Captain's file;
- tooltip content, the HUD's values, the players list's rows, a round's results and the timer, and what the HUD, the players list and the trait tracker show while the person's fight plays;
- the model a star level uses, falling back to the level below, its scale within the hex, and its label height: 1.8 above the ground, clear of the attack and cast clips, and a winner's rise to clear its victory pose (stars.ts);
- star-ups (starup.ts): a merge found by its kept copy's id and its spent copies by unit, star level and place, a copy from outside the board and bench, a cascade as one 3★ star-up, no star-up between views of different players, waiting merges 0.25 s apart in place order, what is live at a time and how far through for 2★ and 3★, the hit-stop holding it, no shake or hit-stop while a fight plays, a star-up carried on after the view is drawn again and stopped when its kept copy is gone, the bells' times, and reduced motion;
- what an ability does in words (abilities.ts), how a shop card marks a unit the person has, and that a full bench shows on a click rather than on the card (shop.ts), the stage tracker's rounds (hud.ts), and that a round's result reaches the stage tracker only once its results have been shown, and that the gold its results show coming in is the gold the next match step starts with (flow.ts).

The Three.js scene and the pages are checked by building them and looking at them in a browser.

---

## 8. Damage meter

A panel on both pages, with one row per unit of a team, showing what it has done so far in the fight. It adds up the fight's events (`meter.ts`, without the DOM), so it follows playback and never changes the fight.

- **Tabs:** Dealt (`damage` events by source), Taken (by target), and Healing (`heal` and `shield` events by source, those with a `gift` as a part of their own).
- **Amounts:** in full: a damage event counts its whole `amount`, including what a shield absorbed and any overkill. A shield counts the amount it gave.
- **Summons** count for the unit that made them, the `spawn` event's `owner` (`sim-spec.md` section 14): an Orc for the Orc trait's grunts, the caster for an ability's. The Eye's Nazgûl has no owner and gets its own row.
- **Rows:** every unit of the team that has spawned, those that have done nothing too, most first, ties by unit id. Each row shows the unit's name, star level and total, and a bar as long as its share of the top total, split by damage type in the floating numbers' colours (physical orange, magic blue, true white), or into healing in green and shielding in silver, with what Gifts gave (heals and shields with their `gift` set, `sim-spec.md` section 12.5) as a part of its own, hatched in the Gift's tier colour, after the rest. Dead units are dimmed. Hovering a row lists its parts, naming each Gift.
- **Opening and closing:** it starts closed. Whether it is open and which tab is picked are kept in the browser's local storage, shared by both pages.
- **Fight viewer:** at the top left, with a switch between teams A and B. A Damage button in the top bar opens and closes it, and so does the panel's close button.
- **Play page** (`game-spec.md` section 12): a drawer at the bottom left, under the trait tracker and as wide as it. Its head is the switch: it shows Damage, the total the person's units have dealt so far and an arrow, and a click opens the drawer upwards from it, with the tabs and rows under the head, or closes it back to the head. There is no button in the top bar and no close button. Only the person's own fight and team: the drawer shows while their fight plays and through its results, and it follows the fight as it plays, then shows all of it in the results, even if it was skipped. It isn't there in a Council or planning, or in a round when the person had no fight.
