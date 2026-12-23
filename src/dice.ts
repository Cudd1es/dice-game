// src/dice.ts
import type { Die, DieFace, DieKind, Modifier } from './types.ts';
import type { Rng } from './rng.ts';
import { randomInt } from './rng.ts';
import { NextAddModifier } from './modifiers.ts';

let dieCounter = 0;

export function nextDieId(kind: DieKind): string {
    dieCounter++;
    return `${kind}-${dieCounter}`;
}

export class DieFaceImpl implements DieFace {
    baseValue: number;
    modifiers: Modifier[] = [];

    constructor(baseValue: number) {
        this.baseValue = baseValue;
    }

    getValue(): number {
        return this.baseValue;
    }
}

export class DieImpl implements Die {
    id: string;
    kind: DieKind;
    name: string;
    faces: DieFace[];
    modifiers: Modifier[] = [];
    currentFaceIndex: number = 0;
    hasRolled: boolean = false;

    constructor(kind: DieKind, name: string, faceValues: number[], id: string = nextDieId(kind)) {
        this.id = id;
        this.kind = kind;
        this.name = name;
        this.faces = faceValues.map(v => new DieFaceImpl(v));
    }

    roll(rng: Rng): DieFace {
        this.currentFaceIndex = randomInt(rng, this.faces.length);
        this.hasRolled = true;
        return this.getCurrentFace();
    }

    getCurrentFace(): DieFace {
        return this.faces[this.currentFaceIndex];
    }

    getCurrentValue(): number {
        return this.getCurrentFace().getValue();
    }
}

// Rolls twice and keeps the higher face.
export class DoubleRollDie extends DieImpl {
    constructor(id?: string) {
        super('double', 'Double Roll Die', [1, 2, 3, 4, 5, 6], id);
    }

    roll(rng: Rng): DieFace {
        const first = randomInt(rng, this.faces.length);
        const second = randomInt(rng, this.faces.length);
        this.currentFaceIndex = this.faces[first].getValue() >= this.faces[second].getValue() ? first : second;
        this.hasRolled = true;
        return this.getCurrentFace();
    }
}

// Copies the final value of the previous die in the chain (1 when placed first).
export class CopyDie extends DieImpl {
    copiedValue: number | null = null;

    constructor(id?: string) {
        super('copy', 'Copy Die', [0, 0, 0, 0, 0, 0], id);
    }

    roll(_rng: Rng): DieFace {
        this.copiedValue = null;
        this.hasRolled = true;
        return this.getCurrentFace();
    }

    setCopiedValue(value: number | null): void {
        this.copiedValue = value;
    }

    getCurrentValue(): number {
        return this.copiedValue ?? 1;
    }
}

// Standard faces with a built-in Next+2 modifier.
export class ChainDie extends DieImpl {
    constructor(id?: string) {
        super('chain', 'Chain Die', [1, 2, 3, 4, 5, 6], id);
        this.modifiers.push(new NextAddModifier(2));
    }
}

export function isCopyDie(die: Die): boolean {
    return die.kind === 'copy';
}

export { maxFaceValue } from './modifiers.ts';

export interface DieCatalogEntry {
    kind: DieKind;
    name: string;
    description: string;
    basePrice: number;
    create(): Die;
}

export const SPECIAL_DICE: readonly DieCatalogEntry[] = [
    { kind: 'even', name: 'Even Die', description: 'Faces: 2,2,4,4,6,6', basePrice: 14, create: () => new DieImpl('even', 'Even Die', [2, 2, 4, 4, 6, 6]) },
    { kind: 'extreme', name: 'Extreme Die', description: 'Faces: 1,1,6,6,6,6 (high risk, high reward)', basePrice: 16, create: () => new DieImpl('extreme', 'Extreme Die', [1, 1, 6, 6, 6, 6]) },
    { kind: 'quad', name: 'Quad Die', description: 'All faces are 4 (consistent)', basePrice: 14, create: () => new DieImpl('quad', 'Quad Die', [4, 4, 4, 4, 4, 4]) },
    { kind: 'lucky7', name: 'Lucky 7 Die', description: 'Faces: 1,2,3,4,5,7', basePrice: 15, create: () => new DieImpl('lucky7', 'Lucky 7 Die', [1, 2, 3, 4, 5, 7]) },
    { kind: 'risky', name: 'Risky Die', description: 'Faces: -2,0,4,6,8,10', basePrice: 15, create: () => new DieImpl('risky', 'Risky Die', [-2, 0, 4, 6, 8, 10]) },
    { kind: 'double', name: 'Double Roll Die', description: 'Rolls twice, keeps the higher face', basePrice: 20, create: () => new DoubleRollDie() },
    { kind: 'copy', name: 'Copy Die', description: 'Copies the final value of the previous die (1 if first)', basePrice: 18, create: () => new CopyDie() },
    { kind: 'chain', name: 'Chain Die', description: 'Standard faces with built-in Next+2', basePrice: 17, create: () => new ChainDie() }
];

export function createStandardDie(): Die {
    return new DieImpl('standard', 'd6', [1, 2, 3, 4, 5, 6]);
}

export function createDie(kind: DieKind): Die {
    if (kind === 'standard') return createStandardDie();
    const entry = SPECIAL_DICE.find(e => e.kind === kind);
    if (!entry) throw new Error(`Unknown die kind: ${kind}`);
    return entry.create();
}
