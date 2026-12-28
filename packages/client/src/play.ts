import { ownedUnits } from '@lotr-tactics/sim';
import { LOBBY, PROTOCOL_VERSION, type ServerMessage } from '@lotr-tactics/server';
import { PAGE_VERSIONS, SocketConnection, againstBots, saveTestMode, savedSeat, savedTestMode, socketUrl, takeUpdated, type Connection } from './connection.js';
import { linkedGame, type BotsGame } from './first-game.js';
import { firstGameMenu, rememberTestStart, wasTestStart } from './play/first-game-menu.js';
import { LessonCard } from './play/lesson-card.js';
import { linkTestMode, nextSpeed, skip, skipLabel } from './test-mode.js';
import { LastBoards, LastFight } from './end.js';
import { catchingUp, fightSeconds } from './fight-clock.js';
import { fightHash, fightLink } from './fight-link.js';
import { PlayFlow, outcomeText } from './flow.js';
import { AbilityWatch } from './ability-watch.js';
import { ATTACK_SOUNDS } from './attack-sounds.js';
import { AttackWatch } from './attack-watch.js';
import { SoundSystem } from './audio.js';
import { yourFight, yourTeam } from './fights.js';
import { LobbyWatch } from './lobby-watch.js';
import { LoadingGate, addProgress } from './loading.js';
import { imageLoadOrder } from './load-order.js';
import { AccountPanel } from './play/account.js';
import { clickSounds } from './play/click-sounds.js';
import { DragAndDrop } from './play/drag.js';
import { HudBar } from './play/hud-bar.js';
import { renderLobby, renderMenu, setUpMenu } from './play/menu.js';
import { GameRatings } from './play/game-rating.js';
import { LeaderboardRail } from './play/leaderboard-rail.js';
import { LeaderboardScreen } from './play/leaderboard.js';
import { MatchHistory } from './play/match-history.js';
import { MenuPanels } from './play/menu-panels.js';
import { MenuScreens } from './play/menu-screens.js';
import { NewsPanel } from './play/news-panel.js';
import { PicturePicker } from './play/picture-picker.js';
import { GiftOffer } from './play/gift-offer.js';
import { OpenLobbyList, openSwitch } from './play/open-lobbies.js';
import { councilSeeBoard, renderBanner, renderCouncil, renderOver, setUpCouncil, showCouncil } from './play/panels.js';
import { renderResults } from './play/results.js';
import { RewardFlights } from './play/rewards.js';
import { ShopBar } from './play/shop-bar.js';
import { renderPlayers, renderTraits } from './play/side-panels.js';
import { traitHighlight } from './play/trait-highlight.js';
import { renderVersus } from './play/versus.js';
import { renderViewingBar } from './play/viewing-bar.js';
import { pageCounts } from './play/page-counts.js';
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
import { settingsTabs } from './ui/settings-tabs.js';
import { soundControls } from './ui/sound-panel.js';
import { blockDisabledClicks, fillIcons, isEnabled, setText, show, toggle } from './ui/dom.js';
import { installErrorReports } from './ui/error-panel.js';
import { fighterTip, ownedUnitTip } from './tips.js';
import { huntedUnit } from './traits.js';
import { tipCard } from './ui/tip-card.js';
import { compendium } from './ui/compendium.js';
import { hoverUnits } from './ui/unit-hover.js';
import { displayName } from './units.js';
import { initTooltips, setTipBeside, setTipKeepClear, tipShown, updateTip } from './ui/tooltip.js';
import './style.css';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
installErrorReports(playReport);
fillIcons(document);
setUpMenu(__APP_VERSION__, PROTOCOL_VERSION);
initTooltips(tipCard);
clickSounds();
blockDisabledClicks();

const view = element('view');
const lobbyPanel = element('lobby');
const viewingBar = element('viewing');
const result = element('result');
const banner = element('banner');
const versus = element('versus');
const backdrop = element('backdrop');
const traitsPanel = element('traits');
const playersPanel = element('players');
const nameInput = element<HTMLInputElement>('name');
const codeInput = element<HTMLInputElement>('code');
const friendsName = element<HTMLInputElement>('friends-name');
for (const input of [nameInput, friendsName]) input.maxLength = LOBBY.nameLength;
codeInput.maxLength = LOBBY.codeLength;
const meter = new MeterPanel(element('meter'), null, false);
const sound = new SoundSystem(DEFAULT_SOUND);
settingsTabs(element('settings-panel'));
soundControls(element('sound'), element('sound-quick'), element('sound-settings'), sound);
const soundWatch = new SoundWatch();
const abilityWatch = new AbilityWatch();
const attackWatch = new AttackWatch(ATTACK_SOUNDS);

