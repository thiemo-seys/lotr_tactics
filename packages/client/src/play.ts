// The play page: a menu, lobbies, and games online or against bots (docs/game-spec.md section 12,
// docs/server-spec.md section 10). It shows what the game's messages tell it, and sends the
// person's actions back. The HUD, shop bar, panels and dragging are drawn by the modules in play/.

import { ownedUnits } from '@lotr-tactics/sim';
import { LOBBY, PROTOCOL_VERSION, type ServerMessage, type TestStart } from '@lotr-tactics/server';
import { PAGE_VERSIONS, SocketConnection, againstBots, linkSeed, linkTestStart, saveTestMode, savedSeat, savedTestMode, socketUrl, takeUpdated, type Connection } from './connection.js';
import { linkTestMode, nextSpeed, skip, skipLabel } from './test-mode.js';
import { LastBoards } from './end.js';
import { fightHash, fightLink } from './fight-link.js';
import { PlayFlow, outcomeText } from './flow.js';
import { AbilityWatch } from './ability-watch.js';
import { SoundSystem } from './audio.js';
import { yourTeam } from './fights.js';
import { LoadingGate, addProgress } from './loading.js';
import { imageLoadOrder } from './load-order.js';
import { clickSounds } from './play/click-sounds.js';
import { DragAndDrop } from './play/drag.js';
import { HudBar } from './play/hud-bar.js';
import { renderLobby, renderMenu, setUpMenu } from './play/menu.js';
import { GiftOffer } from './play/gift-offer.js';
import { councilSeeBoard, renderBanner, renderCouncil, renderOver, setUpCouncil, showCouncil } from './play/panels.js';
import { renderResults } from './play/results.js';
import { RewardFlights } from './play/rewards.js';
import { ShopBar } from './play/shop-bar.js';
import { renderPlayers, renderTraits } from './play/side-panels.js';
import { traitHighlight } from './play/trait-highlight.js';
import { renderViewingBar } from './play/viewing-bar.js';
import { rememberName } from './play/player-name.js';
import { pageReport, type PageInfo, type PageReport } from './report.js';
import { FightScene } from './scene.js';
import { DEFAULT_SOUND, SoundWatch, cue, type Hearing } from './sound.js';
import { arenaMenu, savedArena } from './ui/arena-choice.js';
import { frameCapButton } from './ui/frame-cap.js';
import { freeCameraButton } from './ui/free-camera.js';
import { LoadingScreen } from './ui/loading-screen.js';
import { MeterPanel } from './ui/meter.js';
import { PerfPanel } from './ui/perf-panel.js';
import { perfSwitch } from './ui/perf-switch.js';
import { fightRows, gameRows } from './perf-rows.js';
import { preloadImages } from './ui/preload.js';
import { soundControls } from './ui/sound-panel.js';
import { blockDisabledClicks, fillIcons, isEnabled, setText, show, toggle } from './ui/dom.js';
import { installErrorReports } from './ui/error-panel.js';
import { fighterTip, ownedUnitTip } from './tips.js';
import { huntedUnit } from './traits.js';
import { tipCard } from './ui/tip-card.js';
import { compendium } from './ui/compendium.js';
import { hoverUnits } from './ui/unit-hover.js';
import { displayName } from './units.js';
import { initTooltips, setTipKeepClear, tipShown, updateTip } from './ui/tooltip.js';
import './style.css';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
// Errors the page doesn't catch become reports (game-spec section 12, Errors).
installErrorReports(playReport);
fillIcons(document);
setUpMenu(__APP_VERSION__, PROTOCOL_VERSION);
initTooltips(tipCard);
// Click sounds, before disabled clicks are stopped.
clickSounds();
blockDisabledClicks();

const view = element('view');
const menu = element('menu');
const lobbyPanel = element('lobby');
const viewingBar = element('viewing');
const result = element('result');
const banner = element('banner');
const backdrop = element('backdrop');
const traitsPanel = element('traits');
const playersPanel = element('players');
const nameInput = element<HTMLInputElement>('name');
const codeInput = element<HTMLInputElement>('code');
nameInput.maxLength = LOBBY.nameLength;
codeInput.maxLength = LOBBY.codeLength;
const meter = new MeterPanel(element('meter'), null, false);
const sound = new SoundSystem(DEFAULT_SOUND);
soundControls(element('sound'), element('sound-panel'), sound);
const soundWatch = new SoundWatch();
const abilityWatch = new AbilityWatch();

