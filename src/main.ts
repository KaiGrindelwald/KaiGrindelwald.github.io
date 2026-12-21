import './styles.css';
import { renderPlain, openProject } from './plain/plain';
import { runColdOpen } from './cold/cold';
import { closeModal } from './ui/modal';
import type { Game } from './game/engine';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const plainEl = $('#plain'), gameEl = $('#game'), coldEl = $('#cold');
const canPlay = (() => {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
})();

let game: Game | null = null;
let gameP: Promise<Game> | null = null;
function loadGame(): Promise<Game> {
  if (!gameP) {
    gameP = Promise.all([import('./game/engine'), import('./game/assets')]).then(async ([{ Game }, { loadWorld }]) => {
      const world = await loadWorld('/assets/world.json');
      game = new Game(gameEl, world, {
        onPlain: () => (location.hash = '#/plain'),
        onSnake: () => {
          game!.stop();
          gameEl.hidden = false;
          coldCleanup = runColdOpen(coldEl, { snakeOnly: true, onDone: () => { coldCleanup = null; game!.start(); }, onRecruiter: () => (location.hash = '#/plain') });
        },
      });
      if (/[?&](debug|kbtest)\b/.test(location.search)) (window as any).__kb = game; // for tests and poking around
      return game;
    });
  }
  return gameP;
}

let coldCleanup: (() => void) | null = null;
function killCold() {
  coldCleanup?.();
  coldCleanup = null;
  coldEl.hidden = true;
  coldEl.innerHTML = '';
}

let plainRendered = false;
function showPlain() {
  closeModal();
  game?.stop();
  killCold();
  gameEl.hidden = true;
  plainEl.hidden = false;
  document.title = 'Agyeya · portfolio';
  if (!plainRendered) {
    renderPlain(plainEl, { canPlay, onPlay: () => (location.hash = '#/game') });
    plainRendered = true;
  }
}

async function showGame(scene?: string) {
  closeModal();
  if (!coldEl.dataset.keep) killCold();
  plainEl.hidden = true;
  document.title = 'Agyeya · Clock Gate Bay';
  const g = await loadGame();
  if (scene && g.world.scenes[scene] && g.scene.name !== scene) g.goTo(scene);
  g.start();
  gameEl.focus();
}

function route() {
  const h = location.hash || '#/';
  if (!canPlay && !h.startsWith('#/p/')) return showPlain();
  if (h.startsWith('#/plain')) return showPlain();
  if (h.startsWith('#/p/')) {
    showPlain();
    return openProject(decodeURIComponent(h.slice(4)));
  }
  if (h.startsWith('#/game')) return showGame(h.split('/')[2]);
  // first visit: cold open, with the world loading underneath
  if (!localStorage.getItem('kb_seen')) {
    plainEl.hidden = true;
    gameEl.hidden = true;
    loadGame();
    coldCleanup = runColdOpen(coldEl, {
      onDone: () => { coldCleanup = null; history.replaceState(null, '', '#/game'); showGame(); },
      onRecruiter: () => { localStorage.setItem('kb_seen', '1'); location.hash = '#/plain'; },
    });
    return;
  }
  showGame();
}

window.addEventListener('hashchange', route);
route();