const scene = new FightScene(view, 'bench', savedArena());
arenaMenu(element('arena-settings'), scene);
setTipKeepClear((_, out) => scene.fileBoxInto(out));
scene.onStarUpBell = (star) => cue(star === 3 ? 'star3' : 'star2');
traitHighlight(traitsPanel, element('shop'), scene.highlight);
const book = compendium(element('compendium'), element<HTMLButtonElement>('compendium-open'), element('book-settings'));
const frameCap = frameCapButton(element('frame-cap'));
freeCameraButton(element('free-camera'), scene.cameraHold);
const perf = new PerfPanel(document.querySelector('main')!, scene, frameCap, {
  page: 'play',
  game: () => [...gameRows(flow.show.kind, flow.lobby?.code ?? null, flow.you, botsGame), ...(flow.onScreen() === null ? [] : fightRows(flow.onScreen()!.playback, true))],
  extra: () => ({ round: flow.state === null ? null : `${flow.state.stage}-${flow.state.round}`, fight: flow.fightInput() === null ? null : fightHash(flow.fightInput()!, __APP_VERSION__) }),
  net: () => connection,
});
perfSwitch(element('perf-stats'), perf);
const counts = pageCounts(frameCap);
const images = preloadImages(imageLoadOrder());
const loadProgress = () => addProgress(scene.loadProgress(), images());
const loadingGate = new LoadingGate();
const loadingScreen = new LoadingScreen(element('loading'), [element('hud'), document.querySelector('main')!, element('player-bar'), element('shop-bar')]);
let loading = false;
let connection: Connection | null = null;
let botsGame = false;
const test = { on: false, speed: 1 };
let pendingBots: false | BotsGame = false;
const flow = new PlayFlow({
  send: (message) => {
    lessons.heard(performance.now());
    connection?.send(message);
  },
  fight: (playback, team) => scene.show(playback, team),
  noFight: () => scene.showPlanning(flow.me(), true, flow.planningRing()),
  menu: backToMenu,
  joinable: (code) => history.replaceState(null, '', botsGame ? location.pathname : `#lobby=${code}`),
  mismatch: (mismatch) => {
    counts.add('fight-mismatch');
    console.error(`Round ${mismatch.stage}-${mismatch.round}: this page's replay of the fight doesn't match the server's result.`, { ...PAGE_VERSIONS, ...mismatch });
  },
});
const hud = new HudBar(flow);
const shop = new ShopBar(flow, (item, event) => drag.startItem(item, event), () => {
  cue('denied');
  scene.showBenchFull();
});
const drag = new DragAndDrop(flow, scene, view, shop, element('drag-hint'));
const rewards = new RewardFlights(scene);
const boards = new LastBoards();
const lastFight = new LastFight();
hoverUnits(view, scene, (pick) => {
  if (pick.kind === 'fight') {
    const shown = flow.onScreen();
    const unit = shown?.playback.combat.state.units[pick.id];
    return shown !== null && unit?.alive === true
      ? fighterTip(unit, displayName(unit.unitId), shown.playback.combat.events, shown.playback.starts.get(unit.id), shown.fight.input)
      : null;
  }
  if (!flow.inGame) return null;
  const owner = flow.viewed() ?? flow.me();
  const owned = ownedUnits(owner).find((u) => u.unit.id === pick.id);
  if (owned === undefined) return null;
  const ring = flow.ringOf(owner.seat);
  const held = flow.state!.ring;
  return ownedUnitTip(owned.unit, ring?.bearer === owned.unit.id ? ring.corruption : null, { ...owner, yours: owner.seat === flow.you }, owned.place, held.state === 'held' ? held.corruption : 0);
});

const gifts = new GiftOffer(flow, () => loading);
const lessons = new LessonCard(scene, book);
setTipBeside((out) => lessons.boxInto(out));
setUpCouncil();

