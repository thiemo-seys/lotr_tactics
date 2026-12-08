# Visual polish: where the game looks unfinished, and what AAA would take

A review of how the game looks, made on 8 December 2026 from `main` at `3a2e535`. It answers two questions: where does the game visually lack polish, and what would it take to look like an AAA game? It changes no rule and no code. The recommendations at the end are suggestions for the specs, not decisions.

## Summary

The foundations are better than most hobby auto battlers have: rigged models for every unit at 1★ and 2★, six arenas, a post-process pass with depth blur, a grade and a vignette, a consistent HUD on the play page, and portraits on the shop cards. Every hit already pushes and squashes its target, and big moments shake the camera, flash the screen and hold the units in a hit-stop (`docs/viewer-spec.md` section 5, Effects).

What it lacks is the layer that makes a scene feel finished: units standing on the ground rather than over it, units that stand out from the board, light that glows, and a world that moves. In order of how much each would change the picture:

1. **Nothing casts a shadow.** The client has no shadow maps, contact shadows or ambient occlusion, so units look pasted onto the board.
2. **Units are hard to read.** They are thin, realistically proportioned and small on their hexes, in browns and greys on a brown board, and their health bars are nearly as wide as they are.
3. **Light is flat.** One sky light and one sun, no environment map and no bloom, so lava, casts, projectiles and sparks don't glow.
4. **The board looks laid on top of the arena.** The hexes are the same stone in every arena; only the paving showing through them changes.
5. **The overlay is crowded in a full fight.** Floating numbers from neighbouring units pile up, small and low in contrast.
6. **Shields read as debug geometry.** A shield's faceted shell is drawn as its edges, which look like a wireframe.
7. **The arenas are still.** Nothing in them moves.
8. **Animation is missing its last layer.** Reactions to hits and the 3★ book models' rigs are still to do (`docs/animation-plan.md`, Later).

AAA is a question of budget and team as much as of looks. The gaps that tuning can't close are hand-made art, deforming skins with hand-keyed or motion-captured animation, a VFX pipeline, the licence, and performance proven on real hardware (What AAA would take). A polished indie game is in reach, and most of the way there is work in the client's lighting, shaders and effects rather than new models (Recommendations).

## Method

- `pnpm dev` served the client and the game server. Chromium, from Playwright, opened the fight viewer at `/` (the `full` preset against `traits`, seed 1, stage 2) in three arenas, and the play page at `/play.html#bots&seed=7` in planning and in the first PvE fight.
- The viewport was 1600 × 900 CSS pixels. Figure 2 is a crop of the board at 2×, the rest are at 1×.
- The browser was headless, with software WebGL (SwiftShader). That draws what a GPU would, but says nothing about frame rate, so this review doesn't judge smoothness. Full boards have only been checked with software WebGL so far (`docs/status.md`, Open).
- The client's code was searched for shadows, environment maps and post-processing, and the findings checked against `docs/viewer-spec.md`, so that a deliberate choice is described as one.
- Nothing was changed for the screenshots, and the console showed no errors.

## What already works

- **Models:** every unit and monster has a model in a consistent faceted low-poly style, rigged with seven clips at 1★ and 2★, with gear at 2★ and a book model at 3★ (`docs/status.md`, Art and models).
- **Arenas:** six, each with its own lights, fog and grade, and the board in focus with the arena blurred round it (`docs/viewer-spec.md` section 3, Arena). Ruins and Edoras (figures 3 and 4) are pleasant backdrops.
- **Feedback:** wind-ups with telegraphs and aim lines, projectiles in each shooter's look, push and squash on every hit, a draining chunk on the health bar, and shake, hit-stop and a screen flash for big moments. The star-up is a proper show piece.
- **Interface:** the play page's HUD (figures 5 and 6) is coherent, framed in one metal-and-parchment style, with icons for traits and players and portraits on the shop cards.
- **Accessibility:** the sides are told apart by the shape of their health bars' ends as well as their colour, and reduced motion is respected.

## Where it lacks polish

### 1. Nothing casts a shadow

![Figure 1. A full fight in Mordor](../screenshots/visual-polish/01-fight-mordor.webp)

![Figure 2. The middle of the same fight, close up](../screenshots/visual-polish/02-fight-close.webp)

No light casts a shadow, and nothing is drawn under a unit to stand for one: no blob, no contact shadow and no ambient occlusion. The units in figures 1 and 2 have no point of contact with their tiles, so they seem to hover. Shadows are also what tells the eye how tall something is and where it stands from this camera angle. Of everything in this review, this is the biggest single reason the game looks unfinished.

### 2. Units are hard to read

