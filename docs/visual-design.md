# Visual direction

Use the landing page for title and action hierarchy, the Council for choices among portraits, and the final standings for dense information. Keep the brightest gold for the next action, an owned unit or an exceptional result. Pair colour with a number, symbol or label.

## Surfaces

Use the shared rules in `packages/client/src/styles/surfaces.css`. The Council, lobby, shop and results share a green-to-slate backdrop. Use the panel gradient for inventory, recipes and lobby contents. Leave space around the focal point. One fine edge is enough to separate neighbouring surfaces.

For cards, set the cost and card face on the portrait container. The Council and shop share the same light behind the figure. Keep the numeral and silhouette clear, and let the portrait fade into the caption. Reserve gold frames for ownership and the pulsing light for a purchase that completes an upgrade.

Use Cinzel for headings, names and short actions, Inter for explanations and status. Leave room for two lines on short cards. Keep focus visible above every border. Honour reduced motion.

## Shop review

Run `pnpm dev` and open [the style guide](http://localhost:5173/styleguide.html). This development page uses the real card renderer and the current roster. Tab to a card and press Enter twice to see ownership and the upgrade glow. Check the tooltip, disabled reason, empty slot and long names. Repeat at 1280 and 1440 pixels wide.

Then use [a seeded game](http://localhost:5173/play.html#bots&seed=7) to inspect the shop next to the board. Check the locked shop, item combinations, recipes, trait highlights and sell target. Compare the three reference screens with motion paused and fonts and art loaded.

### Before

![Shop with rays and stitched frames](visuals/shop-before.png)

### After

![Shop with soft portrait lighting, a fine cost border and shared inventory surfaces](visuals/shop-after.png)

Both captures use the same sample inventory and one unit per cost tier at 1440 pixels wide.

## Match HUD

Use the shop's dark controls for actions and its panel surface for information. The current round has a gold rim and a caption. Upcoming rounds have dotted outlines. Keep health, XP and the countdown in their own colours. A player looking at someone else's board should be able to find both the gold home row and the red viewed row.

### Before

![The updated shop with the earlier HUD](visuals/shop-in-game.png)

### After

![The updated round tracker, side panels, gold, level and Ready button](visuals/hud-in-game.png)

Both captures show the opening of seed 7 at 1280 by 800. The timer changes during capture.

### Unit tooltip

![A unit tooltip showing its cost, traits, stats and ability](visuals/unit-tooltip.png)

Use the unit's own colours behind its portrait. Keep the stats and ability on slate so they remain legible as the portrait changes.

For review, check a full stage track, active and inactive traits, an urgent timer, a full board and a low-health player. Tab through the controls and check that the focus ring remains visible.

## Gifts and overlays

### Gift selection

Keep the artwork and the tier emblem prominent. Use a two-pixel metallic frame and a soft glow around the emblem. Match the metal, tag and effect numbers to the tier. The gold focus ring sits outside the frame so keyboard selection stays visible for all three tiers.

![Three Gold Gifts with keyboard shortcuts and reroll controls](visuals/gift-offer.png)

### The Compendium

Use the Council backdrop for Codex and light pages for Lórien. Both use the same heading, navigation and search field. The focus ring surrounds the entire search field, including its icon.

| Codex | Lórien |
| --- | --- |
| ![Dark Codex with the selected unit and roster](visuals/compendium-codex.png) | ![Light Lórien with the same unit and roster](visuals/compendium-lorien.png) |

### Damage meter

Keep the damage colours separate from the gold used for selection. The header rule separates the total from the tabs when the drawer opens.

| Before | After |
| --- | --- |
| ![Stitched meter with example damage totals](visuals/damage-meter-before.png) | ![Slate meter with the same totals](visuals/damage-meter.png) |

These captures use sample data in the game’s UI components. For review, test all Gift tiers, search and Escape in both Compendium looks, and the Dealt, Taken and Healing tabs with the drawer open and closed.
