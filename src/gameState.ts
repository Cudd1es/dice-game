// src/gameState.ts
import type { BossRule, Die, GamePhase } from './types.ts';
import type { Rng } from './rng.ts';
import { defaultRng, pick } from './rng.ts';
import { createDie, createStandardDie, isCopyDie } from './dice.ts';
import { ChainResolver } from './resolver.ts';
import type { ResolutionResult } from './resolver.ts';
import type { ShopItem } from './shop.ts';
import { refreshCost } from './shop.ts';

export const STARTING_GOLD = 10;
export const STARTING_DICE = 3;
export const MAX_DICE = 6;
export const REROLLS_PER_LEVEL = 2;
export const BOSS_INTERVAL = 5;
// Boss levels are hard through their rule alone; simulation showed x1.25 made level 5 a wall (~19% win).
export const BOSS_TARGET_FACTOR = 1.0;
export const WIN_BASE_GOLD = 10;
export const OVERSCORE_STEP = 4;
export const BOSS_BONUS_GOLD = 5;
export const BOSS_RULES: readonly BossRule[] = ['no-reroll', 'max-zero'];

export const BOSS_RULE_TEXT: Record<BossRule, string> = {
    'no-reroll': 'No rerolls this level',
    'max-zero': 'Your highest rolled die (all tied) scores from 0'
};

export function isBossLevel(level: number): boolean {
    return level % BOSS_INTERVAL === 0;
}

export function normalTarget(level: number): number {
    return 8 + Math.floor(2.5 * (level - 1));
}

export function targetScore(level: number): number {
    const base = normalTarget(level);
    return isBossLevel(level) ? Math.ceil(base * BOSS_TARGET_FACTOR) : base;
}

export interface Reward {
    base: number;
    overscore: number;
    rerolls: number;
    boss: number;
    total: number;
}

export function computeReward(score: number, target: number, rerollsLeft: number, boss: boolean): Reward {
    const overscore = Math.max(0, Math.floor((score - target) / OVERSCORE_STEP));
    const bossBonus = boss ? BOSS_BONUS_GOLD : 0;
    return {
        base: WIN_BASE_GOLD,
        overscore,
        rerolls: rerollsLeft,
        boss: bossBonus,
        total: WIN_BASE_GOLD + overscore + rerollsLeft + bossBonus
    };
}

export interface LevelOutcome {
    won: boolean;
    score: number;
    target: number;
    reward: Reward | null;
}

export type BuyResult = { ok: true } | { ok: false; reason: string };

export class GameState {
    level: number = 1;
    gold: number = STARTING_GOLD;
    dice: Die[] = [];
    arrangedDice: Die[] = [];
    phase: GamePhase = 'rolling';
    currentScore: number = 0;
    shopRefreshCount: number = 0;
    rerollsLeft: number = REROLLS_PER_LEVEL;
    bossRule: BossRule | null = null;
    lastResult: ResolutionResult | null = null;

    private rng: Rng;
    private resolver = new ChainResolver();

    constructor(rng: Rng = defaultRng) {
        this.rng = rng;
        this.reset();
    }

    setRng(rng: Rng): void {
        this.rng = rng;
    }

    reset(): void {
        this.level = 1;
        this.gold = STARTING_GOLD;
        this.dice = Array.from({ length: STARTING_DICE }, () => createStandardDie());
        this.shopRefreshCount = 0;
        this.startLevel();
    }

    // Prepare the current level: clears the board and fixes the boss rule (if any).
    startLevel(forcedBossRule?: BossRule): void {
        this.arrangedDice = [];
        this.currentScore = 0;
        this.lastResult = null;
        this.shopRefreshCount = 0;
        this.bossRule = isBossLevel(this.level) ? (forcedBossRule ?? pick(this.rng, BOSS_RULES)) : null;
        this.rerollsLeft = this.bossRule === 'no-reroll' ? 0 : REROLLS_PER_LEVEL;
        this.phase = 'rolling';
    }

    // Debug/helper: add a die outside the shop; it is rolled with the injected rng when dice are on the board.
    addDie(die: Die): boolean {
        if (this.dice.length >= MAX_DICE) return false;
        this.dice.push(die);
        if (this.phase === 'arranging') die.roll(this.rng);
        return true;
    }

    getTargetScore(): number {
        return targetScore(this.level);
    }

    isBossLevel(): boolean {
        return isBossLevel(this.level);
    }

    rollAllDice(): boolean {
        if (this.phase !== 'rolling') return false;
        this.dice.forEach(die => die.roll(this.rng));
        this.arrangedDice = [];
        this.currentScore = 0;
        this.phase = 'arranging';
        return true;
    }

