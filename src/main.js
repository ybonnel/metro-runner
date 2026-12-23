import './style.css';
import { createRun, command, advance } from './runner.js';
import { zoneIndex, zones } from './zones.js';
import { createScene } from './scene.js';
import { createAudio } from './audio.js';

const byId = id => document.getElementById(id);
const canvas = byId('world'), screen = byId('screen'), primary = byId('primary');
const pause = byId('pause'), sound = byId('sound'), quality = byId('quality');
const modePicker = byId('game-mode'), modeButtons = modePicker.querySelectorAll('button');
const classicDescription = byId('description').textContent;
const audio = createAudio();
const format = new Intl.NumberFormat('fr-FR');
const formatSeconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const storageKeys = { classic: 'dernier-metro:record', nocoin: 'dernier-metro:nocoin-record' };
const records = { classic: readRecord(storageKeys.classic), nocoin: readRecord(storageKeys.nocoin) };
const step = 1 / 120;
let state = createRun();
let selectedMode = state.mode;
let scene, swipe, time = 0, previous = performance.now(), accumulator = 0, refresh = true;
let high = !matchMedia('(pointer: coarse)').matches;

function readRecord(key) {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

const formatTime = ms => `${formatSeconds.format(ms / 1000)} s`;
const runResult = () => state.mode === 'nocoin' ? Math.round(state.elapsed * 1000) : state.score;
const formatResult = value => state.mode === 'nocoin' ? formatTime(value) : format.format(value);

function setText(id, value) {
  const item = byId(id);
  if (item.textContent !== value) item.textContent = value;
}

function chip(id, label, visible) {
  setText(id, label);
  byId(id).hidden = !visible;
}

function hud() {
  setText('zone', zones[zoneIndex(state.distance)].name);
  const value = runResult();
  setText('score', formatResult(value));
  setText('coins', format.format(state.coins));
  setText('distance', `${format.format(Math.floor(state.distance))} m`);
  setText('record', formatResult(Math.max(records[state.mode], value)));
  chip('combo', `Esquive de justesse · ×${state.combo}`, state.combo > 0);
  chip('magnet', `Aimant · ${Math.ceil(state.magnet)} s`, state.magnet > 0);
  chip('shield', `Bouclier · ${Math.ceil(state.shield)} s`, state.shield > 0);
}

function updateHudMode() {
  const noCoin = state.mode === 'nocoin';
  setText('score-label', noCoin ? 'Chrono' : 'Score');
  byId('coins').parentElement.hidden = noCoin;
  hud();
}

function showOverlay(mode, cause) {
  screen.dataset.mode = mode;
  screen.hidden = mode === 'playing';
  pause.disabled = mode !== 'paused' && mode !== 'playing';
  pause.textContent = mode === 'paused' ? '▶' : 'Ⅱ';
  pause.setAttribute('aria-label', mode === 'paused' ? 'Reprendre' : 'Mettre en pause');
  byId('result').hidden = mode !== 'over';
  byId('hint').hidden = mode !== 'ready';
  modePicker.hidden = mode !== 'ready' && mode !== 'over';
  if (mode === 'paused' || mode === 'over') {
    const heading = byId('headline');
    const accent = document.createElement('em');
    accent.textContent = mode === 'paused' ? 'PAUSE' : 'TERMINÉE';
    heading.replaceChildren(mode === 'paused' ? 'EN' : 'COURSE', document.createElement('br'), accent);
    setText('description', mode === 'paused' ? 'Reprenez là où vous vous êtes arrêté.' :
      cause === 'coin-hit' ? 'Pièce attrapée !' : 'Encore un départ ? Le prochain record vous attend.');
    primary.firstChild.textContent = mode === 'paused' ? 'Reprendre ' : 'Rejouer ';
    if (mode === 'over') {
      const noCoin = state.mode === 'nocoin';
      setText('final-score-label', noCoin ? 'Chrono' : 'Score');
      setText('final-score', formatResult(runResult()));
      setText('final-distance', `${format.format(Math.floor(state.distance))} m`);
      setText('final-coins', format.format(state.coins));
      byId('final-coins').parentElement.hidden = noCoin;
    }
    primary.focus({ preventScroll: true });
  }
  refresh = true;
}

function finish(cause) {
  const value = runResult();
  if (value > records[state.mode]) {
    records[state.mode] = value;
    try {
      localStorage.setItem(storageKeys[state.mode], String(value));
    } catch {
      // Keep the session record if persistent storage is disabled.
    }
  }
  showOverlay('over', cause);
}

function activate() {
  if (state.phase === 'playing') return;
  audio.unlock();
  if (state.phase !== 'paused') {
    state = createRun(undefined, selectedMode);
    accumulator = 0;
    updateHudMode();
  }
  previous = performance.now();
  state.phase = 'playing';
  primary.blur();
  showOverlay('playing');
}

function togglePause() {
  if (state.phase === 'paused') activate();
  else if (state.phase === 'playing') {
    state.phase = 'paused';
    showOverlay('paused');
  }
}

function move(action) {
  if (command(state, action)) audio.play(action === 'down' ? 'slide' : action);
}

const keys = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down',
};