// The board and bench framing in every step, so the board doesn't move between planning and fights.
const scene = new FightScene(view, 'bench', savedArena());
// The arena round the board, the person's choice at the end of the menu.
arenaMenu(element('hud-menu-list'), scene);
// A Captain's card keeps clear of its file, lit while the card shows (viewer-spec.md section 5, The Captain's file).
setTipKeepClear((_, out) => scene.fileBoxInto(out));
// A star-up's bell, as its 2★ model swaps in or its 3★ shell cracks off (viewer-spec section 4, Star-up).
scene.onStarUpBell = (star) => cue(star === 3 ? 'star3' : 'star2');
// Hovering a trait's line highlights its units with sigils (game-spec section 12, The trait highlight).
traitHighlight(traitsPanel, element('shop'), scene.highlight);
// The Compendium, in the look chosen in the menu (game-spec section 12, The Compendium).
const book = compendium(element('compendium'), element<HTMLButtonElement>('compendium-open'), element('hud-menu-list'));
const frameCap = frameCapButton(element('frame-cap'));
// The camera stays where it starts unless the person frees it (viewer-spec.md section 3, Camera).
freeCameraButton(element('free-camera'), scene.cameraHold);
// The performance stats, while the person has them on (viewer-spec.md section 6, Performance stats).
const perf = new PerfPanel(document.querySelector('main')!, scene, frameCap, {
  page: 'play',
  game: () => [...gameRows(flow.show.kind, flow.lobby?.code ?? null, flow.you, botsGame), ...(flow.show.kind === 'fight' ? fightRows(flow.show.playback, true) : [])],
  extra: () => ({ round: flow.state === null ? null : `${flow.state.stage}-${flow.state.round}`, fight: flow.fightInput() === null ? null : fightHash(flow.fightInput()!, __APP_VERSION__) }),
  net: () => connection,
});
perfSwitch(element('perf-stats'), perf);
// Everything a game draws loads from the moment the page opens, behind the menu: the scene's models
// and arena, the shop's portraits and the item chips' art. A game waits behind the loading screen
// only for what its opening shows (load-order.ts; game-spec section 12, Loading).
const images = preloadImages(imageLoadOrder());
const loadProgress = () => addProgress(scene.loadProgress(), images());
const loadingGate = new LoadingGate();
// Everything else on the page is inert under the screen, so neither the pointer nor the keyboard reaches it.
const loadingScreen = new LoadingScreen(element('loading'), [element('hud'), document.querySelector('main')!, element('player-bar'), element('shop-bar')]);
let loading = false;
let connection: Connection | null = null;
/** The game is one against bots, started from the menu, whose lobby has no link to share. */
let botsGame = false;
/** A game against bots waits to start on the server until loading is done: false, or its seed, null for a random one. */
/** Test mode (test-mode.ts): speed and Skip in the top bar, in a dev build only; its speed holds from fight to fight. */
const test = { on: false, speed: 1 };
let pendingBots: false | { readonly seed: number | null; readonly testStart: TestStart | null } = false;
const flow = new PlayFlow({
  send: (message) => connection?.send(message),
  fight: (playback, team) => scene.show(playback, team),
  menu: backToMenu,
  // The lobby's link, to share or reload, while others can join it. A game against bots, which
  // starts at once, has none: it now has a seat to rejoin, so a `#bots` link comes off, and a
  // reload rejoins the game rather than starting another.
  joinable: (code) => history.replaceState(null, '', botsGame ? location.pathname : `#lobby=${code}`),
  // Enough to replay the fight again: its input, the server's result and where the replay differs.
  mismatch: (mismatch) => console.error(`Round ${mismatch.stage}-${mismatch.round}: this page's replay of the fight doesn't match the server's result.`, { ...PAGE_VERSIONS, ...mismatch }),
});
const hud = new HudBar(flow);
const shop = new ShopBar(flow, (item, event) => drag.startItem(item, event), () => {
  cue('denied');
  scene.showBenchFull();
});
const drag = new DragAndDrop(flow, scene, view, shop, element('drag-hint'));
const rewards = new RewardFlights(scene);
// Each player's last board, for the end of the game: a player's units leave with them.
const boards = new LastBoards();
// Hovering a unit shows its stats and ability: in a fight as it is now, and in planning with its items.
hoverUnits(view, scene, (pick) => {
  const step = flow.show;
  if (pick.kind === 'fight') {
    const unit = step.kind === 'fight' ? step.playback.combat.state.units[pick.id] : undefined;
    return unit?.alive === true && step.kind === 'fight'
      ? fighterTip(unit, displayName(unit.unitId), step.playback.combat.events, step.playback.starts.get(unit.id), step.fight.input)
      : null;
  }
  if (!flow.inGame) return null;
  const owner = flow.viewed() ?? flow.me();
  const owned = ownedUnits(owner).find((u) => u.unit.id === pick.id);
  if (owned === undefined) return null;
  const ring = flow.ringOf(owner.seat);
  const held = flow.state!.ring;
  // On the board, its card counts its owner's Gifts that reach its row; the Nine grow with the One Ring's Corruption while it is held.
  return ownedUnitTip(owned.unit, ring?.bearer === owned.unit.id ? ring.corruption : null, owner, owned.place, held.state === 'held' ? held.corruption : 0);
});