- **Size:** a unit fills about a third of its hex's width. A unit's gauge, its medallion with the health and mana bars, is almost as wide as the unit under it (figure 2), so the eye goes to the bars rather than to the figures.
- **Proportions:** the models are proportioned like people, with thin limbs and small heads and hands. Seen from above and far away, a thin figure turns to noise. Games in this genre exaggerate: big heads, hands, weapons and shoulders, so each unit reads by its silhouette at a glance.
- **Contrast:** the palette is muted and earthy by design, with the livery as the only saturated part (`docs/viewer-spec.md` section 4, Colour). On Mordor's orange-brown board, brown cloaks and grey steel nearly vanish (figure 1). The livery is too small at this distance to carry a unit on its own.
- **Planning:** the planning view (figure 5) frames the whole board, and a unit on the bench is tiny in the corner. The compact layout already draws units bigger in planning (`docs/reports/mobile-ui-vs-tft.md`, Status); the desktop layout doesn't.

### 3. Light is flat

- The scene is lit by a hemisphere light and one directional light. Materials are `MeshStandardMaterial`, but the scene has no environment map, so they have nothing to reflect. The spec already notes the cost: steel has to stay at a metalness of 0.15 or less, or it draws dark (`docs/viewer-spec.md` section 4, Colour). So metal can't read as metal, and every surface has the same dull sheen.
- The post-process pass (`post.ts`) blurs, grades and vignettes, but has no bloom. Mordor's rivers of fire, the glowing cracks, the 3★ medallion's glow, casts, projectiles and sparks are all drawn bright but don't glow past their edges, so they read as orange or white paint rather than light. Bloom is also the cheapest way to make the existing hit and cast effects feel stronger.
- There is no rim light, so nothing separates a unit's outline from the board behind it.

### 4. The board looks laid on top of the arena

![Figure 3. The same fight in the Ruins](../screenshots/visual-polish/03-fight-ruins.webp)

![Figure 4. The same fight in Edoras](../screenshots/visual-polish/04-fight-edoras.webp)

The hexes are the same worn stone in every arena, 72% opaque so the paving shows through (`docs/viewer-spec.md` section 3, Board). That tints them to each arena, but they keep the same shape, pattern and sheen in Mordor's basalt, the Ruins' sandstone and Edoras's flagstones (figures 1, 3 and 4). They read as a board game set down in the scene rather than ground that belongs to it. The two halves are different stones, pale sandstone near and a redder stone far, but in these screenshots the difference is slight. The bench (figure 5) is a row of plain dark squares.

### 5. The overlay is crowded in a full fight

- On a full board, the gauges overlap each other and the units behind them (figure 2, the middle rows).
- Floating numbers from units next to each other pile up into columns, such as 25, 45 and 44 at the top of figure 2, and 63 over 90 on the left. Each unit's own numbers start clear of each other (`docs/viewer-spec.md` section 5, Numbers), but nothing keeps neighbours' apart.
- The numbers are small, and the fading ones are grey on brown. Big hits and crits don't stand out from chip damage by more than size. The numbers' damage types are still told apart by colour alone, which `docs/viewer-spec.md` section 2 (Never colour alone) already lists as to fix.
- The medallion shows the same Star of Elendil on every 1★ unit, so on a board of 1★ units it repeats twenty times and carries no information.

### 6. Shields read as debug geometry

A shield's faceted shell is drawn as the edges of an icosahedron, as thin prisms (`shellEdgeGeometry` in `fx-parts.ts`), with a faint fill. Four of them are in the middle of figure 2. The faceted shape fits the art style, but a bright wireframe round a unit looks like a physics debug view rather than magic, and it hides the unit inside.

### 7. The arenas are still

The arena never moves (`docs/viewer-spec.md` section 3, Arena). Mordor has rivers of fire with no flicker, smoke, embers or heat haze; Edoras has banners that don't stir; the Ruins have no dust or birds. A frame with nothing new isn't drawn at all, which is what lets a paused fight, planning under reduced motion and the board behind the menu cost next to nothing. Any motion in the arena gives that up (Recommendations, 7).

### 8. Animation is missing its last layer

- The 3★ book models are static, by the user's choice (`docs/animation-plan.md`, Later), so a unit at its strongest moves least.
- Reactions to hits, a second attack and channelled casts are still to do (`docs/animation-plan.md`, Later). The push and squash on every hit move the whole model, but the body itself doesn't flinch, stagger or recoil.
- The rigs are rigid: each faceted part moves as one solid piece. That fits the style, but it limits how much squash, stretch and follow-through a clip can have.

### Smaller points

![Figure 5. Planning on the play page](../screenshots/visual-polish/05-planning.webp)

![Figure 6. The first PvE fight](../screenshots/visual-polish/06-pve-fight.webp)

