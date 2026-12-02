// Wordwell boot: wires the game to the page — screens, keyboard and mouse,
// the drop timer, the sounds, and the ?shot= demo states for screenshots.
import { WordwellGame } from './game.js';
import { WellRenderer } from './render.js';
import { SoundBank } from './audio.js';

const BEST_KEY = 'wordwell-best-score';

function loadBestScore() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private mode or no storage: the score just is not kept.
  }
}

const sounds = new SoundBank();
const game = new WordwellGame(handleGameEvent);
const renderer = new WellRenderer(document.getElementById('app'));
renderer.onTileClick = (col, row) => {
  sounds.ensure();
  game.selectTile(col, row);
  renderer.render(game);
};

const titleScreen = document.getElementById('title-screen');
const overScreen = document.getElementById('over-screen');

function showTitle() {
  titleScreen.hidden = false;
  overScreen.hidden = true;
}

function showGameOver() {
  const snap = game.snapshot();
  document.getElementById('over-reason').textContent = game.message;
  document.getElementById('over-score').textContent = String(snap.score);
  document.getElementById('over-words').textContent = String(snap.wordsFound);
  document.getElementById('over-level').textContent = String(snap.level);
  document.getElementById('over-best').textContent = snap.bestWord
    ? `${snap.bestWord} (+${snap.bestWordScore})`
    : '—';
  const best = Math.max(loadBestScore(), snap.score);
  saveBestScore(best);
  document.getElementById('over-bestscore').textContent = String(best);
  overScreen.hidden = false;
}

function startGame() {
  sounds.ensure();
  titleScreen.hidden = true;
  overScreen.hidden = true;
  game.start();
  renderer.render(game);
}

function handleGameEvent(type, payload) {
  if (type === 'pick') sounds.click();
  else if (type === 'drop') sounds.drop();
  else if (type === 'word') sounds.chime(payload.combo);
  else if (type === 'reject') {
    sounds.buzz();
    renderer.shakeTray();
  } else if (type === 'level') sounds.levelUp();
  else if (type === 'over') {
    sounds.gameOver();
    showGameOver();
  }
  renderer.render(game);
}

// ---- input: keyboard ----

document.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') {
    toggleMute();
    return;
  }
  if (!titleScreen.hidden) {
    if (event.key === 'Enter') startGame();
    return;
  }
  if (!overScreen.hidden) {
    if (event.key === 'Enter') startGame();
    return;
  }
  if (game.phase !== 'playing') return;
  if (event.key === 'Enter') {
    game.submitWord();
    renderer.render(game);
  } else if (event.key === 'Backspace') {
    game.deselectLast();
    renderer.render(game);
  } else if (/^[a-zA-Z]$/.test(event.key)) {
    sounds.ensure();
    game.typeLetter(event.key);
    renderer.render(game);
  }
});

// ---- input: buttons ----

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('again-btn').addEventListener('click', startGame);

function toggleMute() {
  const muted = sounds.toggleMute();
  document.getElementById('mute-btn').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
}
document.getElementById('mute-btn').addEventListener('click', toggleMute);

// ---- the drop timer ----

function loop(now) {
  game.tick(now);
  renderer.render(game);
  requestAnimationFrame(loop);
}

// ---- ?shot= demo states: real game states for screenshots ----
// ?shot=play  — mid-game: a seeded well with the word WELL picked, HUD live.
// ?shot=over — game over: a full well, final score and best word on screen.
// Anything else (or nothing) shows the title screen.

function applyShotMode() {
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (shot === 'play') {
    titleScreen.hidden = true;
    game.start();
    game.paused = true; // freeze the rain so the shot is stable
    game.seedColumns(['WATER', 'ELM', 'LIGHT', 'LOW', 'WELL', 'RIVER', 'SUN']);
    game.nextLetter = 'A';
    game.score = 148;
    game.wordsFound = 4;
    game.combo = 3;
    game.bestWord = 'WATER';
    game.bestWordScore = 60;
    game.wordsLog = [
      { word: 'WATER', gained: 60, combo: 3, deep: 1 },
      { word: 'LIGHT', gained: 50, combo: 2, deep: 0 },
      { word: 'SUN', gained: 18, combo: 1, deep: 0 },
    ];
    game.selectSpelling('WELL');
    game.setMessage('WELL is in the book — press Enter to clear it!', 'good');
    renderer.render(game);
  } else if (shot === 'over') {
    titleScreen.hidden = true;
    game.start();
    game.paused = true;
    game.seedColumns([
      'WATERSUN', 'ELMLIGHT', 'RIVERLOW', 'WELLGAME', 'STONEWORD', 'HAPPYFUN', 'BRIGHT',
    ]);
    game.score = 412;
    game.wordsFound = 11;
    game.level = 3;
    game.bestWord = 'BRIGHT';
    game.bestWordScore = 84;
    game.endGame('The well overflowed at level 3!');
    renderer.render(game);
  }
}

applyShotMode();
if (game.phase === 'title') renderer.render(game);
requestAnimationFrame(loop);

// ---- headless test hook: play the real game from the console ----
window.__wordwell = {
  game,
  state: () => game.snapshot(),
  start: () => startGame(),
  submit: (word) => {
    game.selectSpelling(word);
    game.submitWord();
    renderer.render(game);
    return game.snapshot();
  },
};