const gifts = new GiftOffer(flow, () => loading);
setUpCouncil();

// Menu and lobby

rememberName(nameInput);
element('play-bots').addEventListener('click', () => playBots());
element('create').addEventListener('click', () => goOnline().send({ type: 'create', name: nameInput.value }));
element('join').addEventListener('click', () => {
  const code = codeInput.value.trim();
  if (code === '') {
    flow.menuMessage = 'Enter the code of the lobby to join.';
    codeInput.focus();
    return;
  }
  goOnline().send({ type: 'join', code, name: nameInput.value });
});
codeInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') element('join').click();
});
element('start').addEventListener('click', () => connection?.send({ type: 'start' }));
element('leave-lobby').addEventListener('click', leave);
element('leave-game').addEventListener('click', () => {
  if (flow.show.kind === 'over' || confirm('Leave this game? A bot will play your seat for the rest of it.')) leave();
});
// A link to the fight viewer with the person's fight, for a bug report (viewer-spec section 6, Fight links).
const copyFight = element('copy-fight');
let copiedFight: ReturnType<typeof setTimeout> | undefined;
copyFight.addEventListener('click', () => {
  const input = flow.fightInput();
  if (input === null) return;
  const link = fightLink(new URL('./index.html', location.href).href, input, __APP_VERSION__);
  // The clipboard needs a secure page, such as localhost; otherwise show the link to copy by hand.
  const byHand = () => void prompt('Copy the fight link:', link);
  if (navigator.clipboard === undefined) return byHand();
  void navigator.clipboard.writeText(link).then(() => {
    setText(copyFight.querySelector('.label')!, 'Fight link copied');
    clearTimeout(copiedFight);
    copiedFight = setTimeout(() => setText(copyFight.querySelector('.label')!, 'Copy fight link'), 2000);
  }, byHand);
});
// The About panel, in place of the menu: that the game is an unofficial fan project, and its source,
// licence and credits (game-spec section 12, About).
const about = element('about');
const aboutButton = element('about-open');
let aboutOpen = false;
function openAbout(open: boolean): void {
  aboutOpen = open;
  show(about, open);
  show(menu, !open);
  (open ? element('about-close') : aboutButton).focus();
}
aboutButton.addEventListener('click', () => openAbout(true));
element('about-close').addEventListener('click', () => openAbout(false));
element('copy-link').addEventListener('click', () => {
  if (flow.lobby === null) return;
  const link = `${location.origin}${location.pathname}#lobby=${flow.lobby.code}`;
  // The clipboard needs a secure page, such as localhost; otherwise show the link to copy by hand.
  if (navigator.clipboard === undefined) flow.lobbyMessage = link;
  else void navigator.clipboard.writeText(link).then(() => (flow.lobbyMessage = 'Link copied.'), () => (flow.lobbyMessage = link));
});

