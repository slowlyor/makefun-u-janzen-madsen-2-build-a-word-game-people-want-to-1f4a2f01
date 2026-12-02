// Wordwell rules: a 7-column well that letters fall into, one at a time.
// Build words from the tiles, submit them, and keep the well from overflowing.
import { WORDS, LETTER_VALUES, LETTER_BAG } from './words.js';

export const COLS = 7;
export const ROWS = 10;
export const MIN_WORD = 3;
export const WORDS_PER_LEVEL = 5;

// A fresh letter every 2.5s at level 1, 250ms faster per level, never below 0.9s.
export function fallIntervalMs(level) {
  return Math.max(900, 2500 - (level - 1) * 250);
}

// One tile in the well. `id` is unique so the renderer can track tiles.
let nextTileId = 1;
export function makeTile(letter) {
  return { id: nextTileId++, letter, fresh: true };
}

export class WordwellGame {
  constructor(onEvent) {
    this.onEvent = onEvent || (() => {});
    this.reset();
  }

  reset() {
    this.columns = Array.from({ length: COLS }, () => []);
    this.phase = 'title'; // title | playing | over
    this.score = 0;
    this.level = 1;
    this.wordsFound = 0;
    this.combo = 0; // consecutive valid words
    this.bestWord = '';
    this.bestWordScore = 0;
    this.selection = []; // [{col, row}] in click order
    this.nextLetter = this.drawLetter();
    this.lastDropAt = 0;
    this.message = '';
    this.messageKind = '';
    this.wordsLog = [];
    this.paused = false;
  }

  drawLetter() {
    return LETTER_BAG[Math.floor(Math.random() * LETTER_BAG.length)];
  }

  start() {
    this.reset();
    this.phase = 'playing';
    this.lastDropAt = performance.now();
    this.onEvent('start');
  }

  // One falling letter: drops into a random column. A column that is already
  // full overflows the well and ends the game.
  dropLetter(letter) {
    if (this.phase !== 'playing') return false;
    const col = Math.floor(Math.random() * COLS);
    const stack = this.columns[col];
    if (stack.length >= ROWS) {
      this.endGame('The well overflowed!');
      return false;
    }
    const tile = makeTile(letter || this.nextLetter);
    stack.push(tile);
    this.nextLetter = this.drawLetter();
    this.lastDropAt = performance.now();
    this.onEvent('drop', { col, letter: tile.letter });
    return true;
  }

  // Advance the clock: drop a letter when the fall interval has passed.
  tick(now) {
    if (this.phase !== 'playing' || this.paused) return;
    if (now - this.lastDropAt >= fallIntervalMs(this.level)) this.dropLetter();
  }

  // The tile at (col, row) — row 0 is the bottom of the well.
  tileAt(col, row) {
    const stack = this.columns[col];
    return stack && stack[row] ? stack[row] : null;
  }

  isSelected(col, row) {
    return this.selection.some((s) => s.col === col && s.row === row);
  }

  // Click a tile: append it to the word, or un-pick it (and everything after
  // it) when it is already part of the word.
  selectTile(col, row) {
    if (this.phase !== 'playing' || this.paused) return;
    const tile = this.tileAt(col, row);
    if (!tile) return;
    const idx = this.selection.findIndex((s) => s.col === col && s.row === row);
    if (idx >= 0) {
      this.selection.length = idx;
    } else {
      this.selection.push({ col, row });
    }
    this.onEvent('pick');
  }

  deselectLast() {
    this.selection.pop();
    this.onEvent('pick');
  }

