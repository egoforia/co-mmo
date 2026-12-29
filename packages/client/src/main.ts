import { fontsReady } from './fonts.ts';
import Phaser from 'phaser';
import type { ArtManifest, ArtPointsManifest, Character, SceneryMotion, ContentEntry, DraftView, ServerMessage, SoundId, WelcomeMessage } from '@co-mmo/shared';
import { ITEMS, isTonic, MAX_LOOK_LENGTH, MAX_NAME_LENGTH, goldOf, nearStashChest, heldItem, isSafe, offHandItem, sensesSpots } from '@co-mmo/shared';
import { acceptInvite, accountInfo, checkInvite, clearToken, createInvite, kitHouses, listCharacters, loadToken, perfStats, redeemLogin, rejoinWhenBack, saveToken } from './api.ts';
import { AccountWindow, showSignIn } from './account-ui.ts';
import { showCharacters } from './character-select.ts';
import { callingPickerHtml, pickedCalling, showCallingChoice, wireCallingPicker } from './calling-picker.ts';
import { GameConnection } from './net.ts';
import { PartyUi, showAway } from './social-ui.ts';
import { CHAT_HELP, ChatBox, escapeHtml, isEditing, isTyping, onAccountClick, onInviteClick, readChat, setHud, showPanel, toast } from './ui.ts';
import { RpgUi } from './rpg-ui.ts';
import { onTrackedChange, trackedRowsHtml } from './crafting/tracked.ts';
import { KitUi } from './kit-ui.ts';
import { LootUi } from './loot-ui.ts';
import { StashUi } from './stash-ui.ts';
import { PrayerUi } from './prayer-ui.ts';
import { artSrc, knowArt, lookArt, onContent, playerArt, updateContent } from './wished.ts';
import { GameSound, soundControls } from './sound.ts';
import { WorldScene } from './world-scene.ts';
import { knowClips, setSceneryMotions } from './world-scene/scenery-motion.ts';
import type { EditorUi } from './editor/in-game.ts';
import { MiniMap } from './mini-map.ts';
import { chooseCamera } from './camera.ts';
import { PerfOverlay } from './perf-overlay.ts';
import { FallenUi } from './fallen-ui.ts';
import { GaugeUi } from './gauge-ui.ts';
import { LIT_NODES } from './lit-pipeline.ts';
import { WATER_NODES } from './water-node.ts';
import { STILL_NODES } from './still-pipeline.ts';
import { handler } from './async-handler.ts';
import { setUpBelt, type BeltStrip } from './inventory/belt-strip.ts';
import { showLoading, showStartingUp, showUpdating } from './loading-screen.ts';

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const invite = params.get('invite');
  const login = params.get('login');
  const signInError = params.get('signin_error');
  const linked = params.get('linked');
  // Account > Switch character comes back here with ?characters.
  const switching = params.has('characters');
  if (invite || login || signInError || linked || switching) history.replaceState(null, '', location.pathname);

  // A sign-in link from an email, or the way back from Google or GitHub.
  if (login) {
    showPanel('<h1>co-MMO</h1><p>Signing you in...</p>');
    try {
      saveToken(await redeemLogin(login));
    } catch (err) {
      return showSignIn((err as Error).message);
    }
  }
  const token = loadToken();
  if (invite && !token) return showInvite(invite);
  if (token) {
    if (linked) toast(`${linked === 'google' ? 'Google' : 'GitHub'} is linked. You can sign in with it from now on.`);
    if (signInError) toast(signInError, 10000);
    return enterOrChoose(token, switching);
  }
  return showSignIn(signInError ?? '');
}

