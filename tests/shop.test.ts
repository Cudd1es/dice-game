import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shop, OFFER_KEYS, refreshCost } from '../src/shop.ts';
import { mulberry32 } from '../src/rng.ts';
import { SPECIAL_DICE } from '../src/dice.ts';

test('refresh cost follows 3, 5, 8, 12, then +5', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(refreshCost), [3, 5, 8, 12, 17, 22]);
});

test('same seed generates the same shop', () => {
    const names = (seed: number) => new Shop(mulberry32(seed)).generateItems(3).map(i => `${i.name}:${i.price}`);
    assert.deepEqual(names(7), names(7));
});

test('shop offers two upgrades and at most one special die', () => {
    const shop = new Shop(mulberry32(1));
    for (let i = 0; i < 50; i++) {
        const items = shop.generateItems(2);
        assert.ok(items.length === 2 || items.length === 3);
        assert.ok(items.slice(0, 2).every(it => it.kind !== 'die'));
        if (items.length === 3) assert.equal(items[2].kind, 'die');
    }
});

test('every offer can be created with prices in the agreed ranges at level 1', () => {
    const shop = new Shop();
    const ranges: Record<string, [number, number]> = {
        add: [5, 10], next: [9, 14], ifHigh: [9, 14], ifEven: [9, 14], stack: [9, 16],
        multiply: [14, 16], ifMax: [14, 16], global: [18, 22], faceUpgrade: [5, 10]
    };
    for (const key of OFFER_KEYS) {
        const item = shop.createOffer(key, 1);
        const [lo, hi] = ranges[key];
        assert.ok(item.price >= lo && item.price <= hi, `${key} price ${item.price}`);
    }
    for (const entry of SPECIAL_DICE) {
        const item = shop.createDieOffer(entry.kind, 0);
        assert.ok(item.price >= 14 && item.price <= 20, `${entry.kind} price ${item.price}`);
    }
});

test('prices rise with level', () => {
    const shop = new Shop();
    assert.ok(shop.createOffer('global', 5).price > shop.createOffer('global', 1).price);
});