  // Type a letter: pick the lowest unselected tile showing it, if any.
  typeLetter(ch) {
    if (this.phase !== 'playing' || this.paused) return;
    const want = ch.toUpperCase();
    let best = null;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < this.columns[c].length; r++) {
        const tile = this.columns[c][r];
        if (tile.letter === want && !this.isSelected(c, r)) {
          if (!best || r < best.row) best = { col: c, row: r };
        }
      }
    }
    if (best) {
      this.selection.push(best);
      this.onEvent('pick');
    }
  }

  currentWord() {
    return this.selection
      .map((s) => {
        const tile = this.tileAt(s.col, s.row);
        return tile ? tile.letter : '';
      })
      .join('');
  }

  wordScore(word) {
    let base = 0;
    for (const ch of word) base += LETTER_VALUES[ch] || 1;
    return base * word.length;
  }

  // Enter: judge the built word, clear it when valid, shake it off when not.
  submitWord() {
    if (this.phase !== 'playing' || this.paused) return;
    const word = this.currentWord();
    if (word.length < MIN_WORD) {
      this.reject(`Too short — words need ${MIN_WORD}+ letters.`);
      return;
    }
    if (!WORDS.has(word.toLowerCase())) {
      this.reject(`"${word}" is not in the Wordwell book.`);
      return;
    }
    // Valid: score = letter values x word length, times the combo multiplier,
    // plus a Deep Dive bonus of 10 per tile taken from the well's bottom row.
    const deepTiles = this.selection.filter((s) => s.row === 0).length;
    const comboMultiplier = 1 + 0.25 * this.combo;
    const gained = Math.round(this.wordScore(word) * comboMultiplier) + deepTiles * 10;
    this.score += gained;
    this.combo += 1;
    this.wordsFound += 1;
    if (gained > this.bestWordScore) {
      this.bestWord = word;
      this.bestWordScore = gained;
    }
    this.wordsLog.unshift({ word, gained, combo: this.combo, deep: deepTiles });
    this.wordsLog.length = Math.min(this.wordsLog.length, 6);
    this.clearSelectedTiles();
    this.selection = [];
    this.setMessage(`+${gained} — "${word}"!${deepTiles ? ` Deep Dive +${deepTiles * 10}` : ''}`, 'good');
    this.onEvent('word', { word, gained, combo: this.combo });
    if (this.wordsFound % WORDS_PER_LEVEL === 0) {
      this.level += 1;
      this.onEvent('level', { level: this.level });
      this.setMessage(`Level ${this.level}! Letters fall faster.`, 'good');
    }
  }

  reject(reason) {
    this.combo = 0;
    this.setMessage(reason, 'bad');
    this.onEvent('reject', { reason });
  }

  // Remove the selected tiles, then let the tiles above sink down.
  clearSelectedTiles() {
    const picked = new Set(this.selection.map((s) => `${s.col}:${s.row}`));
    for (let c = 0; c < COLS; c++) {
      this.columns[c] = this.columns[c].filter((tile, r) => !picked.has(`${c}:${r}`));
    }
  }

  setMessage(text, kind) {
    this.message = text;
    this.messageKind = kind || '';
  }

  endGame(reason) {
    this.phase = 'over';
    this.selection = [];
    this.setMessage(reason, 'bad');
    this.onEvent('over', { score: this.score, bestWord: this.bestWord });
  }

  // ---- demo seeding (used by ?shot=... so screenshots show real states) ----

  // Fill the well from fixed letter strings, one per column, bottom-up.
  seedColumns(columnStrings) {
    this.columns = columnStrings.map((str) =>
      str.split('').map((letter) => makeTile(letter)),
    );
    while (this.columns.length < COLS) this.columns.push([]);
  }

  // Select tiles spelling `word`, searching the seeded well left to right.
  selectSpelling(word) {
    this.selection = [];
    for (const ch of word) {
      let found = null;
      for (let c = 0; c < COLS && !found; c++) {
        for (let r = 0; r < this.columns[c].length; r++) {
          const tile = this.columns[c][r];
          if (tile.letter === ch && !this.isSelected(c, r)) {
            found = { col: c, row: r };
            break;
          }
        }
      }
      if (found) this.selection.push(found);
    }
    return this.currentWord();
  }

  // A plain snapshot for the renderer and for headless tests.
  snapshot() {
    return {
      phase: this.phase,
      score: this.score,
      level: this.level,
      wordsFound: this.wordsFound,
      combo: this.combo,
      bestWord: this.bestWord,
      bestWordScore: this.bestWordScore,
      currentWord: this.currentWord(),
      nextLetter: this.nextLetter,
      fallMs: fallIntervalMs(this.level),
      message: this.message,
      messageKind: this.messageKind,
      wordsLog: this.wordsLog.slice(),
      columns: this.columns.map((stack) => stack.map((t) => t.letter)),
      selection: this.selection.map((s) => ({ ...s })),
    };
  }
}