rememberName([nameInput, friendsName]);
const rail = new LeaderboardRail();
const account: AccountPanel = new AccountPanel(nameInput, () => rail.account(account.signIn));
new PicturePicker(account);
const news = new NewsPanel(__APP_VERSION__);
const menuPanels = new MenuPanels([
  { opener: 'friends-open', panel: 'friends', closed: () => (flow.menuMessage = '') },
  { opener: 'news-open', panel: 'news', opened: () => news.opened() },
  { opener: 'profile-open', panel: 'profile' },
]);
element('menu-settings').addEventListener('click', () => {
  element('settings').click();
  element('settings-panel').querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
});
const firstGame = firstGameMenu((first) => playBots({ seed: null, testStart: null, firstGame: first }));
element('create').addEventListener('click', () => {
  rememberTestStart(false);
  goOnline().send({ type: 'create', name: account.playerName });
});
element('join').addEventListener('click', () => {
  const code = codeInput.value.trim();
  if (code === '') {
    flow.menuMessage = 'Enter the code of the lobby to join.';
    codeInput.focus();
    return;
  }
  joinLobby(code);
});
const lobbyWatch = new LobbyWatch(socketUrl());
const openLobbies = new OpenLobbyList((code) => {
  if (connection === null) joinLobby(code);
});
const renderOpenSwitch = openSwitch((open) => connection?.send({ type: 'setOpen', open }));
codeInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') element('join').click();
});
element('start').addEventListener('click', () => connection?.send({ type: 'start' }));
element('leave-lobby').addEventListener('click', leave);
element('leave-game').addEventListener('click', () => {
  if (flow.out || confirm('Leave this game? A bot will play your seat for the rest of it.')) leave();
});
const copyFight = element('copy-fight');
let copiedFight: ReturnType<typeof setTimeout> | undefined;
copyFight.addEventListener('click', () => {
  const input = flow.fightInput();
  if (input === null) return;
  const link = fightLink(new URL('./index.html', location.href).href, input, __APP_VERSION__);
  const byHand = () => void prompt('Copy the fight link:', link);
  if (navigator.clipboard === undefined) return byHand();
  void navigator.clipboard.writeText(link).then(() => {
    setText(copyFight.querySelector('.label')!, 'Fight link copied');
    clearTimeout(copiedFight);
    copiedFight = setTimeout(() => setText(copyFight.querySelector('.label')!, 'Copy fight link'), 2000);
  }, byHand);
});
const matchHistory = new MatchHistory();
const leaderboard = new LeaderboardScreen();
const gameRatings = new GameRatings();
const menuScreens = new MenuScreens([
  { screen: 'about', opener: 'about-open', closer: 'about-close' },
  { screen: 'leaderboard', opener: 'leaderboard-open', closer: 'leaderboard-close', opened: () => leaderboard.opened() },
  { screen: 'history', opener: 'history-open', closer: 'history-close', home: 'profile-open', opened: () => matchHistory.opened() },
]);
element('copy-link').addEventListener('click', () => {
  if (flow.lobby === null) return;
  const link = `${location.origin}${location.pathname}#lobby=${flow.lobby.code}`;
  if (navigator.clipboard === undefined) flow.lobbyMessage = link;
  else void navigator.clipboard.writeText(link).then(() => (flow.lobbyMessage = 'Link copied.'), () => (flow.lobbyMessage = link));
});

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
  if (event.key === 'Escape' && (matchHistory.closeGame() || menuScreens.back())) return;
  if (event.key === 'Escape' && flow.viewed() !== null) {
    flow.viewBoard(null);
    return;
  }
  if ((event.key === 'b' || event.key === 'B') && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (councilSeeBoard.toggle() || gifts.seeBoard.toggle()) event.preventDefault();
    return;
  }
  if (!flow.canShop) return;
  const press = (id: string, action: () => void) => {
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
  if (!frameCap.due(now)) {
    requestAnimationFrame(frame);
    return;
  }
  perf.begin(now);
  const elapsed = (now - last) / 1000;
  const seconds = fightSeconds(last, now, flow.roundAt);
  last = now;
  loading = (pendingBots !== false || flow.inGame) && !loadingGate.passes(loadProgress(), elapsed);
  if (!loading && pendingBots !== false) startBots(pendingBots);
  loadingScreen.render(loading ? loadProgress() : null);
  counts.frame(now, loading, flow);
  if (test.on && flow.show.kind === 'fight') flow.show.playback.speed = test.speed;
  flow.update(seconds, now);
  for (const name of soundWatch.hear(hearing(now))) cue(name);
  const shown = catchingUp(seconds) ? null : flow.onScreen();
  sound.hearAbilities(abilityWatch.hear(shown?.playback ?? null, flow.fightEvents));
  sound.hearAttacks(attackWatch.hear(shown?.playback ?? null, flow.fightEvents, shown?.team ?? 'A'));
  sound.want(flow.show.kind);
  perf.lap('Game');
  render(now);
  scene.markFileOf(tipShown());
  perf.lap('Page');
  perf.draw('Scene');
  updateTip();
  perf.lap('Tooltip');
  perf.end(now);
  requestAnimationFrame(frame);
});