async function showInvite(code: string): Promise<void> {
  const check = await checkInvite(code).catch(() => ({ valid: false }) as { valid: boolean; invitedBy?: string | null; role?: string });
  if (!check.valid) {
    showPanel(`<h1>co-MMO</h1><p>This invite link is not valid or was already used. Ask for a new one.</p>`);
    return;
  }
  const who = check.role === 'owner'
    ? 'You are creating the Owner account for this world.'
    : `${escapeHtml(check.invitedBy ?? 'A friend')} invited you to help build this world.`;
  const panel = showPanel(`
    <h1>Welcome to co-MMO</h1>
    <p>${who}</p>
    <form id="accept-form">
      <label for="name">Character name</label>
      <input id="name" type="text" maxlength="${MAX_NAME_LENGTH}" required autofocus />
      ${callingPickerHtml()}
      <label for="look">How do you look? <span class="hint">Your first wish, free: the God paints you as one of your people.</span></label>
      <textarea id="look" maxlength="${MAX_LOOK_LENGTH}" rows="3" placeholder="Broad-shouldered, with a braided red mane and a copper helmet"></textarea>
      <label for="email">Email <span class="hint">(optional) to sign in from other devices</span></label>
      <input id="email" type="email" autocomplete="email" />
      <label class="check"><input id="adult" type="checkbox" required /> I am 18 or older. This game has mature content.</label>
      <button type="submit">Enter the world</button>
      <p class="error" id="accept-error"></p>
    </form>`);
  const form = panel.querySelector<HTMLFormElement>('#accept-form')!;
  wireCallingPicker(form);
  form.addEventListener('submit', handler(async (event) => {
    event.preventDefault();
    const field = (id: string) => panel.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!.value;
    const adult = panel.querySelector<HTMLInputElement>('#adult')!.checked;
    const error = panel.querySelector<HTMLElement>('#accept-error')!;
    error.textContent = '';
    try {
      const { token, notes } = await acceptInvite(code, { name: field('name'), adult, email: field('email'), look: field('look'), ...pickedCalling(form) });
      saveToken(token);
      if (notes?.length) toast(notes.join(' '), 12000);
      play(token);
    } catch (err) {
      error.textContent = (err as Error).message;
    }
  }));
}

/** This tab already chose a character: a reload or reconnect goes straight back in. */
const CHOSEN_KEY = 'co-mmo.chosen';

/**
 * Enters the world, first showing the character screen when the account has
 * more than one character (or the player asked to switch) and this tab has
 * not chosen yet.
 */
async function enterOrChoose(token: string, switching: boolean): Promise<void> {
  const enter = () => {
    try {
      sessionStorage.setItem(CHOSEN_KEY, '1');
    } catch {
      // No session storage: the screen shows again after a reload.
    }
    play(token);
  };
  let chosen = false;
  try {
    chosen = sessionStorage.getItem(CHOSEN_KEY) === '1';
  } catch {
    // As above.
  }
  if (switching) return showCharacters(token, enter);
  if (chosen) return play(token);
  // When the list cannot be read, entering shows why (signed out, suspended).
  const roster = await listCharacters(token).catch(() => null);
  if (roster && roster.characters.length > 1) return showCharacters(token, enter);
  enter();
}

