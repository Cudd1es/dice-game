// src/game.ts
import { GameState, MAX_DICE, BOSS_RULE_TEXT } from './gameState.ts';
import { Shop } from './shop.ts';
import type { ShopItem, OfferKey } from './shop.ts';
import { OFFER_KEYS } from './shop.ts';
import { createDie, SPECIAL_DICE } from './dice.ts';
import type { BossRule, Die, DieKind } from './types.ts';
import { defaultRng, mulberry32 } from './rng.ts';
import { DiceRenderer } from './ui/diceRenderer.ts';
import { ResolutionRenderer } from './ui/resolutionRenderer.ts';
import { ShopRenderer } from './ui/shopRenderer.ts';

const SHOP_DELAY_MS = 1200;

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el as T;
}

export class Game {
    private state: GameState;
    private shop: Shop;
    private diceRenderer: DiceRenderer;
    private resolutionRenderer: ResolutionRenderer;
    private shopRenderer: ShopRenderer;
    private shopItems: ShopItem[] = [];
    private shopMessage: string | null = null;
    private selectedForReroll: Die[] = [];
    // Bumped on restart / debug jumps so stale async flows stop.
    private runToken = 0;

    constructor() {
        this.state = new GameState(defaultRng);
        this.shop = new Shop(defaultRng);
        this.diceRenderer = new DiceRenderer('dice-tray', 'arrangement-zone', {
            onArrange: die => this.mutate(() => this.state.arrangeDie(die)),
            onUnarrange: die => this.mutate(() => this.state.unarrangeDie(die)),
            onReorder: (die, index) => this.mutate(() => this.state.reorderArrangedDie(die, index)),
            onSelectionChange: selected => {
                this.selectedForReroll = selected;
                this.updateControls();
            },
            canSelectForReroll: die => this.state.canRerollDie(die) && this.state.rerollsLeft > 0
        });
        this.resolutionRenderer = new ResolutionRenderer('resolution-display');
        this.shopRenderer = new ShopRenderer('shop-overlay');
    }

    init(): void {
        byId('roll-btn').addEventListener('click', () => this.rollDice());
        byId('reroll-btn').addEventListener('click', () => this.rerollSelected());
        byId('confirm-btn').addEventListener('click', () => void this.confirmArrangement());
        this.renderBoard();
    }

    private mutate(change: () => boolean): void {
        if (change()) this.renderBoard();
    }

    private rollDice(): void {
        if (!this.state.rollAllDice()) return;
        this.resolutionRenderer.clear();
        this.diceRenderer.clearSelection();
        this.renderBoard();
    }

    private rerollSelected(): void {
        if (!this.state.reroll(this.diceRenderer.getSelected())) return;
        this.diceRenderer.clearSelection();
        this.renderBoard();
    }

    private async confirmArrangement(): Promise<void> {
        const result = this.state.resolve();
        if (!result) return;
        const token = this.runToken;
        this.renderBoard();
        await this.resolutionRenderer.showResolution(result.steps, result.totalScore);
        if (token !== this.runToken) return;

        const outcome = this.state.finishLevel();
        if (!outcome) return;
        this.resolutionRenderer.showOutcome(outcome);
        this.renderBoard();
        if (outcome.won) {
            setTimeout(() => {
                if (token === this.runToken && this.state.phase === 'shop') this.openShop();
            }, SHOP_DELAY_MS);
        } else {
            this.showGameOver(outcome.score, outcome.target);
        }
    }

    private openShop(items?: ShopItem[]): void {
        this.shopItems = items ?? this.shop.generateItems(this.state.level);
        this.shopMessage = null;
        this.renderShop();
    }

    private renderShop(): void {
        this.shopRenderer.render(
            {
                items: this.shopItems,
                gold: this.state.gold,
                dice: this.state.dice,
                maxDice: MAX_DICE,
                refreshCost: this.state.getRefreshCost(),
                message: this.shopMessage
            },
            {
                onBuy: (index, targetDieId) => this.handleBuy(index, targetDieId),
                onRefresh: () => this.handleRefresh(),
                onContinue: () => this.closeShop()
            }
        );
        this.updateStats();
    }

