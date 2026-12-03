'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');

const PREVIEW_IDS = ['next-canvas', 'queue-canvas-2', 'queue-canvas-3', 'queue-canvas-4', 'queue-canvas-5'];

// 2D context where every method is a no-op; fills and translations are recorded
function fakeContext() {
  const target = {
    fills: 0,
    translations: [],
    fill() { this.fills++; },
    translate(x, y) { this.translations.push([x, y]); },
    createLinearGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
  };
  return new Proxy(target, { get: (t, key) => (key in t ? t[key] : () => {}) });
}

function fakeElement(width = 0, height = 0) {
  const classes = new Set();
  const listeners = {};
  const context = fakeContext();
  return {
    width,
    height,
    context,
    textContent: '',
    getContext: () => context,
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
      toggle: (name, force) => (force ? classes.add(name) : classes.delete(name)),
    },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    dispatch: type => listeners[type]({}),
    blur() {},
  };
}

// Runs queue.js and game.js against a stub DOM built from the ids in index.html
function loadGame() {
  const elements = new Map();
  for (const [tag, id] of html.matchAll(/<\w+[^>]*?\sid="([^"]+)"[^>]*>/g)) {
    const size = name => Number(tag.match(new RegExp(`\\s${name}="(\\d+)"`))?.[1] ?? 0);
    elements.set(id, fakeElement(size('width'), size('height')));
  }
  const frames = [];
  const listeners = {};
  const context = vm.createContext({
    document: {
      getElementById: id => elements.get(id) ?? null,
      createElement: () => fakeElement(),
      addEventListener: (type, listener) => { listeners[type] = listener; },
    },
    Path2D: class { roundRect() {} },
    performance: { now: () => 0 },
    requestAnimationFrame: callback => frames.push(callback),
    cancelAnimationFrame() {},
  });
  for (const file of ['queue.js', 'game.js']) vm.runInContext(read(file), context, { filename: file });

  const run = code => vm.runInContext(code, context);
  return {
    elements,
    frames,
    run,
    pieces: () => [...run('queue.pieces')],
    press(code, extra = {}) {
      listeners.keydown({
        code, repeat: false, ctrlKey: false, metaKey: false, altKey: false,
        preventDefault() {}, ...extra,
      });
    },
  };
}

test('index.html loads queue.js before game.js', () => {
  const queueAt = html.indexOf('<script src="queue.js">');
  assert.ok(queueAt >= 0, 'queue.js script tag missing');
  assert.ok(queueAt < html.indexOf('<script src="game.js">'));
});

test('the game starts with five queued pieces, all drawn', () => {
  const game = loadGame();
  assert.equal(game.pieces().length, 5);
  for (const id of PREVIEW_IDS) assert.ok(game.elements.get(id).context.fills > 0, id);
});

test('queue previews are centered on the occupied cells', () => {
  const game = loadGame();
  // [type, canvas width, canvas height, cell size, expected offset]
  const cases = [
    [1, 42, 26, 10, [1, 8]],     // I: 4x1 cells
    [2, 42, 26, 10, [11, 3]],    // O: 2x2 cells
    [1, 120, 120, 30, [0, 45]],
  ];
  for (const [type, width, height, cell, expected] of cases) {
    const canvas = fakeElement(width, height);
    game.run('drawPreview')(
      canvas, canvas.context, { type, shape: game.run(`PIECES[${type}]`) }, cell, 1, false);
    assert.deepEqual(canvas.context.translations[0], expected, `type ${type} on ${width}x${height}`);
  }
});

function assertSamePieces(actual, expected) {
  assert.equal(actual.length, expected.length);
  expected.forEach((piece, i) => assert.equal(actual[i], piece, `queue position ${i + 1}`));
}

// Expected queue after exchanging a 1-based position with the next piece
function swapped(pieces, position) {
  const result = [...pieces];
  [result[0], result[position - 1]] = [result[position - 1], result[0]];
  return result;
}

test('a swap key reorders the queue and leaves the falling piece untouched', () => {
  const game = loadGame();
  const falling = game.run('current');
  const snapshot = JSON.stringify(falling);
  const before = game.pieces();
  game.press('Digit3');
  assertSamePieces(game.pieces(), swapped(before, 3));
  assert.equal(game.run('current'), falling);
  assert.equal(JSON.stringify(falling), snapshot);
});

test('a second swap for the same falling piece is ignored', () => {
  const game = loadGame();
  const before = game.pieces();
  game.press('Digit2');
  game.press('Digit4');
  assertSamePieces(game.pieces(), swapped(before, 2));
});

test('hard drop spawns the swapped-in piece and recharges the swap', () => {
  const game = loadGame();
  game.press('Digit4');
  const head = game.pieces()[0];
  game.press('Space');
  assert.equal(game.run('current'), head);
  assert.equal(game.pieces().length, 5);
  const before = game.pieces();
  game.press('Numpad5');
  assertSamePieces(game.pieces(), swapped(before, 5));
});

test('swaps are ignored while paused', () => {
  const game = loadGame();
  const before = game.pieces();
  game.press('KeyP');
  game.press('Digit2');
  assertSamePieces(game.pieces(), before);
  game.press('KeyP');
  game.press('Digit2');
  assertSamePieces(game.pieces(), swapped(before, 2));
});

test('swaps are ignored after game over', () => {
  const game = loadGame();
  const before = game.pieces();
  game.run('endGame()');
  game.press('Digit2');
  assertSamePieces(game.pieces(), before);
});

test('key repeat does not spend the swap', () => {
  const game = loadGame();
  const before = game.pieces();
  game.press('Digit2', { repeat: true });
  assertSamePieces(game.pieces(), before);
  game.press('Digit2');
  assertSamePieces(game.pieces(), swapped(before, 2));
});

function chipState(game) {
  return {
    text: game.elements.get('swap-chip').textContent,
    used: game.elements.get('next-section').classList.contains('used'),
  };
}

const READY = { text: 'listo', used: false };
const USED = { text: 'usado', used: true };

test('the chip shows whether the swap is ready or used', () => {
  const game = loadGame();
  assert.deepEqual(chipState(game), READY);
  game.press('Digit2');
  assert.deepEqual(chipState(game), USED);
  game.press('Space');
  assert.deepEqual(chipState(game), READY);
});

test('restart builds a new queue with the swap ready', () => {
  const game = loadGame();
  game.press('Digit3');
  const old = game.pieces();
  game.elements.get('restart-btn').dispatch('click');
  assert.equal(game.pieces().length, 5);
  assert.ok(game.pieces().every(piece => !old.includes(piece)));
  assert.equal(game.run('queue.swapUsed'), false);
  assert.deepEqual(chipState(game), READY);
});

// One animation frame, a full drop interval later
const runGravityFrame = game => game.frames.at(-1)(1000);

test('a game over caused by gravity stops the animation loop', () => {
  const game = loadGame();
  // column 0 stays empty so no line clears; the falling and next pieces are blocked
  game.run('board.forEach(row => row.fill(1, 1))');
  const scheduled = game.frames.length;
  runGravityFrame(game);
  assert.equal(game.run('gameOver'), true);
  assert.equal(game.frames.length, scheduled);
});

test('a gravity lock that does not end the game keeps the loop running', () => {
  const game = loadGame();
  game.run('current.y = ghostY()');
  const falling = game.run('current');
  const scheduled = game.frames.length;
  runGravityFrame(game);
  assert.notEqual(game.run('current'), falling);
  assert.equal(game.run('gameOver'), false);
  assert.equal(game.frames.length, scheduled + 1);
});
