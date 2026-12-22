// src/types.ts
import type { Rng } from './rng.ts';

// A condition registered by a die that is checked when the NEXT die resolves.
export interface PendingCondition {
    source: string;
    test(nextDie: Die, rawValue: number): boolean;
    bonus: number;
    multiplier: number;
}

export interface ChainState {
    nextBonus: number;
    nextMultiplier: number;
    globalMultiplier: number;
    stackBonus: number;
    stackIncrement: number;
    pendingConditions: PendingCondition[];
}

export interface ModifierContext {
    currentValue: number;
    dieIndex: number;
    allDice: Die[];
    chainState: ChainState;
}

export interface ResolutionStep {
    dieId: string;
    dieName: string;
    originalValue: number;
    appliedEffects: AppliedEffect[];
    finalValue: number;
}

export interface AppliedEffect {
    source: string;
    valueBefore: number;
    valueAfter: number;
}

export type DieKind =
    | 'standard'
    | 'even'
    | 'extreme'
    | 'quad'
    | 'lucky7'
    | 'risky'
    | 'double'
    | 'copy'
    | 'chain';

export interface Die {
    id: string;
    kind: DieKind;
    name: string;
    faces: DieFace[];
    modifiers: Modifier[];
    currentFaceIndex: number;
    hasRolled: boolean;
    getCurrentFace(): DieFace;
    getCurrentValue(): number;
    roll(rng: Rng): DieFace;
}

export interface DieFace {
    baseValue: number;
    modifiers: Modifier[];
    getValue(): number;
}

export type ModifierType = 'add' | 'multiply' | 'next' | 'global' | 'stack' | 'conditional';

export interface Modifier {
    type: ModifierType;
    name: string;
    description: string;
    apply(context: ModifierContext): number;
}

export type GamePhase = 'rolling' | 'arranging' | 'resolving' | 'shop' | 'gameover';

export type BossRule = 'no-reroll' | 'max-zero';
