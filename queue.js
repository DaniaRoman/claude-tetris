'use strict';

// Upcoming-pieces queue: pieces[0] is the next one to spawn.
// Pure logic, no DOM. Wrapped in an IIFE so classic scripts do not share names.
(function () {
  const QUEUE_SIZE = 5;

  function createQueue(makePiece) {
    return { pieces: Array.from({ length: QUEUE_SIZE }, () => makePiece()), swapUsed: false };
  }

  // Removes and returns the next piece, refills the tail and recharges the swap
  function takeNext(queue, makePiece) {
    const head = queue.pieces.shift();
    queue.pieces.push(makePiece());
    queue.swapUsed = false;
    return head;
  }

  // Exchanges a 1-based position (2..5) with the next piece, once per charge
  function swapWithNext(queue, position) {
    const valid = Number.isInteger(position) && position >= 2 && position <= QUEUE_SIZE;
    if (queue.swapUsed || !valid) return false;
    const { pieces } = queue;
    [pieces[0], pieces[position - 1]] = [pieces[position - 1], pieces[0]];
    queue.swapUsed = true;
    return true;
  }

  // Queue position requested by a keyboard event, or null when it is not a swap
  function swapPositionFromKey(event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return null;
    const match = /^(?:Digit|Numpad)([2-5])$/.exec(event.code);
    return match ? Number(match[1]) : null;
  }

  const api = { createQueue, takeNext, swapWithNext, swapPositionFromKey };
  // CommonJS under node --test, global in the browser (works from file://)
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.PieceQueue = api;
})();
