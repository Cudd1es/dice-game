import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChainResolver, findMaxZeroTargets } from '../src/resolver.ts';
import { ChainDie, CopyDie, DieImpl } from '../src/dice.ts';
import {
    AddModifier, MultiplyModifier, NextAddModifier, GlobalMultiplyModifier,
    StackAddModifier, IfEvenNextMultiply, IfHighNextAdd, IfMaxNextMultiply
} from '../src/modifiers.ts';
import { fixedDie, setValue } from './helpers.ts';

const resolver = new ChainResolver();
const finals = (dice: ReturnType<typeof fixedDie>[], maxZero = false) =>
    resolver.resolve(dice, { maxZero }).steps.map(s => s.finalValue);

test('plain dice sum their values', () => {
    const r = resolver.resolve([fixedDie(1), fixedDie(4), fixedDie(6)]);
    assert.equal(r.totalScore, 11);
});

test('AddModifier and MultiplyModifier only affect their own die', () => {
    const a = fixedDie(3); a.modifiers.push(new AddModifier(2));
    const m = fixedDie(4); m.modifiers.push(new MultiplyModifier(2));
    assert.deepEqual(finals([a, m, fixedDie(5)]), [5, 8, 5]);
});

test('design example [Next+2][All x2][6] gives the third die 12', () => {
    const first = fixedDie(1); first.modifiers.push(new NextAddModifier(2));
    const second = fixedDie(1); second.modifiers.push(new GlobalMultiplyModifier(2));
    // second: 1 + 2 = 3; third: 6 x 2 = 12
    assert.deepEqual(finals([first, second, fixedDie(6)]), [1, 3, 12]);
});

test('Next+N only affects the next die', () => {
    const d = fixedDie(2); d.modifiers.push(new NextAddModifier(3));
    assert.deepEqual(finals([d, fixedDie(2), fixedDie(2)]), [2, 5, 2]);
});

test('global multiplier applies to all later dice and floors', () => {
    const d = fixedDie(2); d.modifiers.push(new GlobalMultiplyModifier(1.5));
    assert.deepEqual(finals([d, fixedDie(3), fixedDie(5)]), [2, 4, 7]);
});

test('stack bonus grows +1, +2, +3 for later dice', () => {
    const d = fixedDie(1); d.modifiers.push(new StackAddModifier(1));
    assert.deepEqual(finals([d, fixedDie(1), fixedDie(1), fixedDie(1)]), [1, 2, 3, 4]);
});

test('IfEvenNextMultiply triggers only on an even next die', () => {
    const a = fixedDie(1); a.modifiers.push(new IfEvenNextMultiply(2));
    assert.deepEqual(finals([a, fixedDie(4)]), [1, 8]);
    const b = fixedDie(1); b.modifiers.push(new IfEvenNextMultiply(2));
    assert.deepEqual(finals([b, fixedDie(3)]), [1, 3]);
});

test('IfHighNextAdd triggers at the threshold', () => {
    const a = fixedDie(1); a.modifiers.push(new IfHighNextAdd(4, 3));
    assert.deepEqual(finals([a, fixedDie(4)]), [1, 7]);
    const b = fixedDie(1); b.modifiers.push(new IfHighNextAdd(4, 3));
    assert.deepEqual(finals([b, fixedDie(3)]), [1, 3]);
});

test('IfMaxNextMultiply uses the next die\'s own highest face', () => {
    const a = fixedDie(1); a.modifiers.push(new IfMaxNextMultiply(3));
    assert.deepEqual(finals([a, fixedDie(6)]), [1, 18]);

    const quad = new DieImpl('quad', 'Quad Die', [4, 4, 4, 4, 4, 4]);
    const b = fixedDie(1); b.modifiers.push(new IfMaxNextMultiply(3));
    assert.deepEqual(finals([b, quad]), [1, 12]);

    const upgraded = fixedDie(6);
    upgraded.faces[2].baseValue = 7; // a face upgraded above 6
    const c = fixedDie(1); c.modifiers.push(new IfMaxNextMultiply(3));
    assert.deepEqual(finals([c, upgraded]), [1, 6], 'a 6 is no longer the max');
    setValue(upgraded, 7);
    const d = fixedDie(1); d.modifiers.push(new IfMaxNextMultiply(3));
    assert.deepEqual(finals([d, upgraded]), [1, 21]);
});

test('IfMaxNextMultiply never triggers on a Copy Die', () => {
    const a = fixedDie(6); a.modifiers.push(new IfMaxNextMultiply(3));
    assert.deepEqual(finals([a, new CopyDie()]), [6, 6]);
});

test('conditions are checked against the Copy Die value of this resolution, not a stale one', () => {
    const copy = new CopyDie();
    copy.setCopiedValue(3); // stale value from an earlier resolution
    const four = fixedDie(4); four.modifiers.push(new IfEvenNextMultiply(3));
    // Copy copies 4 (even) -> x3 = 12
    assert.deepEqual(finals([four, copy]), [4, 12]);
});

test('Copy Die placed first counts as 1, otherwise copies the previous final value', () => {
    assert.deepEqual(finals([new CopyDie(), fixedDie(5)]), [1, 5]);
    const boosted = fixedDie(5); boosted.modifiers.push(new AddModifier(3));
    assert.deepEqual(finals([boosted, new CopyDie()]), [8, 8]);
});

test('Chain Die passes +2 to the next die', () => {
    const chain = new ChainDie(); setValue(chain, 3);
    assert.deepEqual(finals([chain, fixedDie(2)]), [3, 4]);
});

test('multiple pending conditions are all consumed by the next die', () => {
    const a = fixedDie(1);
    a.modifiers.push(new IfEvenNextMultiply(2), new IfHighNextAdd(4, 3));
    // 6: +3 then x2 = 18; third die unaffected
    assert.deepEqual(finals([a, fixedDie(6), fixedDie(6)]), [1, 18, 6]);
});

test('face-level modifiers only apply on their face', () => {
    const d = fixedDie(2);
    d.faces[1].modifiers.push(new AddModifier(10)); // face value 2
    assert.deepEqual(finals([d]), [12]);
    setValue(d, 3);
    assert.deepEqual(finals([d]), [3]);
});

test('max-zero boss rule zeroes the highest die and all ties, ignoring Copy Die', () => {
    const dice = [fixedDie(6), fixedDie(6), fixedDie(3)];
    assert.deepEqual(finals(dice, true), [0, 0, 3]);
    const copy = new CopyDie();
    const targets = findMaxZeroTargets([fixedDie(5), copy, fixedDie(2)]);
    assert.equal(targets.size, 1);
    assert.ok(!targets.has(copy.id));
});

test('max-zero keeps the zeroed die\'s modifiers and Copy copies its final value', () => {
    const top = fixedDie(6); top.modifiers.push(new NextAddModifier(2), new AddModifier(1));
    const copy = new CopyDie();
    // top: 0 + 1 = 1; copy copies 1 and gets +2 = 3; last 2 stays 2
    assert.deepEqual(finals([top, copy, fixedDie(2)], true), [1, 3, 2]);
});
