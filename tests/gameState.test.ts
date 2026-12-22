import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    GameState, targetScore, normalTarget, computeReward, isBossLevel,
    MAX_DICE, REROLLS_PER_LEVEL, STARTING_GOLD
} from '../src/gameState.ts';
import { Shop } from '../src/shop.ts';
import { createDie } from '../src/dice.ts';
import { mulberry32 } from '../src/rng.ts';
import { setValue, sequenceRng } from './helpers.ts';

function rolledState(values: number[] = [6, 6, 6]): GameState {
    const state = new GameState(mulberry32(1));
    state.rollAllDice();
    state.dice.forEach((d, i) => setValue(d, values[i]));
    return state;
}

function winLevel(state: GameState): void {
    state.rollAllDice();
    state.dice.forEach(d => setValue(d, 6));
    state.dice.forEach(d => state.arrangeDie(d));
    state.resolve();
    state.finishLevel();
}

test('target curve: 8, 10, 13, 15, then boss at 5', () => {
    assert.deepEqual([1, 2, 3, 4, 6, 7].map(normalTarget), [8, 10, 13, 15, 20, 23]);
    assert.equal(normalTarget(5), 18);
    assert.equal(targetScore(5), 18, 'boss levels use the normal target; the rule is the challenge');
    assert.equal(targetScore(10), normalTarget(10));
    assert.ok(isBossLevel(5) && isBossLevel(10) && !isBossLevel(4));
});

test('reward = 10 + floor(over/4) + rerolls left + boss bonus', () => {
    assert.deepEqual(computeReward(17, 8, 2, false), { base: 10, overscore: 2, rerolls: 2, boss: 0, total: 14 });
    assert.equal(computeReward(23, 23, 0, true).total, 15);
});

test('new game starts at level 1 with 3 dice and 2 rerolls', () => {
    const s = new GameState(mulberry32(1));
    assert.equal(s.level, 1);
    assert.equal(s.gold, STARTING_GOLD);
    assert.equal(s.dice.length, 3);
    assert.equal(s.rerollsLeft, REROLLS_PER_LEVEL);
    assert.equal(s.phase, 'rolling');
});

test('cannot resolve before all dice are arranged or twice', () => {
    const s = rolledState();
    assert.equal(s.resolve(), null);
    s.dice.forEach(d => s.arrangeDie(d));
    assert.ok(s.resolve());
    assert.equal(s.resolve(), null, 'second resolve is rejected');
    assert.equal(s.unarrangeDie(s.dice[0]), false, 'arrangement is locked while resolving');
    assert.equal(s.arrangeDie(s.dice[0]), false);
});

test('winning pays once, advances the level and opens the shop', () => {
    const s = rolledState([6, 6, 6]);
    s.dice.forEach(d => s.arrangeDie(d));
    s.resolve();
    const outcome = s.finishLevel();
    assert.ok(outcome?.won);
    assert.equal(s.gold, STARTING_GOLD + outcome!.reward!.total);
    assert.equal(s.level, 2);
    assert.equal(s.phase, 'shop');
    assert.equal(s.finishLevel(), null, 'cannot collect twice');
});

test('losing ends the run', () => {
    const s = rolledState([1, 1, 1]);
    s.dice.forEach(d => s.arrangeDie(d));
    s.resolve();
    assert.equal(s.finishLevel()?.won, false);
    assert.equal(s.phase, 'gameover');
});

test('leaving the shop clears the board and requires a new roll', () => {
    const s = new GameState(mulberry32(3));
    winLevel(s);
    assert.ok(s.endShop());
    assert.equal(s.phase, 'rolling');
    assert.deepEqual(s.arrangedDice, []);
    assert.equal(s.currentScore, 0);
    assert.equal(s.resolve(), null, 'cannot reuse the old arrangement');
});

test('reroll rerolls only selected tray dice and uses one charge', () => {
    const s = rolledState([1, 1, 1]);
    const [a, b, c] = s.dice;
    s.arrangeDie(c);
    assert.equal(s.reroll([c]), false, 'arranged dice cannot be rerolled');
    assert.equal(s.reroll([]), false, 'empty selection is rejected');
    assert.equal(s.reroll([a, a]), false, 'duplicates are rejected');
    assert.equal(s.rerollsLeft, 2);
    s.setRng(sequenceRng([0.99]));
    assert.ok(s.reroll([a, b]));
    assert.equal(a.getCurrentValue(), 6, 'selected dice are actually rerolled');
    assert.equal(b.getCurrentValue(), 6);
    assert.equal(s.rerollsLeft, 1);
    assert.equal(c.getCurrentValue(), 1, 'unselected die is unchanged');
    assert.ok(s.reroll([a]));
    assert.equal(s.reroll([a]), false, 'no rerolls left');
});

