// tests/helpers.ts
import type { Die } from '../src/types.ts';
import { DieImpl } from '../src/dice.ts';

// A standard-faced die fixed to show the given value.
export function fixedDie(value: number, faces: number[] = [1, 2, 3, 4, 5, 6]): Die {
    const die = new DieImpl('standard', 'd6', faces.includes(value) ? faces : [...faces.slice(0, 5), value]);
    setValue(die, value);
    return die;
}

export function setValue(die: Die, value: number): void {
    const index = die.faces.findIndex(f => f.getValue() === value);
    if (index === -1) throw new Error(`Die ${die.id} has no face ${value}`);
    die.currentFaceIndex = index;
    die.hasRolled = true;
}

// Rng that returns the given values in order, then repeats the last.
export function sequenceRng(values: number[]): () => number {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
}