function startPage(): void {
  const hash = new URLSearchParams(location.hash.slice(1));
  const seat = savedSeat();
  const updated = takeUpdated();
  test.on = linkTestMode(hash, seat !== null && savedTestMode(), import.meta.env.DEV);
  saveTestMode(test.on);
  const linked = linkedGame(hash);
  if (linked !== null) playBots(linked);
  else if (seat !== null) goOnline().send({ type: 'rejoin', ...seat });
  else {
    codeInput.value = hash.get('lobby') ?? '';
    if (codeInput.value !== '') menuPanels.open('friends');
    if (updated) flow.menuMessage = 'The game was updated, so the page reloaded.';
  }
}

function playBots(game: BotsGame = { seed: null, testStart: null, firstGame: false }): void {
  connection?.close();
  connection = null;
  flow.reset();
  pendingBots = game;
}

function startBots({ seed, testStart, firstGame }: BotsGame): void {
  const socket = goOnline();
  botsGame = true;
  rememberTestStart(testStart !== null);
  for (const message of againstBots(account.playerName, seed, testStart, firstGame)) socket.send(message);
}

function joinLobby(code: string): void {
  rememberTestStart(false);
  goOnline().send({ type: 'join', code, name: account.playerName });
}

function goOnline(): Connection {
  connection?.close();
  pendingBots = false;
  botsGame = false;
  flow.reset('Connecting…');
  account.hush();
  const socket = new SocketConnection(socketUrl(), { message: receive, closed: backToMenu });
  connection = socket;
  return socket;
}

function leave(): void {
  account.hush();
  connection?.send({ type: 'leave' });
  backToMenu('');
}

function backToMenu(message: string): void {
  connection?.close();
  connection = null;
  pendingBots = false;
  test.on = false;
  saveTestMode(false);
  flow.reset(account.returning ? '' : message);
  lessons.see(null, '', performance.now());
  councilSeeBoard.reset();
  gifts.seeBoard.reset();
  history.replaceState(null, '', location.pathname);
}

function receive(message: ServerMessage): void {
  flow.receive(message, performance.now());
  firstGame.see(flow.state, wasTestStart());
  const seat = savedSeat();
  lessons.see(flow.state, seat === null ? `${flow.lobby?.code ?? ''}:${flow.you}` : `${seat.code}:${seat.token}`, performance.now());
  boards.see(flow.lobby?.code ?? null, flow.state?.players ?? null);
  lastFight.see(flow.lobby?.code ?? null, message.type === 'round' ? message.round : null, flow.you);
}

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

function hearing(now: number): Hearing {
  const step = flow.show;
  const fight =
    step.kind === 'fight'
      ? { id: step.playback, outcome: outcomeText(step.fight.result.outcome, yourTeam(step.fight, flow.you)), over: step.playback.combat.isOver() }
      : null;
  return { step: step.kind, fight, me: flow.inGame ? flow.me() : null, secondsLeft: flow.inGame ? flow.secondsLeft(now) : null };
}

