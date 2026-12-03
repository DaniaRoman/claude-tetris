# Feature: next-queue-swap

Locator: `odd/tasks/next-queue-swap.md` · Branch: `rechargeable-skills` · Base boundary: `ddcf28f`

## Objective

Preview the next 5 pieces and let the player pick which one comes next.

## Problem / Why

The game previews only one piece, so the player cannot plan ahead or reorder.

## Scope (authorized)

- Show 5 upcoming pieces.
- Keys `2`-`5` swap that queue position with position 1. The falling piece never changes.
- One swap per falling piece; recharges on the next spawn.
- Fix: gravity game over keeps the loop running (approved in plan).

Out of scope: push, PR, merge.

## Constraints

- Vanilla JS, no dependencies, runs from `file://` (classic scripts).
- Panel stays about as tall as the board (628px).
- Conventional commits, no AI attribution.
- TDD: on (source: user global instructions "Strict TDD Mode: enabled"). Runner: `node --test` (Node 24), no `package.json`.

## Tasks

Route: delegated direct, one writer (trigger: 2+ non-trivial files).

- [x] T1 `queue.js` pure logic + `test/queue.test.js`. Commit `93ff1f2`
- [x] T2 UI and wiring (`game.js`, `index.html`, `style.css`, `README.md`) + `test/game.test.js`. Commit `6571063`
- [x] T3 Stop game loop after gravity game over + test. Commit `f35fe4f`

## Acceptance criteria

- `node --test` passes.
- 5 pieces visible; I and O not clipped; no console errors from `file://`.
- Swap exchanges positions only, once per falling piece; ignored when paused, game over or key repeat.
- Restart gives a new queue with the swap ready.

## Delivery

Strategy: `ask-on-risk`. Forecast about 350 lines; actual 574 (538 added, 36 deleted; 329 additions are tests). Over the ~400 budget: ask for chain strategy before any PR.

## Evidence

- `node --test`: 30 pass, 0 fail (writer, re-run by parent). RED observed before GREEN per writer report; "swaps ignored after game over" and the non-ending-lock guard passed on first run.
- Headless Edge on `file://` (writer): 5 pieces visible, panel 604px vs board 628px, `Digit3` swap ok, no console errors.
- Review: tier medium, consent granted, lens reliability, approved and acknowledged (lineage `review-d411bddc229403e5`, range `ddcf28f..f35fe4f`). Reviewed boundary: `f35fe4f`. Assessed once on the 3-commit range, not per commit.
- Follow-up (non-blocking R3-001): `swapPositionFromKey` (`queue.js:32`) does not filter `shiftKey`.

## Pending

- Manual play, physical numpad, other browsers: not verified.
- `odd/` is untracked.

## Next step

User tries the game; push/PR is the user's decision.