    canRerollDie(die: Die): boolean {
        return this.phase === 'arranging' && this.dice.includes(die) && !this.arrangedDice.includes(die) && !isCopyDie(die);
    }

    reroll(selected: Die[]): boolean {
        if (this.phase !== 'arranging' || this.rerollsLeft <= 0 || selected.length === 0) return false;
        if (new Set(selected).size !== selected.length) return false;
        if (!selected.every(d => this.canRerollDie(d))) return false;
        selected.forEach(d => d.roll(this.rng));
        this.rerollsLeft--;
        return true;
    }

    arrangeDie(die: Die): boolean {
        if (this.phase !== 'arranging' || !this.dice.includes(die) || this.arrangedDice.includes(die)) return false;
        this.arrangedDice.push(die);
        return true;
    }

    unarrangeDie(die: Die): boolean {
        if (this.phase !== 'arranging') return false;
        const index = this.arrangedDice.indexOf(die);
        if (index === -1) return false;
        this.arrangedDice.splice(index, 1);
        return true;
    }

    reorderArrangedDie(die: Die, newIndex: number): boolean {
        if (this.phase !== 'arranging') return false;
        const currentIndex = this.arrangedDice.indexOf(die);
        if (currentIndex === -1) return false;
        if (newIndex < 0 || newIndex >= this.arrangedDice.length || currentIndex === newIndex) return false;
        this.arrangedDice.splice(currentIndex, 1);
        this.arrangedDice.splice(newIndex, 0, die);
        return true;
    }

    isArrangementComplete(): boolean {
        return this.arrangedDice.length === this.dice.length;
    }

    getUnarrangedDice(): Die[] {
        return this.dice.filter(d => !this.arrangedDice.includes(d));
    }

    // Score the arrangement once. Returns null when resolving is not allowed.
    resolve(): ResolutionResult | null {
        if (this.phase !== 'arranging' || !this.isArrangementComplete()) return null;
        this.phase = 'resolving';
        const result = this.resolver.resolve(this.arrangedDice, { maxZero: this.bossRule === 'max-zero' });
        this.currentScore = result.totalScore;
        this.lastResult = result;
        return result;
    }

    // Apply the outcome of a resolved level: pay the reward and open the shop, or end the run.
    finishLevel(): LevelOutcome | null {
        if (this.phase !== 'resolving') return null;
        const score = this.currentScore;
        const target = this.getTargetScore();
        if (score >= target) {
            const reward = computeReward(score, target, this.rerollsLeft, this.isBossLevel());
            this.gold += reward.total;
            this.level++;
            this.shopRefreshCount = 0;
            this.phase = 'shop';
            return { won: true, score, target, reward };
        }
        this.phase = 'gameover';
        return { won: false, score, target, reward: null };
    }

    getRefreshCost(): number {
        return refreshCost(this.shopRefreshCount);
    }

    payRefresh(): boolean {
        if (this.phase !== 'shop') return false;
        const cost = this.getRefreshCost();
        if (this.gold < cost) return false;
        this.gold -= cost;
        this.shopRefreshCount++;
        return true;
    }

    // Validate and apply a purchase. Nothing is charged when it fails.
    buyItem(item: ShopItem, targetDieId: string | null = null, faceIndex: number | null = null): BuyResult {
        if (this.phase !== 'shop') return { ok: false, reason: 'Shop is closed' };
        if (this.gold < item.price) return { ok: false, reason: 'Not enough gold' };

        if (item.kind === 'die') {
            if (this.dice.length >= MAX_DICE) return { ok: false, reason: `Dice limit reached (${MAX_DICE})` };
            this.gold -= item.price;
            this.dice.push(createDie(item.dieKind));
            return { ok: true };
        }

        const target = this.dice.find(d => d.id === targetDieId);
        if (!target) return { ok: false, reason: 'Choose a die first' };

        if (item.kind === 'faceUpgrade') {
            if (isCopyDie(target)) return { ok: false, reason: 'Copy Die faces cannot be upgraded' };
            if (faceIndex === null || !Number.isInteger(faceIndex) || faceIndex < 0 || faceIndex >= target.faces.length) {
                return { ok: false, reason: 'Choose a face first' };
            }
            this.gold -= item.price;
            target.faces[faceIndex].baseValue += item.amount;
            return { ok: true };
        }

        this.gold -= item.price;
        target.modifiers.push(item.modifier);
        return { ok: true };
    }

    endShop(): boolean {
        if (this.phase !== 'shop') return false;
        this.startLevel();
        return true;
    }
}