function bindControls() {
  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      if (state.phase !== 'ready' && state.phase !== 'over') return;
      selectedMode = button.dataset.gameMode;
      for (const option of modeButtons) option.setAttribute('aria-pressed', option === button);
      if (state.phase === 'ready') {
        state = createRun(undefined, selectedMode);
        setText('description', selectedMode === 'nocoin' ?
          'Évitez les trains et les pièces : la première pièce attrapée met fin à la course.' : classicDescription);
        updateHudMode();
      }
    });
  }
  primary.addEventListener('click', activate);
  pause.addEventListener('click', togglePause);
  sound.addEventListener('click', () => {
    const active = audio.toggle();
    sound.querySelector('span').textContent = active ? 'ON' : 'OFF';
    sound.setAttribute('aria-pressed', active);
  });
  function changeQuality() {
    scene.quality(high);
    quality.querySelector('span').textContent = high ? 'Haute' : 'Éco';
    refresh = true;
  }
  changeQuality();
  quality.addEventListener('click', () => {
    high = !high;
    changeQuality();
  });
  window.addEventListener('resize', () => { refresh = true; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'playing') togglePause();
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { code } = event;
    if (code === 'Space' && event.target instanceof HTMLButtonElement && event.target !== primary) return;
    if (!(code in keys) && !['Escape', 'KeyP', 'Enter'].includes(code)) return;
    if (code === 'Enter' && event.target instanceof HTMLButtonElement && event.target !== primary) return;
    event.preventDefault();
    if (event.repeat) return;
    if (code === 'Escape' || code === 'KeyP') togglePause();
    else if (state.phase !== 'playing' && (code === 'Space' || code === 'Enter')) activate();
    else move(keys[code]);
  });
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.pointerType === 'mouse' || state.phase !== 'playing') return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  function detectSwipe(event) {
    if (swipe?.id !== event.pointerId || state.phase !== 'playing') return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    const threshold = Math.max(23, Math.min(44, canvas.clientWidth * .06));
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    swipe = undefined;
    move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'jump' : 'down'));
  }
  canvas.addEventListener('pointermove', detectSwipe);
  canvas.addEventListener('pointerup', event => {
    detectSwipe(event);
    if (swipe?.id === event.pointerId) swipe = undefined;
  });
  canvas.addEventListener('pointercancel', () => { swipe = undefined; });
}

function frame(now) {
  const elapsed = Math.max(0, Math.min(.15, (now - previous) / 1000));
  previous = now;
  if (state.phase === 'playing') {
    accumulator += elapsed;
    while (accumulator >= step && state.phase === 'playing') {
      accumulator -= step;
      for (const event of advance(state, step)) {
        audio.play(event === 'coin-hit' ? 'crash' : event);
        if (event === 'crash' || event === 'coin-hit') finish(event);
      }
    }
    hud();
  }
  if (refresh || state.phase === 'ready' || state.phase === 'playing') {
    if (state.phase !== 'paused') time += elapsed;
    scene.render(state, time, refresh ? .15 : elapsed, state.phase === 'ready');
    refresh = false;
  }
  requestAnimationFrame(frame);
}

try {
  scene = createScene(canvas);
} catch {
  setText('description', 'Ce navigateur ne peut pas afficher le jeu. Activez WebGL 2 ou essayez un navigateur récent.');
  primary.disabled = true;
  for (const button of modeButtons) button.disabled = true;
  sound.disabled = true;
  quality.disabled = true;
  byId('hint').hidden = true;
}
hud();
if (scene) {
  bindControls();
  requestAnimationFrame(frame);
}
