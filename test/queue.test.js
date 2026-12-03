'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PieceQueue = require('../queue.js');

// Deterministic piece factory: pieces are numbered in creation order
function counter() {
  let n = 0;
  return () => ({ id: ++n });
}

const ids = queue => queue.pieces.map(p => p.id);

test('createQueue builds five pieces with the swap ready', () => {
  const queue = PieceQueue.createQueue(counter());
  assert.deepEqual(ids(queue), [1, 2, 3, 4, 5]);
  assert.equal(queue.swapUsed, false);
});

test('takeNext returns the head, shifts the queue and refills it', () => {
  const make = counter();
  const queue = PieceQueue.createQueue(make);
  const head = PieceQueue.takeNext(queue, make);
  assert.equal(head.id, 1);
  assert.deepEqual(ids(queue), [2, 3, 4, 5, 6]);
});

for (const position of [2, 3, 4, 5]) {
  test(`swapWithNext exchanges position ${position} with the next piece`, () => {
    const queue = PieceQueue.createQueue(counter());
    const expected = [1, 2, 3, 4, 5];
    [expected[0], expected[position - 1]] = [expected[position - 1], expected[0]];
    assert.equal(PieceQueue.swapWithNext(queue, position), true);
    assert.deepEqual(ids(queue), expected);
    assert.equal(queue.swapUsed, true);
  });
}

test('a second swap is rejected until the charge recharges', () => {
  const queue = PieceQueue.createQueue(counter());
  PieceQueue.swapWithNext(queue, 3);
  assert.equal(PieceQueue.swapWithNext(queue, 4), false);
  assert.deepEqual(ids(queue), [3, 2, 1, 4, 5]);
});

test('takeNext recharges the swap', () => {
  const make = counter();
  const queue = PieceQueue.createQueue(make);
  PieceQueue.swapWithNext(queue, 2);
  PieceQueue.takeNext(queue, make);
  assert.equal(queue.swapUsed, false);
  assert.equal(PieceQueue.swapWithNext(queue, 5), true);
});

for (const position of [0, 1, 6, 2.5, '2', undefined]) {
  test(`swapWithNext rejects position ${JSON.stringify(position)} and keeps the charge`, () => {
    const queue = PieceQueue.createQueue(counter());
    assert.equal(PieceQueue.swapWithNext(queue, position), false);
    assert.deepEqual(ids(queue), [1, 2, 3, 4, 5]);
    assert.equal(queue.swapUsed, false);
  });
}

const keyEvent = (code, extra = {}) => ({ code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });

test('swapPositionFromKey maps number row and numpad keys 2-5', () => {
  for (const n of [2, 3, 4, 5]) {
    assert.equal(PieceQueue.swapPositionFromKey(keyEvent(`Digit${n}`)), n);
    assert.equal(PieceQueue.swapPositionFromKey(keyEvent(`Numpad${n}`)), n);
  }
});

test('swapPositionFromKey ignores other keys, repeats and modifier shortcuts', () => {
  for (const code of ['Digit0', 'Digit1', 'Digit6', 'Numpad1', 'Numpad6', 'KeyP', 'Space', 'F5']) {
    assert.equal(PieceQueue.swapPositionFromKey(keyEvent(code)), null, code);
  }
  for (const flag of ['repeat', 'ctrlKey', 'metaKey', 'altKey']) {
    assert.equal(PieceQueue.swapPositionFromKey(keyEvent('Digit2', { [flag]: true })), null, flag);
  }
});

test('loads as the PieceQueue browser global when there is no module', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'queue.js'), 'utf8');
  const context = vm.createContext({});
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('PieceQueue.createQueue(() => 0).pieces.length', context), 5);
});
