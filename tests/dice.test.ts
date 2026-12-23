import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDie, createStandardDie, DoubleRollDie, CopyDie, SPECIAL_DICE } from '../src/dice.ts';
import { mulberry32 } from '../src/rng.ts';
import { sequenceRng } from './helpers.ts';

test('die ids are unique and carry kind and name', () => {
    const a = createStandardDie();
    const b = createStandardDie();
    assert.notEqual(a.id, b.id);
    assert.equal(a.kind, 'standard');
    for (const entry of SPECIAL_DICE) {
        const die = createDie(entry.kind);
        assert.equal(die.kind, entry.kind);
        assert.equal(die.name, entry.name);
    }
});

test('special dice have the documented faces', () => {
    const faces = (kind: Parameters<typeof createDie>[0]) => createDie(kind).faces.map(f => f.getValue());
    assert.deepEqual(faces('even'), [2, 2, 4, 4, 6, 6]);
    assert.deepEqual(faces('extreme'), [1, 1, 6, 6, 6, 6]);
    assert.deepEqual(faces('quad'), [4, 4, 4, 4, 4, 4]);
    assert.deepEqual(faces('lucky7'), [1, 2, 3, 4, 5, 7]);
    assert.deepEqual(faces('risky'), [-2, 0, 4, 6, 8, 10]);
    assert.equal(createDie('chain').modifiers[0].name, 'Next+2');
});

test('roll uses the injected rng', () => {
    const die = createStandardDie();
    die.roll(sequenceRng([0.99]));
    assert.equal(die.getCurrentValue(), 6);
    die.roll(sequenceRng([0]));
    assert.equal(die.getCurrentValue(), 1);
    assert.ok(die.hasRolled);
});

test('same seed gives the same rolls', () => {
    const roll = (seed: number) => {
        const rng = mulberry32(seed);
        const die = createStandardDie();
        return Array.from({ length: 10 }, () => die.roll(rng).getValue());
    };
    assert.deepEqual(roll(42), roll(42));
});

test('Double Roll Die samples twice and keeps the higher face', () => {
    const die = new DoubleRollDie();
    die.roll(sequenceRng([0.1, 0.9])); // faces 1 and 6
    assert.equal(die.getCurrentValue(), 6);
    die.roll(sequenceRng([0.7, 0.2])); // faces 5 and 2
    assert.equal(die.getCurrentValue(), 5);
});

test('Copy Die forgets its copied value when rolled', () => {
    const die = new CopyDie();
    die.setCopiedValue(9);
    assert.equal(die.getCurrentValue(), 9);
    die.roll(sequenceRng([0.5]));
    assert.equal(die.copiedValue, null);
});
