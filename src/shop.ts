// src/shop.ts
import type { DieKind, Modifier } from './types.ts';
import type { Rng } from './rng.ts';
import { defaultRng, pick } from './rng.ts';
import { SPECIAL_DICE } from './dice.ts';
import {
    AddModifier,
    MultiplyModifier,
    NextAddModifier,
    GlobalMultiplyModifier,
    StackAddModifier,
    IfEvenNextMultiply,
    IfHighNextAdd,
    IfMaxNextMultiply
} from './modifiers.ts';

export type ShopItem =
    | { kind: 'modifier'; key: OfferKey; modifier: Modifier; name: string; description: string; price: number }
    | { kind: 'faceUpgrade'; key: 'faceUpgrade'; amount: number; name: string; description: string; price: number }
    | { kind: 'die'; key: DieKind; dieKind: DieKind; name: string; description: string; price: number };

export type ModifierKey = 'add' | 'multiply' | 'next' | 'global' | 'stack' | 'ifEven' | 'ifHigh' | 'ifMax';
export type OfferKey = ModifierKey | 'faceUpgrade';

interface ModifierOffer {
    key: ModifierKey;
    create(level: number): Modifier;
    price(level: number): number;
}

export const MODIFIER_OFFERS: readonly ModifierOffer[] = [
    { key: 'add', create: level => new AddModifier(Math.ceil(level / 2) + 1), price: level => 5 + level },
    { key: 'next', create: () => new NextAddModifier(3), price: level => 9 + level },
    { key: 'ifHigh', create: () => new IfHighNextAdd(4, 3), price: level => 9 + level },
    { key: 'ifEven', create: () => new IfEvenNextMultiply(2), price: level => 11 + level },
    { key: 'stack', create: () => new StackAddModifier(1), price: level => 13 + level },
    { key: 'multiply', create: () => new MultiplyModifier(2), price: level => 14 + level },
    { key: 'ifMax', create: () => new IfMaxNextMultiply(3), price: level => 14 + level },
    { key: 'global', create: () => new GlobalMultiplyModifier(1.5), price: level => 18 + level }
];

export const OFFER_KEYS: readonly OfferKey[] = [...MODIFIER_OFFERS.map(o => o.key), 'faceUpgrade'];

export function faceUpgradePrice(level: number): number {
    return 6 + level;
}

// Refresh cost: 3, 5, 8, 12, then +5 per further refresh.
export function refreshCost(refreshCount: number): number {
    const table = [3, 5, 8, 12];
    if (refreshCount < table.length) return table[refreshCount];
    return 12 + 5 * (refreshCount - (table.length - 1));
}

export class Shop {
    private rng: Rng;

    constructor(rng: Rng = defaultRng) {
        this.rng = rng;
    }

    setRng(rng: Rng): void {
        this.rng = rng;
    }

    generateItems(level: number): ShopItem[] {
        const items: ShopItem[] = [
            this.createOffer(pick(this.rng, OFFER_KEYS), level),
            this.createOffer(pick(this.rng, OFFER_KEYS), level)
        ];
        if (this.rng() >= 0.5) {
            items.push(this.createDieOffer(pick(this.rng, SPECIAL_DICE).kind, level));
        }
        return items;
    }

    createOffer(key: OfferKey, level: number): ShopItem {
        if (key === 'faceUpgrade') {
            return {
                kind: 'faceUpgrade',
                key,
                amount: 1,
                name: 'Face Upgrade +1',
                description: 'Permanently raise one face of a die by 1',
                price: faceUpgradePrice(level)
            };
        }
        const offer = MODIFIER_OFFERS.find(o => o.key === key);
        if (!offer) throw new Error(`Unknown offer: ${key}`);
        const modifier = offer.create(level);
        return { kind: 'modifier', key, modifier, name: modifier.name, description: modifier.description, price: offer.price(level) };
    }

    createDieOffer(dieKind: DieKind, level: number): ShopItem {
        const entry = SPECIAL_DICE.find(e => e.kind === dieKind);
        if (!entry) throw new Error(`Unknown special die: ${dieKind}`);
        return { kind: 'die', key: dieKind, dieKind, name: entry.name, description: entry.description, price: entry.basePrice + level };
    }
}