    private handleBuy(index: number, targetDieId: string | null): void {
        const item = this.shopItems[index];
        if (!item) return;

        if (item.kind === 'faceUpgrade') {
            const target = this.state.dice.find(d => d.id === targetDieId);
            if (!target || target.kind === 'copy') {
                this.shopMessage = 'Choose a die whose faces can be upgraded';
                this.renderShop();
                return;
            }
            this.shopRenderer.renderFaceSelection(
                target,
                item.amount,
                faceIndex => this.completeBuy(index, item, target.id, faceIndex),
                () => this.renderShop()
            );
            return;
        }
        this.completeBuy(index, item, targetDieId, null);
    }

    private completeBuy(index: number, item: ShopItem, targetDieId: string | null, faceIndex: number | null): void {
        const result = this.state.buyItem(item, targetDieId, faceIndex);
        if (result.ok) {
            this.shopItems.splice(index, 1);
            this.shopMessage = `Bought ${item.name}`;
        } else {
            this.shopMessage = result.reason;
        }
        this.renderShop();
    }

    private handleRefresh(): void {
        if (!this.state.payRefresh()) return;
        this.openShop();
    }

    private closeShop(): void {
        if (!this.state.endShop()) return;
        this.shopRenderer.hide();
        this.resolutionRenderer.clear();
        this.diceRenderer.clearSelection();
        this.renderBoard();
    }

    private showGameOver(score: number, target: number): void {
        const overlay = byId('game-over-overlay');
        overlay.classList.remove('hidden');
        const boss = this.state.bossRule ? `<p>Boss rule: ${BOSS_RULE_TEXT[this.state.bossRule]}</p>` : '';
        overlay.innerHTML = `
            <div class="overlay-content">
                <h2>Game Over</h2>
                <p>Reached Level ${this.state.level}</p>
                <p>Score ${score} / Target ${target}</p>
                ${boss}
                <button id="restart-btn">Try Again</button>
            </div>
        `;
        byId('restart-btn').addEventListener('click', () => this.restart());
    }

    private restart(): void {
        this.runToken++;
        this.state.reset();
        this.hideOverlays();
        this.renderBoard();
    }

    private hideOverlays(): void {
        byId('game-over-overlay').classList.add('hidden');
        this.shopRenderer.hide();
        this.resolutionRenderer.clear();
        this.diceRenderer.clearSelection();
    }

    private renderBoard(): void {
        const showDice = this.state.phase !== 'rolling';
        this.diceRenderer.render(showDice ? this.state.getUnarrangedDice() : [], showDice ? this.state.arrangedDice : []);
        this.diceRenderer.setLocked(this.state.phase !== 'arranging');
        this.updateStats();
        this.updateControls();
    }

    private updateStats(): void {
        const s = this.state;
        byId('level-display').textContent = `Level: ${s.level}`;
        byId('gold-display').textContent = `Gold: ${s.gold}`;
        byId('target-display').textContent = `Target: ${s.getTargetScore()}`;
        byId('rerolls-display').textContent = `Rerolls: ${s.rerollsLeft}`;
        byId('score-display').textContent = `Score: ${s.currentScore}`;

        const banner = byId('boss-banner');
        // While the shop is open the level has already advanced; only show the rule once it is fixed.
        if (s.bossRule && s.phase !== 'shop') {
            banner.classList.remove('hidden');
            banner.textContent = `Boss level! Target ${s.getTargetScore()} (x1.25). Rule: ${BOSS_RULE_TEXT[s.bossRule]}`;
        } else {
            banner.classList.add('hidden');
            banner.textContent = '';
        }
    }