function render(now: number): void {
  const { inGame, show: step } = flow;
  book.sync(inGame && !loading);
  rewards.watch(inGame ? flow.me() : null);
  const planning = step.kind === 'planning';
  const viewed = inGame ? flow.viewed() : null;
  const owner = viewed === null ? null : flow.seatName(viewed.seat);
  const fight = inGame ? flow.onScreen() : null;
  const recap = (step.kind === 'results' || step.kind === 'waiting') && viewed === null && yourFight(step.round, flow.you) !== null ? step : null;
  menuScreens.render(step.kind === 'menu');
  if (element('menu').hidden) menuPanels.closeAll();
  rail.see(step.kind === 'menu');
  show(lobbyPanel, step.kind === 'lobby' && !botsGame);
  show(backdrop, step.kind === 'menu' || step.kind === 'lobby');
  const shopping = flow.canShop;
  show(shop.bar, inGame);
  toggle(shop.bar, 'resting', !shopping);
  showCouncil(flow, step.kind === 'council');
  gifts.render(inGame && planning && viewed === null ? flow.state!.me.giftOffer : null);
  show(viewingBar, viewed !== null);
  show(result, recap !== null || step.kind === 'over');
  show(speedButton, test.on && step.kind === 'fight');
  const skipping = test.on ? skipLabel(step) : null;
  show(skipButton, skipping !== null);
  if (skipping !== null) setText(skipButton.querySelector('.label')!, skipping);
  show(element('leave-game'), inGame);
  show(copyFight, flow.fightInput() !== null);
  show(element('to-viewer'), !inGame);
  show(playersPanel, inGame);
  show(traitsPanel, inGame && (planning || step.kind === 'council' || fight !== null));
  toggle(document.body, 'in-game', inGame);
  meter.render(inGame ? flow.meterFight() : null, owner);
  if (!shopping || viewed !== null) drag.cancel();
  else drag.frame();
  lessons.render(loading || drag.dragging || viewed !== null || (step.kind !== 'planning' && step.kind !== 'council'));
  const bannerShown = fight !== null && fight.playback.combat.isOver();

  if (step.kind !== 'menu') lobbyWatch.stop();
  else if (connection === null && pendingBots === false) lobbyWatch.start();
  if (step.kind === 'menu') {
    renderMenu(flow, menuPanels.shows('friends'));
    openLobbies.render(lobbyWatch.lobbies);
  } else if (step.kind === 'lobby') {
    renderLobby(flow);
    if (flow.lobby !== null) renderOpenSwitch(flow.lobby, flow.you);
  }
  hud.render(now, lessons.nudging);
  renderVersus(versus, flow);
  if (!inGame) {
    scene.showBoard();
    councilSeeBoard.reset();
    gifts.seeBoard.reset();
    show(banner, false);
    return;
  }

  const p = flow.me();
  scene.hearOwn(p);
  const showBoard = () => {
    if (viewed === null) scene.showPlanning(drag.own(p), false, flow.planningRing());
    else scene.showPlanning(viewed, false, flow.ringOf(viewed.seat), 'B');
  };
  if (viewed !== null) renderViewingBar(viewingBar, flow);
  if (shopping || flow.out) shop.render(p, viewed === null);
  const boardShown = planning || step.kind === 'council';
  if (scene.showsFight && !boardShown) {
    if (viewed === null) scene.showBench(drag.own(p), false, flow.planningRing());
    else scene.showBench(viewed, false, flow.ringOf(viewed.seat));
  }
  if (planning) {
    showBoard();
  } else if (step.kind === 'council') {
    showBoard();
    renderCouncil(flow, now);
  } else if (bannerShown) {
    renderBanner(banner, fight.playback.combat.result().outcome, fight.team, owner);
  } else if (recap !== null) {
    renderResults(result, flow, recap.round, recap.kind === 'waiting');
  } else if (step.kind === 'over') {
    const offer = account.offer(flow.lobby, flow.you);
    const rating = gameRatings.of(flow.lobby?.gameId ?? null, flow.state?.step.kind === 'over', account.signedIn && (offer === null || offer.state === 'kept'));
    renderOver(result, flow, flow.alone, boards, lastFight, offer, rating, { keep: () => account.keep(), newGame: () => { leave(); playBots(); }, menu: leave });
  }
  show(banner, bannerShown);
  if (!traitsPanel.hidden) {
    const heat = !flow.inGame ? null : viewed !== null ? viewed.forgeHeat : flow.forgeHeat();
    const pits = !flow.inGame ? null : (viewed ?? flow.me()).pitsStacks;
    const hunt = viewed === null || !flow.canViewBoards ? null : () => huntedUnit(flow.me().board, flow.me().gifts, flow.planningRing(), flow.shownView().stage, flow.me().pitsStacks);
    renderTraits(traitsPanel, fight?.side ?? viewed ?? flow.me(), { owner, heat, pits, ring: viewed === null ? flow.planningRing() : null, hunt });
  }
  renderPlayers(playersPanel, flow, drag.planned);
}
