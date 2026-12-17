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

### In a match

![The shop during the first planning phase at 1280 by 800](visuals/shop-in-game.png)

The round tracker, player list, trait panel and controls above the shop still use stitched leather. Review those together next so their framing and type stay consistent across the board.