test('Copy Die cannot be rerolled', () => {
    const s = new GameState(mulberry32(1));
    const copy = createDie('copy');
    s.dice.push(copy);
    s.rollAllDice();
    assert.equal(s.reroll([copy]), false);
});

test('unused rerolls are paid on a win', () => {
    const s = rolledState([6, 6, 6]);
    s.reroll([s.dice[0]]);
    setValue(s.dice[0], 6);
    s.dice.forEach(d => s.arrangeDie(d));
    s.resolve();
    assert.equal(s.finishLevel()?.reward?.rerolls, 1);
});

test('boss level fixes a rule on entry; no-reroll gives 0 rerolls', () => {
    const s = new GameState(mulberry32(1));
    s.level = 5;
    s.startLevel('no-reroll');
    assert.equal(s.bossRule, 'no-reroll');
    assert.equal(s.rerollsLeft, 0);
    assert.equal(s.getTargetScore(), 18);
    s.level = 6;
    s.startLevel();
    assert.equal(s.bossRule, null);
    s.level = 10;
    s.startLevel();
    assert.ok(s.bossRule === 'no-reroll' || s.bossRule === 'max-zero');
});

test('max-zero boss rule applies during resolve and boss win pays the bonus', () => {
    const s = new GameState(mulberry32(1));
    s.dice.push(createDie('standard'), createDie('standard'));
    s.level = 5;
    s.startLevel('max-zero');
    s.rollAllDice();
    [6, 6, 5, 5, 5].forEach((v, i) => setValue(s.dice[i], v));
    s.dice.forEach(d => s.arrangeDie(d));
    assert.equal(s.resolve()?.totalScore, 15);
    s.currentScore = 18; // force the win to check the reward
    assert.equal(s.finishLevel()?.reward?.boss, 5);
});

test('buying: needs gold, a valid target, and respects the dice limit', () => {
    const s = new GameState(mulberry32(1));
    winLevel(s);
    const shop = new Shop(mulberry32(2));
    s.gold = 1000;

    const mod = shop.createOffer('add', 1);
    const goldBefore = s.gold;
    assert.equal(s.buyItem(mod, null).ok, false);
    assert.equal(s.buyItem(mod, 'missing-id').ok, false);
    assert.equal(s.gold, goldBefore, 'failed buys cost nothing');
    assert.ok(s.buyItem(mod, s.dice[0].id).ok);
    assert.equal(s.dice[0].modifiers.length, 1);
    assert.equal(s.gold, goldBefore - mod.price);

    s.gold = 0;
    assert.equal(s.buyItem(shop.createOffer('add', 1), s.dice[0].id).ok, false);

    s.gold = 1000;
    while (s.dice.length < MAX_DICE) assert.ok(s.buyItem(shop.createDieOffer('quad', 1)).ok);
    const atCap = s.gold;
    assert.equal(s.buyItem(shop.createDieOffer('quad', 1)).ok, false);
    assert.equal(s.gold, atCap);
});

test('face upgrade raises one face and refuses Copy Die', () => {
    const s = new GameState(mulberry32(1));
    winLevel(s);
    s.gold = 1000;
    const shop = new Shop();
    const upgrade = shop.createOffer('faceUpgrade', 1);
    const die = s.dice[0];
    const before = s.gold;
    assert.equal(s.buyItem(upgrade, die.id, null).ok, false, 'face required');
    assert.equal(s.buyItem(upgrade, die.id, 0.5).ok, false, 'face index must be an integer');
    assert.equal(s.buyItem(upgrade, die.id, 6).ok, false, 'face index out of range');
    assert.equal(s.gold, before);
    assert.ok(s.buyItem(upgrade, die.id, 5).ok);
    assert.equal(die.faces[5].getValue(), 7);

    s.buyItem(shop.createDieOffer('copy', 1));
    const copy = s.dice.find(d => d.kind === 'copy')!;
    const gold = s.gold;
    assert.equal(s.buyItem(upgrade, copy.id, 0).ok, false);
    assert.equal(s.gold, gold);
});

test('refresh charges the escalating cost only in the shop', () => {
    const s = new GameState(mulberry32(1));
    assert.equal(s.payRefresh(), false);
    winLevel(s);
    s.gold = 100;
    s.payRefresh();
    s.payRefresh();
    assert.equal(s.gold, 100 - 3 - 5);
    assert.equal(s.getRefreshCost(), 8);
});

test('addDie respects the cap and rolls with the injected rng on the board', () => {
    const s = new GameState(mulberry32(1));
    s.rollAllDice();
    s.setRng(sequenceRng([0.1, 0.9]));
    const double = createDie('double');
    assert.ok(s.addDie(double));
    assert.equal(double.getCurrentValue(), 6, 'both samples come from the injected rng');
    while (s.dice.length < MAX_DICE) s.addDie(createDie('standard'));
    assert.equal(s.addDie(createDie('standard')), false);
});