// The game

element('reroll').addEventListener('click', () => flow.act({ type: 'reroll' }));
element('mount-doom').addEventListener('click', () => flow.act({ type: 'destroyRing' }));
element('buy-xp').addEventListener('click', () => flow.act({ type: 'buyXp' }));
element('lock').addEventListener('click', () => flow.act({ type: 'lock', locked: !flow.me().shopLocked }));
element('timer').addEventListener('click', () => flow.ready());
const speedButton = element<HTMLButtonElement>('speed');
const skipButton = element<HTMLButtonElement>('skip');
speedButton.addEventListener('click', () => {
  test.speed = nextSpeed(test.speed);
  setText(speedButton.querySelector('.label')!, `${test.speed}×`);
});
skipButton.addEventListener('click', () => skip(flow, performance.now()));
window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || loading) return;
  if (event.key === 'Escape' && aboutOpen) {
    openAbout(false);
    return;
  }
  // Escape goes back to the person's own board from another player's.
  if (event.key === 'Escape' && flow.viewed() !== null) {
    flow.viewBoard(null);
    return;
  }
  // B puts the Council or the Gift offer away to see the board, and brings it back.
  if ((event.key === 'b' || event.key === 'B') && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (councilSeeBoard.toggle() || gifts.seeBoard.toggle()) event.preventDefault();
    return;
  }
  if (!flow.canShop) return;
  const press = (id: string, action: () => void) => {
    // The key does what its button does, and only when the button can.
    if (isEnabled(element(id))) action();
    else cue('denied');
  };
  if (event.key === 'd' || event.key === 'D') press('reroll', () => flow.act({ type: 'reroll' }));
  else if (event.key === 'f' || event.key === 'F') press('buy-xp', () => flow.act({ type: 'buyXp' }));
  else if (event.key === ' ') {
    event.preventDefault();
    flow.ready();
  }
});

startPage();

let last = performance.now();
requestAnimationFrame(function frame(now) {
  // With the cap on, the frames in between are skipped, and the next one run counts their time.
  if (!frameCap.due(now)) {
    requestAnimationFrame(frame);
    return;
  }
  perf.begin(now);
  const elapsed = (now - last) / 1000;
  const seconds = Math.min(elapsed, 0.1);
  last = now;
  // A game, or one against bots about to start, waits behind the loading screen until loading is done.
  // The gate counts real time, so it gives up on time even when frames are slow.
  loading = (pendingBots !== false || flow.inGame) && !loadingGate.passes(loadProgress(), elapsed);
  if (!loading && pendingBots !== false) startBots(pendingBots.seed, pendingBots.testStart);
  loadingScreen.render(loading ? loadProgress() : null);
  if (test.on && flow.show.kind === 'fight') flow.show.playback.speed = test.speed;
  flow.update(seconds, now);
  for (const name of soundWatch.hear(hearing(now))) cue(name);
  sound.hearAbilities(abilityWatch.hear(flow.show.kind === 'fight' ? flow.show.playback : null, flow.fightEvents));
  sound.want(flow.show.kind);
  perf.lap('Game');
  render(now);
  // A Captain whose card shows under the pointer lights its file.
  scene.markFileOf(tipShown());
  perf.lap('Page');
  perf.draw('Scene');
  updateTip();
  perf.lap('Tooltip');
  perf.end(now);
  requestAnimationFrame(frame);
});

// Connections

/** A game against bots from the URL, a seat to rejoin, or the menu. */
function startPage(): void {
  const hash = new URLSearchParams(location.hash.slice(1));
  const seat = savedSeat();
  const updated = takeUpdated();
  test.on = linkTestMode(hash, seat !== null && savedTestMode(), import.meta.env.DEV);
  saveTestMode(test.on);
  // The link stays until the game has a seat, so a reload behind the loading screen starts it again.
  if (hash.has('bots')) playBots(linkSeed(hash.get('seed')), linkTestStart(hash));
  else if (seat !== null) goOnline().send({ type: 'rejoin', ...seat });
  else {
    codeInput.value = hash.get('lobby') ?? '';
    // The page reloaded to get the server's build, dropping what the person had asked for.
    if (updated) flow.menuMessage = 'The game was updated, so the page reloaded.';
  }
}

