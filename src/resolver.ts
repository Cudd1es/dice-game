// src/resolver.ts
import type { Die, ChainState, ResolutionStep, AppliedEffect, Modifier } from './types.ts';
import { CopyDie } from './dice.ts';

export interface ResolutionResult {
    totalScore: number;
    steps: ResolutionStep[];
}

export interface ResolveOptions {
    // Boss rule: the die (or tied dice) with the highest rolled value scores from 0.
    // Copy Die is excluded from the comparison.
    maxZero?: boolean;
}

export function createChainState(): ChainState {
    return {
        nextBonus: 0,
        nextMultiplier: 1,
        globalMultiplier: 1,
        stackBonus: 0,
        stackIncrement: 0,
        pendingConditions: []
    };
}

// Ids of the dice affected by the max-zero boss rule.
export function findMaxZeroTargets(dice: Die[]): Set<string> {
    const candidates = dice.filter(d => !(d instanceof CopyDie));
    if (candidates.length === 0) return new Set();
    const max = Math.max(...candidates.map(d => d.getCurrentValue()));
    return new Set(candidates.filter(d => d.getCurrentValue() === max).map(d => d.id));
}

const PROPAGATING_TYPES = new Set(['next', 'global', 'stack', 'conditional']);

export class ChainResolver {
    resolve(arrangedDice: Die[], options: ResolveOptions = {}): ResolutionResult {
        const chainState = createChainState();
        const zeroTargets = options.maxZero ? findMaxZeroTargets(arrangedDice) : new Set<string>();

        let totalScore = 0;
        const steps: ResolutionStep[] = [];
        let previousFinalValue: number | null = null;

        for (let i = 0; i < arrangedDice.length; i++) {
            const die = arrangedDice[i];

            if (die instanceof CopyDie) {
                die.setCopiedValue(previousFinalValue);
            }

            const originalValue = die.getCurrentValue();
            let value = originalValue;
            const appliedEffects: AppliedEffect[] = [];
            const record = (source: string, before: number, after: number) => {
                appliedEffects.push({ source, valueBefore: before, valueAfter: after });
            };

            if (zeroTargets.has(die.id)) {
                record('Boss: highest roll scores 0', value, 0);
                value = 0;
            }

            // Conditions registered by the previous die, checked against this die's rolled value.
            for (const condition of chainState.pendingConditions) {
                if (condition.test(die, originalValue)) {
                    chainState.nextBonus += condition.bonus;
                    chainState.nextMultiplier *= condition.multiplier;
                }
            }
            chainState.pendingConditions = [];

            if (chainState.nextBonus !== 0) {
                const before = value;
                value += chainState.nextBonus;
                record(`Chain: +${chainState.nextBonus}`, before, value);
                chainState.nextBonus = 0;
            }

            if (chainState.nextMultiplier !== 1) {
                const before = value;
                value = Math.floor(value * chainState.nextMultiplier);
                record(`Chain: x${chainState.nextMultiplier}`, before, value);
                chainState.nextMultiplier = 1;
            }

            if (chainState.globalMultiplier !== 1) {
                const before = value;
                value = Math.floor(value * chainState.globalMultiplier);
                record(`Global: x${chainState.globalMultiplier}`, before, value);
            }

            if (chainState.stackBonus > 0) {
                const before = value;
                value += chainState.stackBonus;
                record(`Stack: +${chainState.stackBonus}`, before, value);
            }

            const applyAll = (mods: Modifier[], label: string) => {
                for (const mod of mods) {
                    const before = value;
                    value = mod.apply({ currentValue: value, dieIndex: i, allDice: arrangedDice, chainState });
                    if (value !== before || PROPAGATING_TYPES.has(mod.type)) {
                        record(`${label}: ${mod.name}`, before, value);
                    }
                }
            };
            applyAll(die.modifiers, 'Die Mod');
            applyAll(die.getCurrentFace().modifiers, 'Face Mod');

            // Stack grows after this die's modifiers may have raised the increment.
            chainState.stackBonus += chainState.stackIncrement;

            steps.push({ dieId: die.id, dieName: die.name, originalValue, appliedEffects, finalValue: value });
            previousFinalValue = value;
            totalScore += value;
        }

        return { totalScore, steps };
    }
}
