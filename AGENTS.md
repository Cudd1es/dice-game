# AGENTS.md

Project rules for AI agents working in this repo. The company handbook (`~/.claude/CLAUDE.md`) still applies; this file wins on conflict.

## Project

Browser dice roguelike (Vite + TypeScript, no framework). Design: `docs/design.md`. Plans: `docs/superpowers/plans/`. Team artifacts: `docs/team/<topic>/`.

## Layout

- Pure game logic (no DOM, unit tested): `src/rng.ts`, `src/types.ts`, `src/dice.ts`, `src/modifiers.ts`, `src/resolver.ts`, `src/shop.ts`, `src/gameState.ts`.
- DOM/UI: `src/game.ts` (controller + `window.game` debug helpers), `src/ui/*.ts`, `src/style.css`, `index.html`.
- Tests: `tests/*.test.ts`, run with Node's built-in test runner (native TypeScript type stripping).

## Rules

- Keep rules and numbers in the logic layer; the UI only calls `GameState` methods and renders.
- All randomness goes through an injected `Rng` (`src/rng.ts`). Never call `Math.random()` directly in logic code.
- Relative imports use the `.ts` suffix; type-only imports use `import type` (required by Node type stripping).
- No new npm dependencies without the boss's approval.
- `node_modules/`, `dist/`, `.DS_Store` are never committed.

## Done criteria

1. `npm run build` passes (tsc + vite build).
2. `npm test` passes. Requires Node >= 23.6 (developed on Node 26). The Docker image (Node 18) only builds, it does not run tests.
3. Rule or number changes come with unit tests and an update to `docs/design.md`.
4. UI changes are checked in a browser with no console errors.

## Running

- `npm ci` then `npm run dev` (Vite, default port 5173).
- Debug helpers in the browser console: `game.setSeed(n)`, `game.setLevel(n, 'no-reroll' | 'max-zero')`, `game.setDiceValues([...])`, `game.addSpecialDice(kind)`, `game.openShopWith([keys])`, `game.addGold(n)`, `game.getState()`.
- Shop keys: `add next ifHigh ifEven stack multiply ifMax global faceUpgrade` and die kinds `even extreme quad lucky7 risky double copy chain`.
- There is no persisted user data; the game keeps all state in memory.