    private updateControls(): void {
        const s = this.state;
        const arranging = s.phase === 'arranging';
        this.setDisabled('roll-btn', s.phase !== 'rolling');
        this.setDisabled('reroll-btn', !arranging || s.rerollsLeft <= 0 || this.selectedForReroll.length === 0);
        byId('reroll-btn').textContent = `Reroll Selected (${s.rerollsLeft})`;
        this.setDisabled('confirm-btn', !arranging || !s.isArrangementComplete());
    }

    private setDisabled(id: string, disabled: boolean): void {
        byId<HTMLButtonElement>(id).disabled = disabled;
    }

    // ---- Debug helpers (window.game) ----

    setSeed(seed: number): void {
        const rng = mulberry32(seed);
        this.state.setRng(rng);
        this.shop.setRng(rng);
        console.log(`Seed set to ${seed}`);
    }

    addGold(amount: number): void {
        this.state.gold += amount;
        if (this.state.phase === 'shop' && !byId('shop-overlay').classList.contains('hidden')) this.renderShop();
        else this.updateStats();
    }

    setLevel(level: number, bossRule?: BossRule): void {
        this.runToken++;
        this.state.level = Math.max(1, Math.floor(level));
        this.state.startLevel(bossRule);
        this.hideOverlays();
        this.renderBoard();
    }

    setDiceValues(values: number[]): void {
        if (this.state.phase !== 'arranging') {
            console.warn('setDiceValues only works after rolling (arranging phase)');
            return;
        }
        values.forEach((value, i) => {
            const die = this.state.dice[i];
            if (!die || die.kind === 'copy') return;
            const faceIndex = die.faces.findIndex(f => f.getValue() === value);
            if (faceIndex === -1) {
                console.warn(`${die.name} #${i + 1} has no face ${value}`);
                return;
            }
            die.currentFaceIndex = faceIndex;
        });
        this.renderBoard();
    }

    addSpecialDice(kind: string): void {
        const valid = ['standard', ...SPECIAL_DICE.map(e => e.kind)];
        if (!valid.includes(kind)) {
            console.error(`Unknown dice type: ${kind}. Valid types: ${valid.join(', ')}`);
            return;
        }
        if (this.state.dice.length >= MAX_DICE) {
            console.warn(`Dice limit reached (${MAX_DICE})`);
            return;
        }
        const die = createDie(kind as DieKind);
        this.state.dice.push(die);
        if (this.state.phase === 'arranging') die.roll(defaultRng);
        this.renderBoard();
    }

    openShopWith(keys?: string[]): void {
        this.runToken++;
        this.hideOverlays();
        this.state.phase = 'shop';
        this.state.shopRefreshCount = 0;
        const dieKinds = SPECIAL_DICE.map(e => e.kind as string);
        const items = keys?.map(key => {
            if (dieKinds.includes(key)) return this.shop.createDieOffer(key as DieKind, this.state.level);
            if ((OFFER_KEYS as readonly string[]).includes(key)) return this.shop.createOffer(key as OfferKey, this.state.level);
            throw new Error(`Unknown shop key: ${key}. Valid: ${[...OFFER_KEYS, ...dieKinds].join(', ')}`);
        });
        this.renderBoard();
        this.openShop(items);
    }

    getState(): object {
        const s = this.state;
        const describe = (d: Die) => ({
            id: d.id,
            kind: d.kind,
            name: d.name,
            value: d.hasRolled ? d.getCurrentValue() : null,
            faces: d.faces.map(f => f.getValue()),
            modifiers: d.modifiers.map(m => m.name)
        });
        return {
            level: s.level,
            phase: s.phase,
            gold: s.gold,
            targetScore: s.getTargetScore(),
            currentScore: s.currentScore,
            rerollsLeft: s.rerollsLeft,
            bossRule: s.bossRule,
            dice: s.dice.map(describe),
            arrangedDice: s.arrangedDice.map(describe),
            shopItems: this.shopItems.map(i => ({ key: i.key, name: i.name, price: i.price }))
        };
    }
}