function play(token: string): void {
  showPanel('<h1>co-MMO</h1><p>Entering the world...</p>');
  let scene: WorldScene | null = null;
  let chat: ChatBox | null = null;
  let rpg: RpgUi | null = null;
  let kit: KitUi | null = null;
  let loot: LootUi | null = null;
  let stash: StashUi | null = null;
  let prayer: PrayerUi | null = null;
  let draft: DraftView | null = null;
  let party: PartyUi | null = null;
  let fallen: FallenUi | null = null;
  const gauge = new GaugeUi();
  let perf: PerfOverlay | null = null;
  let myId = '';
  /** Our health and Energy as the last snapshot said, before strikes not yet seen to land are added back. */
  let vitals: { hp: number; energy: number } | undefined;
  const sound = new GameSound();
  soundControls(sound);
  void sound.refresh(true);
  let character: Character | null = null;
  let beltStrip: BeltStrip | null = null;
  /** The tool in hand while gathering at a spot. */
  let gatheringWith: string | undefined;
  /** The tool in hand while making things (crafting/making.ts). */
  let makingWith: string | undefined;
  /** The quest list redraws when a recipe is tracked; hooked once however often the world is joined. */
  let trackedHooked = false;
  /** Wishes of yours already granted, so only a new one rings. */
  const granted = new Set<string>();
  onContent(() => {
    scene?.refreshWishes();
    rpg?.refresh();
    kit?.refresh();
  });
  let name = '';
  let region = '';
  let regionId = '';
  /** The world editor, for the Owner and Stewards. */
  let editor: EditorUi | undefined;
  // Art loads alongside the connection; the world waits for both.
  // The art shipped with the game, and building art the server painted since
  // (say, for a building a wish added); shipped art wins.
  const manifest = (url: string): Promise<ArtManifest> =>
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<ArtManifest>) : {}))
      .catch(() => ({}));
  // Where hands and grips are in painted pictures, for held items; found by the server over time.
  const points = (): Promise<ArtPointsManifest> =>
    fetch('/api/art-points')
      .then((r) => (r.ok ? (r.json() as Promise<ArtPointsManifest>) : {}))
      .catch(() => ({}));
  const artPoints = points();
  // Hands and grips found since: a newly painted look or a new sword shows in hand without a reload.
  setInterval(() => void points().then((p) => scene?.setPoints(p)), 3 * 60_000);
  // Shipped art wins over painted art, except what the Owner had painted again in God's View.
  // Scenery that moves, read with the pictures so the first land stood already knows (scenery-motion.ts).
  const motions = fetch('/api/art-motion').then((r) => (r.ok ? r.json() : {}), () => ({})).then((m: Record<string, SceneryMotion[]>) => setSceneryMotions(m));
  const allArt = (): Promise<ArtManifest> => Promise.all([manifest('/api/art'), manifest('/api/art-shipped').then((m) => (Object.keys(m).length ? m : manifest('/art/manifest.json'))), motions]).then(([painted, shipped]) => ({
    ...painted,
    ...shipped,
    ...Object.fromEntries(Object.entries(painted).filter(([, e]) => e.redone)),
  }));
  const art = allArt();
  void art.then(knowArt);
  void art.then(knowClips);

  const connection = new GameConnection(token, onMessage, (reason, code) => {
    if (code === 4003) {
      showPanel(`<h1>Suspended</h1><p>${escapeHtml(reason || 'Your account is suspended.')}</p>`);
      return;
    }
    if (code === 4010) {
      return showUpdating(reason);
    }
    if (code === 4001) {
      clearToken();
      void showSignIn('You were signed out. Sign in again to keep playing.');
      return;
    }
    if (code === 4000) {
      // Replaced by another window: rejoining here would kick that one out.
      showPanel(`<h1>Disconnected</h1><p>${escapeHtml(reason || 'Lost connection to the world.')}</p><button type="button" onclick="location.reload()">Reconnect</button>`);
      return;
    }
    if (!scene) return showStartingUp(); // Still starting: after an update Vite is back first.
    // The server restarted or the network dropped: rejoin once it answers again.
    showPanel('<h1>Reconnecting...</h1><p>Lost connection to the world. Rejoining as soon as it is back.</p><button type="button" onclick="location.reload()">Reconnect now</button>');
    void rejoinWhenBack();
  });

  function onMessage(message: ServerMessage): void {
    switch (message.t) {
      case 'callingNeeded':
        showCallingChoice(message.level, (race, calling) => connection.send({ t: 'chooseCalling', race, calling }));
        break;
      case 'welcome':
        region = message.region.name;
        regionId = message.region.id;
        character = message.character;
        sound.music(message.region.def.biome);
        rpg?.setCharacter(message.character);
        kit?.setCharacter(message.character);
        beltStrip?.setCharacter(message.character);
        gauge.setCharacter(message.character);
        prayer?.setFavor(message.character.favor);
        // A body's loot stays behind in the region you left.
        loot?.show(null);
        if (scene) scene.enterRegion(message);
        editor?.regionChanged();
        if (!scene) void Promise.all([art, artPoints, fontsReady() /* names over heads are drawn once */]).then(([manifest, found]) => start(message, manifest, found));
        break;
      case 'sky':
        if (message.config && message.now !== undefined) scene?.setSkyConfig(message.config, message.now);
        scene?.setWeather(message.weather);
        break;
      case 'snapshot':
        scene?.onSnapshot(message);
        // Walking away from the stash chest closes the stash.
        if (stash?.open && scene?.standing) {
          const at = scene.standing;
          stash.follow(at.landmarks, at.x, at.y, at.floor);
        }
        vitals = { hp: message.hp, energy: message.energy };
        // Strikes on us not yet seen to land are not taken off yet.
        rpg?.setVitals(message.hp + (scene?.heldHurt.amount ?? 0), message.energy);
        // The map is there once the scene has been made.
        if (scene?.currentMap) rpg?.setSafe(isSafe(scene.currentMap, scene.playerPosition.x, scene.playerPosition.y));
        if (scene) rpg?.followTalk(message.npcs ?? [], scene.playerPosition);
        rpg?.setStatuses(message.statuses);
        kit?.setEnergy(message.energy);
        // Falling, or opening the world editor, puts a readied skill down.
        if (message.fallen !== undefined || isEditing()) kit?.clearReadied();
        scene?.setWeakened(rpg?.weakened ?? false, message.fallen !== undefined);
        fallen?.show(message.fallen);
        setHud(name, message.online, region, scene?.skyText());
        break;
      case 'chat':
        if (message.channel === 'whisper' && message.from.id !== myId) sound.play('notify');
        chat?.add({
          kind: 'chat', channel: message.channel, from: message.from.name, text: message.text,
          ...(message.to ? { to: message.to.name, outgoing: message.from.id === myId } : {}),
        });
        break;
      case 'party':
        party?.show(message.party);
        break;
      case 'party-invite':
        sound.play('notify');
        party?.invited(message);
        chat?.add({ kind: 'system', text: `${message.from.name} invites you to their party. Type /accept or /decline.` });
        break;
      case 'away':
        showAway(message);
        break;
      case 'system':
        chat?.add({ kind: 'system', text: message.text });
        break;
      case 'hit': {
        // Its sound and our health change as it is seen to land (world-scene/hit-timing.ts).
        const hit = message;
        scene?.onHit(hit, () => {
          if (hit.target === myId) sound.play('hurt');
          else if (hit.by === myId) sound.play(hit.defeated ? 'defeat' : 'hit');
          if (hit.target === myId && vitals) rpg?.setVitals(vitals.hp + (scene?.heldHurt.amount ?? 0), vitals.energy);
        });
        break;
      }
      case 'character':
        if (character) {
          const change = characterSound(character, message.character);
          if (change) sound.play(change);
        }
        character = message.character;
        rpg?.setCharacter(message.character);
        kit?.setCharacter(message.character);
        beltStrip?.setCharacter(message.character);
        gauge.setCharacter(message.character);
        prayer?.setFavor(message.character.favor);
        scene?.setMyHeld(gatheringWith ?? makingWith ?? heldItem(message.character), offHandItem(message.character));
        scene?.setSpotSense(sensesSpots(message.character));
        scene?.setSpotTimers(message.character.regrow);
        break;
      case 'gather':
        // While gathering, the tool shows in the hand.
        gatheringWith = message.tool;
        if (character) scene?.setMyHeld(gatheringWith ?? makingWith ?? heldItem(character), offHandItem(character));
        break;
      case 'making':
        // While making things, the craft's tool shows in the hand too.
        makingWith = message.recipe ? message.tool : undefined;
        kit?.making(message);
        if (character) scene?.setMyHeld(gatheringWith ?? makingWith ?? heldItem(character), offHandItem(character));
        break;
      case 'god':
        sound.play('god-speaks');
        prayer?.onGod(message);
        if (!prayer?.open) chat?.add({ kind: 'system', text: `✦ The God: ${message.say}` });
        break;
      case 'content':
        if (grantedNow(message.entries, message.replace)) sound.play('wish-granted');
        updateContent(message.entries, message.replace);
        break;
      case 'draft':
        // It can arrive while the art is still loading, before the prayer window exists.
        if (!message.pick) draft = message.view;
        prayer?.onDraft(message.view, message);
        break;
      case 'notice':
        chat?.add({ kind: 'system', text: message.text });
        break;
      case 'art':
        // New walks were painted: walkers on screen pick them up without a reload.
        void allArt().then((m) => {
          knowArt(m);
          scene?.updateWalks(m, message.walks);
        });
        break;
      case 'loot':
        loot?.show(message.loot);
        break;
      case 'stash':
        stash?.show(message);
        break;
      case 'history':
        rpg?.setHistories(message.histories);
        break;
      case 'dialogue':
        sound.play('talk');
        rpg?.showDialogue(message);
        break;
      case 'gauge':
        gauge.show(message);
        break;
      case 'cooldown':
        kit?.cooldown(message.ability, message.seconds);
        break;
      case 'trade':
        kit?.showTrade(message.trade);
        break;
      case 'trade-request':
        sound.play('notify');
        kit?.tradeRequested(message);
        chat?.add({ kind: 'system', text: `${message.from.name} wants to trade with you.` });
        break;
      case 'pong':
        perf?.pong(message.n);
        break;
      case 'error':
        chat?.add({ kind: 'error', text: message.message });
        break;
    }
  }

  /** Whether one of your wishes was granted just now (the first list only says what was granted before). */
  function grantedNow(entries: ContentEntry[], replace: boolean): boolean {
    let now = false;
    for (const e of entries) {
      if (e.wisher.id !== myId || e.status !== 'granted' || granted.has(e.id)) continue;
      granted.add(e.id);
      if (!replace) now = true;
    }
    return now;
  }

  function start(welcome: WelcomeMessage, manifest: ArtManifest, found: ArtPointsManifest): void {
    const loading = showLoading(welcome.region.name);
    name = welcome.you.name;
    myId = welcome.you.id;
    chat = new ChatBox((channel, text) => {
      const intent = readChat(channel, text);
      if (intent.t === 'help') chat?.add({ kind: 'system', text: CHAT_HELP });
      else if (intent.t === 'problem') chat?.add({ kind: 'error', text: intent.text });
      else if (intent.t !== 'chat' || intent.text) connection.send(intent);
    });
    chat.add({ kind: 'system', text: 'Move with WASD or the arrow keys. Space strikes, 1 to 6 use abilities (K arranges them; Ctrl or Shift with a number readies one for the next Space), Tab or a click chooses a target, E talks or opens the loot of a fallen creature, I opens your bag (right-click a thing in it for more), C crafts, B opens the Bible, G prays to the God. Press Enter to chat; type /help for chat commands.' });
    party = new PartyUi((m) => connection.send(m));
    fallen = new FallenUi(() => connection.send({ t: 'wake' }));
    party.start(myId);
    const account = new AccountWindow(token, welcome.you.role !== 'player' ? () => perf : undefined);
    onAccountClick(() => void account.toggle());
    void accountInfo(token).then((info) => {
      if (!info.look) chat?.add({ kind: 'system', text: '✦ You have not described your look yet. Open Account to make your first wish, free: the God paints you as you describe.' });
    }, () => undefined);
    prayer = new PrayerUi({
      pray: (text) => connection.send({ t: 'pray', text }),
      answer: (card, confirm) => connection.send({ t: 'wish', card, confirm }),
      draft: (m) => connection.send({ t: 'draft', ...m }),
    });
    prayer.setFavor(welcome.character.favor);
    prayer.onDraft(draft);
    if (welcome.you.role !== 'player') {
      const link = document.getElementById('gods-view-link')!;
      link.hidden = false;
      const artStudioLink = document.getElementById('art-studio-link');
      if (artStudioLink) artStudioLink.hidden = welcome.you.role !== 'owner';
      // The Owner and Stewards can change the world where they stand. The
      // editor is fetched only for them, so players never download it.
      void import('./editor/in-game.ts').then(({ EditorUi }) => {
        const edit = document.getElementById('edit-world-button')!;
        const opened = new EditorUi({ token, scene: () => scene ?? undefined, region: () => ({ id: regionId, name: region }), teleport: (to) => connection.send({ t: 'teleport', ...to }) });
        editor = opened;
        edit.hidden = false;
        edit.addEventListener('click', () => opened.toggle());
        // The Art Studio's Map tab opens the game straight into the editor's Plan camera.
        const editAt = new URLSearchParams(location.search).get('edit');
        if (editAt) {
          opened.toggle(true, editAt === 'plan' ? 'plan' : 'world');
          history.replaceState(null, '', location.pathname);
        }
      }, () => toast("The world editor didn't load. Reload the page to try again."));
    }
    // Painted status icons show in the stats line; a status without one is named instead.
    const statusIcon = (key: string) => manifest[key]?.file;
    rpg = new RpgUi(welcome.character, {
      trackedRows: (c) => trackedRowsHtml(c),
      makeWith: (item) => kit?.craftWith(item),
      attack: () => {
        const target = scene?.target;
        connection.send({ t: 'attack', ...(target ? { target } : {}) });
        sound.play('swing');
        scene?.swing();
      },
      readied: () => kit?.readiedCast(),
      tooEarly: (ms) => kit?.readiedTooEarly(ms),
      // By a stash chest, E opens the shared stash; anywhere else it talks or loots.
      interact: () => {
        const at = scene?.standing;
        if (at && stash && nearStashChest(at.landmarks, at.x, at.y, at.floor)) stash.ask();
        else connection.send({ t: 'interact' });
      },
      use: (item) => {
        // A tonic goes to the player chosen as target, when there is one (the server checks they are near).
        const target = isTonic(ITEMS[item]) ? scene?.playerTarget : undefined;
        connection.send({ t: 'use', item, ...(target ? { target } : {}) });
      },
      unequip: (slot) => connection.send({ t: 'equip', slot }),
      bag: (m) => connection.send(m),
      belt: (m) => beltStrip?.send(m),
      fromBag: (item, index) => stash?.fromBag(index) || (kit?.fromBag(item) ?? false),
      figure: (race) => artSrc(lookArt(myId) ?? playerArt(myId, race)),
      openShop: (npc) => kit?.openShop(npc),
      accept: (quest) => connection.send({ t: 'accept', quest }),
      choosePath: (npc, path) => connection.send({ t: 'choosePath', npc, path }),
      askNpc: (npc, topic) => connection.send({ t: 'askNpc', npc, topic }),
      report: (kind, target, reason) => connection.send({ t: 'report', kind, target, reason }),
      typing: () => isTyping() || isEditing(),
      prayer: () => prayer?.toggle(true),
      spendPoint: (stat) => connection.send({ t: 'spendPoint', stat }),
      askHistory: (items) => connection.send({ t: 'history', items }),
    });
    rpg.statusIcon = statusIcon;
    loot = new LootUi({ send: (m) => connection.send(m), typing: () => isTyping() || isEditing() });
    stash = new StashUi({ send: (m) => connection.send(m) });
    beltStrip?.stop();
    beltStrip = setUpBelt({ character: () => character, send: (m) => connection.send(m), playerTarget: () => scene?.playerTarget, say: (text) => chat?.add({ kind: 'system', text }) });
    beltStrip.setCharacter(welcome.character);
    if (!trackedHooked) onTrackedChange(() => rpg?.refreshQuests());
    trackedHooked = true;
    kit = new KitUi(welcome.character, {
      ability: (ability) => {
        const target = scene?.target;
        connection.send({ t: 'ability', ability, ...(target ? { target } : {}) });
        sound.play('spell');
      },
      aim: (ability) => scene?.aim(ability),
      say: (text) => chat?.add({ kind: 'system', text }),
      hotbar: (slots) => connection.send({ t: 'hotbar', slots }),
      craft: (recipe, lean, count) => connection.send({ t: 'craft', recipe, ...(lean ? { lean } : {}), ...(count && count !== 1 ? { count } : {}) }),
      stopMaking: () => connection.send({ t: 'craft', stop: true }),
      stash: () => stash?.lastSeen() ?? [],
      shop: (action, npc, id, qty, replace) => connection.send({ t: 'shop', action, npc, id, ...(qty ? { qty } : {}), ...(replace ? { replace } : {}) }),
      trade: (m) => connection.send(m),
      typing: () => isTyping() || isEditing(),
    });
    // Set the isometric camera before creating the scene.
    chooseCamera(welcome.you.role);
    scene = new WorldScene({
      welcome,
      art: manifest,
      points: found,
      send: (m) => connection.send(m),
      // Kit houses stand in the isometric camera, drawn on the server the first time they are asked for.
      houses: (region: string) => kitHouses(token, region),
      // The arrow keys choose loot while its window is open, so the player stands still.
      // While editing, the keys move the editor's camera, not the player.
      typing: () => isTyping() || !!loot?.open || isEditing(),
      editing: isEditing,
      npcNews: (npc, phase) => !!rpg?.hasNews(npc, phase),
      loading: (done, total) => loading.progress(done, total), ready: () => loading.done(),
    });
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      backgroundColor: '#181425',
      antialias: true,
      // The world's lighting: the sun, the sky and lamps, with a rim light on characters.
      // Room for the lamps, fires and lit windows near us, not just a few.
      render: { maxLights: 16, renderNodes: { ...LIT_NODES, ...WATER_NODES, ...STILL_NODES } },
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      // Phaser keeps a frame slower than 5 a second at a sixtieth of a second, so the
      // world ran in slow motion on a machine that slow (walking at a twentieth of its
      // pace). Down to 2 frames a second, time runs as it does on the server.
      fps: { min: 2, panicMax: 0 },
      scene,
    });
    // On the window for playtests and the console (playtest/harness.ts reads them).
    Object.assign(window, { game, scene });
    // The mini map of your floor.
    // While the world editor is open, a click on the mini map takes its camera there.
    new MiniMap({ view: () => scene?.miniMapView(), jump: (x, y) => !!editor?.jumpTo(x, y) });
    // The performance overlay, for Stewards and the Owner checking where the game is slow.
    if (welcome.you.role !== 'player') {
      const world = scene;
      perf = new PerfOverlay({
        game,
        counts: () => world.counts(),
        received: connection.received,
        snapshotGaps: connection.snapshotGaps,
        ping: (n) => connection.send({ t: 'ping', n }),
        server: () => perfStats(token),
        camera: 'isometric',
        region: () => region,
      });
    }
    setHud(name, 1, region);
    onInviteClick(handler(async () => {
      try {
        const url = await createInvite(token);
        await navigator.clipboard?.writeText(url).catch(() => undefined);
        toast(`Invite link (copied if your browser allowed it): ${url}`, 15000);
      } catch (err) {
        toast((err as Error).message);
      }
    }));
  }
}

/** The sound for what changed on your character, if any: the biggest news wins. */
function characterSound(before: Character, after: Character): SoundId | undefined {
  if (after.level > before.level) return 'level-up';
  if (after.favor > before.favor) return 'favor';
  if (goldOf(after) !== goldOf(before)) return 'coin';
  const count = (c: Character) => c.inventory.reduce((n, slot) => n + slot.qty, 0);
  if (count(after) > count(before)) return 'pickup';
  return undefined;
}

boot().catch((err: unknown) => {
  showPanel(`<h1>co-MMO</h1><p>The game could not start: ${escapeHtml((err as Error).message)}</p><p>Check your connection and reload the page.</p>`);
});