/**
 * A game against bots: a lobby on the server with the person alone in it, started at once. It
 * starts once loading is done, so that its first steps' timers don't run behind the loading screen.
 */
function playBots(seed: number | null = null, testStart: TestStart | null = null): void {
  connection?.close();
  connection = null;
  flow.reset();
  pendingBots = { seed, testStart };
}

function startBots(seed: number | null, testStart: TestStart | null): void {
  const socket = goOnline();
  botsGame = true;
  for (const message of againstBots(nameInput.value, seed, testStart)) socket.send(message);
}

function goOnline(): Connection {
  connection?.close();
  pendingBots = false;
  botsGame = false;
  flow.reset('Connecting…');
  const socket = new SocketConnection(socketUrl(), { message: receive, closed: backToMenu });
  connection = socket;
  return socket;
}

function leave(): void {
  connection?.send({ type: 'leave' });
  backToMenu('');
}

function backToMenu(message: string): void {
  connection?.close();
  connection = null;
  pendingBots = false;
  test.on = false;
  saveTestMode(false);
  flow.reset(message);
  // The next game's Council and Gift offer open shown, though their rounds repeat, even when it
  // starts before a frame out of a game has been drawn.
  councilSeeBoard.reset();
  gifts.seeBoard.reset();
  history.replaceState(null, '', location.pathname);
}

function receive(message: ServerMessage): void {
  flow.receive(message, performance.now());
  boards.see(flow.lobby?.code ?? null, flow.state?.players ?? null);
}

/**
 * A report on an error: the lobby, the seat, the last state from the server, and the person's fight
 * as a fight link's hash while it is on screen. The server adds its own report on the game, with the
 * record that plays it again, in its log (server-spec section 13.3).
 */
function playReport(error: unknown, page: PageInfo): PageReport {
  const lobby = flow.lobby?.code ?? null;
  const fight = flow.fightInput();
  return pageReport({
    source: lobby === null ? 'play' : 'game',
    version: __APP_VERSION__,
    page,
    error,
    lobby,
    seat: lobby === null ? null : flow.you,
    state: flow.state,
    known: { show: flow.show.kind, bots: botsGame, fight: fight === null ? null : fightHash(fight, __APP_VERSION__), state: flow.state },
  });
}

// Sound

/** What the page shows now, for the sounds that follow the game. */
function hearing(now: number): Hearing {
  const step = flow.show;
  const fight =
    step.kind === 'fight'
      ? { id: step.playback, outcome: outcomeText(step.fight.result.outcome, yourTeam(step.fight, flow.you)), over: step.playback.combat.isOver() }
      : null;
  return { step: step.kind, fight, me: flow.inGame ? flow.me() : null, secondsLeft: flow.inGame ? flow.secondsLeft(now) : null };
}

// Drawing

