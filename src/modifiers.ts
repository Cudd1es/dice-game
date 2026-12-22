// src/modifiers.ts
import type { Die, Modifier, ModifierContext } from './types.ts';

// Highest face value of a die, or null if the die has no natural maximum (Copy Die).
export function maxFaceValue(die: Die): number | null {
    if (die.kind === 'copy') return null;
    return Math.max(...die.faces.map(f => f.getValue()));
}

export class AddModifier implements Modifier {
    type = 'add' as const;
    name: string;
    description: string;
    amount: number;

    constructor(amount: number) {
        this.amount = amount;
        this.name = `+${amount}`;
        this.description = `Add ${amount} to this die`;
    }

    apply(context: ModifierContext): number {
        return context.currentValue + this.amount;
    }
}

export class MultiplyModifier implements Modifier {
    type = 'multiply' as const;
    name: string;
    description: string;
    factor: number;

    constructor(factor: number) {
        this.factor = factor;
        this.name = `x${factor}`;
        this.description = `Multiply this die by ${factor}`;
    }

    apply(context: ModifierContext): number {
        return Math.floor(context.currentValue * this.factor);
    }
}

export class NextAddModifier implements Modifier {
    type = 'next' as const;
    name: string;
    description: string;
    amount: number;

    constructor(amount: number) {
        this.amount = amount;
        this.name = `Next+${amount}`;
        this.description = `Add ${amount} to the NEXT die`;
    }

    apply(context: ModifierContext): number {
        context.chainState.nextBonus += this.amount;
        return context.currentValue;
    }
}

export class GlobalMultiplyModifier implements Modifier {
    type = 'global' as const;
    name: string;
    description: string;
    factor: number;

    constructor(factor: number) {
        this.factor = factor;
        this.name = `All x${factor}`;
        this.description = `Multiply ALL subsequent dice by ${factor}`;
    }

    apply(context: ModifierContext): number {
        context.chainState.globalMultiplier *= this.factor;
        return context.currentValue;
    }
}

// Each die after this one gets an increasing bonus (+1, +2, +3 ...).
export class StackAddModifier implements Modifier {
    type = 'stack' as const;
    name: string;
    description: string;
    increment: number;

    constructor(increment: number) {
        this.increment = increment;
        this.name = `Stack+${increment}`;
        this.description = `Each later die gets +${increment} more than the last (+1, +2, +3...)`;
    }

    apply(context: ModifierContext): number {
        context.chainState.stackIncrement += this.increment;
        return context.currentValue;
    }
}

// Conditional modifiers register a condition that is checked against the NEXT die's
// rolled value when that die resolves (so Copy Die values are known by then).
export class IfEvenNextMultiply implements Modifier {
    type = 'conditional' as const;
    name: string;
    description: string;
    factor: number;

    constructor(factor: number = 2) {
        this.factor = factor;
        this.name = `Next Even->x${factor}`;
        this.description = `If the NEXT die rolled an even value, it gets x${factor}`;
    }

    apply(context: ModifierContext): number {
        context.chainState.pendingConditions.push({
            source: this.name,
            test: (_die, raw) => raw % 2 === 0,
            bonus: 0,
            multiplier: this.factor
        });
        return context.currentValue;
    }
}

export class IfHighNextAdd implements Modifier {
    type = 'conditional' as const;
    name: string;
    description: string;
    threshold: number;
    bonus: number;

    constructor(threshold: number = 4, bonus: number = 3) {
        this.threshold = threshold;
        this.bonus = bonus;
        this.name = `Next>=${threshold}->+${bonus}`;
        this.description = `If the NEXT die rolled ${threshold} or more, it gets +${bonus}`;
    }

    apply(context: ModifierContext): number {
        context.chainState.pendingConditions.push({
            source: this.name,
            test: (_die, raw) => raw >= this.threshold,
            bonus: this.bonus,
            multiplier: 1
        });
        return context.currentValue;
    }
}

export class IfMaxNextMultiply implements Modifier {
    type = 'conditional' as const;
    name: string;
    description: string;
    factor: number;

    constructor(factor: number = 3) {
        this.factor = factor;
        this.name = `Next Max->x${factor}`;
        this.description = `If the NEXT die rolled its highest face, it gets x${factor} (never for Copy Die)`;
    }

    apply(context: ModifierContext): number {
        context.chainState.pendingConditions.push({
            source: this.name,
            test: (die, raw) => {
                const max = maxFaceValue(die);
                return max !== null && raw === max;
            },
            bonus: 0,
            multiplier: this.factor
        });
        return context.currentValue;
    }
}