- The fight viewer at `/` is the first page someone sees, and its top bar is a dark-slate tool with fields and selects (figure 1), in a different style from the play page's (figure 5). That's fine for a tool, but the game's front door should be the play page or a title screen.
- In the first PvE fight (figure 6) three small units fight in the middle of an otherwise empty board. A camera that framed the fight, rather than the whole board, would make it read better.
- The shop cards all sit on the same radial burst, so a row of cards has little variety apart from the portraits.

## What AAA would take

AAA describes a budget and a team more than a look. Teamfight Tactics, the genre's reference, has character artists, animators, VFX artists, technical artists, UI and UX designers and audio people, and years of live service behind it. These are the gaps that tuning can't close:

- **Hand-made art.** Models built from Python scripts in Blender have a ceiling. AAA characters are sculpted and hand-painted, with silhouettes and textures designed one by one, and concept art before any model.
- **Animation.** Deforming skins rather than rigid parts, and hand-keyed or motion-captured clips with anticipation, follow-through and secondary motion on cloth, hair and capes. Each unit gets reactions to hits, several attacks and a victory of its own.
- **A VFX pipeline.** Flipbook textures, shader-driven effects and a library of effects for each ability, made by people who do only that.
- **Polish across the whole experience.** A title screen, menus, transitions between rounds, a lobby, a cinematic camera for big moments, and a fight's end that celebrates.
- **The licence.** *The Lord of the Rings* can't be shipped commercially without one. `docs/ip-swap.md` plans for replacing it, which is the realistic route.
- **Performance on target hardware.** A frame rate proven on budget phones and integrated GPUs, not only software WebGL, with quality settings to match.

## Recommendations

In order of visual payoff for the work. Items 1 to 6 are mostly work in the client: lighting, shaders, post-processing and effects, with no new models. Each changes `docs/viewer-spec.md` in the same change, and each has to keep to its rules: reduced motion, Never colour alone, and the cost of a frame on phones.

1. **Ground the units.** Start with a soft blob shadow under every unit, monster and summon: one instanced layer, as the effects' layers are, scaled for Large units and lifted with a thrown one. Then try a real shadow map from the sun, covering only the board, on desktop, behind a quality setting. Where: `docs/viewer-spec.md` sections 3 (Arena) and 4 (Body); `scene.ts` or a module of its own. Who: `low-poly-artist`, with `client-engineer` for the setting.
2. **Make light glow.** Add bloom to `post.ts`, with a threshold so only emissive and bright parts bloom: lava, glowing cracks, casts, projectiles, sparks and the 3★ glow. Then add a small environment map, generated rather than loaded, so metal can read as metal, and look again at the metalness limit in section 4, Colour. Where: `docs/viewer-spec.md` sections 3 and 4; `post.ts`, `look.ts`.
3. **Make units stand out.** Add a rim light or a Fresnel term to the models' material, neutral in colour so it says nothing about sides, and try drawing units about 20% bigger in fights. A pass on proportions (bigger heads, hands and weapons) is the larger and later step, since it means rebuilding the models (`pnpm models`) and checking every clip again.
4. **Give each arena its own board.** Make the tiles' stone, pattern and sheen part of each arena's look (`look.ts`, `ArenaLook`) rather than one stone for all: cracked obsidian in Mordor, mossy sandstone in the Ruins, flagstone and wood in Edoras. Give the bench tiles the same treatment.
5. **Clear up the overlay.** Keep neighbouring units' floating numbers apart, make big hits and crits larger and outlined, and give the damage types a cue other than colour. Consider shrinking gauges as the camera zooms out, and dropping the 1★ medallion's badge in fights where every unit is 1★.
6. **Redraw the shields.** Replace the shell's wireframe with a soft, faceted bubble lit at its rim (a Fresnel term), with a few bright facets that flash as it takes a hit, so the unit inside still shows.
7. **Let the arenas breathe.** Embers and ash over Mordor, dust in the Ruins, banners stirring in Edoras, flickering fire light. This changes "it never moves" in section 3, Arena, and means drawing every frame during fights at least. The frame cap (`frame-cap.ts`) and a quality setting can hold the cost down, and planning and pauses can stay still.
8. **Finish the animation.** Do reactions to hits first (`docs/animation-plan.md`, Later), since they add most to how a fight feels. Then rig the 3★ book models, if the user wants it.
9. **Check on real hardware.** Measure frame rate on a real GPU and on the budget Android phone and the iPhone (`docs/game-spec.md` section 12, Device check) before and after items 1, 2 and 7. Those three are the ones that cost the most to draw.

If one change comes first, make it items 1 and 2 together: a blob shadow and bloom. They're the cheapest changes here with the biggest effect on every screen.