function render(now: number): void {
  const { inGame, show: step } = flow;
  book.sync(inGame && !loading);
  // A Gift just picked flies its reward from its card, before the offer is put away.
  rewards.watch(inGame ? flow.me() : null);
  const planning = step.kind === 'planning';
  // Another player's board, when the person is looking at one instead of their own.
  const viewed = inGame ? flow.viewed() : null;
  // Leaving the menu shuts the About panel, so the menu is there on coming back.
  if (step.kind !== 'menu') aboutOpen = false;
  show(menu, step.kind === 'menu' && !aboutOpen);
  show(about, step.kind === 'menu' && aboutOpen);
  // A game against bots is started as soon as its lobby is made, so its lobby isn't shown.
  show(lobbyPanel, step.kind === 'lobby' && !botsGame);
  show(backdrop, step.kind === 'menu' || step.kind === 'lobby');
  // The shop works in planning and while the fights play. In a game the bar keeps its place at
  // other times, empty, so the board's view keeps its size.
  const shopping = flow.canShop;
  show(shop.bar, inGame);
  toggle(shop.bar, 'resting', !shopping);
  showCouncil(flow, step.kind === 'council');
  gifts.render(inGame && planning && viewed === null ? flow.state!.me.giftOffer : null);
  show(viewingBar, viewed !== null);
  show(result, step.kind === 'results' || step.kind === 'waiting' || step.kind === 'over');
  show(speedButton, test.on && step.kind === 'fight');
  const skipping = test.on ? skipLabel(step) : null;
  show(skipButton, skipping !== null);
  if (skipping !== null) setText(skipButton.querySelector('.label')!, skipping);
  show(element('leave-game'), inGame);
  show(copyFight, flow.fightInput() !== null);
  // Out of a game only, so the top bar keeps one row and its height in a fight.
  show(element('to-viewer'), !inGame);
  show(playersPanel, inGame);
  show(traitsPanel, inGame && (planning || step.kind === 'council' || step.kind === 'fight'));
  toggle(document.body, 'in-game', inGame);
  // The damage meter: the person's own fight, while it plays and in its results.
  meter.render(inGame ? flow.meterFight() : null);
  if (!shopping || viewed !== null) drag.cancel();
  else drag.frame();
  let bannerShown = false;

  if (step.kind === 'menu') renderMenu(flow);
  else if (step.kind === 'lobby') renderLobby(flow);
  hud.render(now);
  if (!inGame) {
    // Behind the menu and the lobby, the board alone, as when the page opens: a game left behind
    // goes, so nothing there moves or is drawn again until something changes. Nor does what was put away.
    scene.showBoard();
    councilSeeBoard.reset();
    gifts.seeBoard.reset();
    show(banner, false);
    return;
  }

  const p = flow.me();
  scene.hearOwn(p);
  // The board on screen: the person's own in blue, or the one they are looking at in red.
  const showBoard = () => {
    if (viewed === null) scene.showPlanning(drag.own(p), false, flow.planningRing());
    else scene.showPlanning(viewed, false, flow.ringOf(viewed.seat), 'B');
  };
  if (viewed !== null) renderViewingBar(viewingBar, flow);
  // During a fight the person's own bench stays on screen, even while they look at another board.
  if (shopping) shop.render(p, viewed === null || scene.showsFight);
  // The person's bench stays on screen while the fights play, and can be used. Once the board takes
  // over from the fight, it alone shows the merges made as the fight phase ended, in place order.
  const boardShown = planning || step.kind === 'council';
  if (scene.showsFight && !boardShown) scene.showBench(drag.own(p), false, flow.planningRing());
  if (planning) {
    showBoard();
  } else if (step.kind === 'council') {
    showBoard();
    renderCouncil(flow, now);
  } else if (step.kind === 'fight' && step.playback.combat.isOver()) {
    bannerShown = true;
    renderBanner(banner, step.playback.combat.result().outcome, yourTeam(step.fight, flow.you));
  } else if (step.kind === 'results' || step.kind === 'waiting') {
    renderResults(result, flow, step.round, step.kind === 'waiting');
  } else if (step.kind === 'over') {
    renderOver(result, flow, flow.alone, boards, { newGame: () => { leave(); playBots(); }, menu: leave });
  }
  show(banner, bannerShown);
  // The board on screen, or the person's side while their fight plays.
  if (!traitsPanel.hidden) {
    // The board's player's forge heat, as before the fight until the step pays, and pits' stacks.
    const heat = !flow.inGame ? null : viewed !== null ? viewed.forgeHeat : flow.forgeHeat();
    const pits = !flow.inGame ? null : (viewed ?? flow.me()).pitsStacks;
    // On another player's board, whom of the person's their Nazgûl would hunt, worked out when asked.
    const hunt = viewed === null || !flow.canViewBoards ? null : () => huntedUnit(flow.me().board, flow.me().gifts, flow.planningRing(), flow.shownView().stage, flow.me().pitsStacks);
    renderTraits(traitsPanel, viewed ?? flow.trackedTeam(), { owner: viewed === null ? null : flow.seatName(viewed.seat), heat, pits, ring: viewed === null ? flow.planningRing() : null, hunt });
  }
  renderPlayers(playersPanel, flow, drag.planned);
}
