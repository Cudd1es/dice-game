// src/ui/shopRenderer.ts
import type { Die } from '../types.ts';
import type { ShopItem } from '../shop.ts';

export interface ShopView {
    items: ShopItem[];
    gold: number;
    dice: Die[];
    maxDice: number;
    refreshCost: number;
    message: string | null;
}

export interface ShopCallbacks {
    onBuy(index: number, targetDieId: string | null): void;
    onRefresh(): void;
    onContinue(): void;
}

function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function facesText(die: Die): string {
    return die.kind === 'copy' ? 'copies previous die' : die.faces.map(f => f.getValue()).join(' ');
}

export class ShopRenderer {
    private overlay: HTMLElement;
    // Remembers the chosen target die per item so re-rendering keeps it.
    private targetChoice = new Map<ShopItem, string>();

    constructor(overlayId: string) {
        this.overlay = document.getElementById(overlayId)!;
    }

    render(view: ShopView, callbacks: ShopCallbacks): void {
        const { items, gold, dice, maxDice, refreshCost, message } = view;
        this.overlay.classList.remove('hidden');
        this.overlay.innerHTML = `
            <div class="overlay-content shop-content">
                <h2>Shop</h2>
                <div class="shop-header">
                    <p class="shop-gold">Gold: <span class="gold">${gold}</span></p>
                    <button id="refresh-btn" class="refresh-btn" ${gold < refreshCost ? 'disabled' : ''}>Refresh (${refreshCost}g)</button>
                </div>
                <p class="shop-message">${message ? escapeHtml(message) : ''}</p>
                <div class="shop-layout">
                    <div class="shop-items"></div>
                    <div class="dice-sidebar">
                        <h3>Your Dice (${dice.length}/${maxDice})</h3>
                        <div class="dice-list"></div>
                    </div>
                </div>
                <button id="skip-shop-btn">Continue</button>
            </div>
        `;

        const diceList = this.overlay.querySelector('.dice-list')!;
        dice.forEach((die, index) => {
            const el = document.createElement('div');
            el.className = 'sidebar-die';
            el.dataset.dieId = die.id;
            const mods = die.modifiers.length > 0 ? die.modifiers.map(m => m.name).join(', ') : 'No modifiers';
            el.innerHTML = `
                <span class="die-number">#${index + 1}</span>
                <span class="die-id">${escapeHtml(die.name)}</span>
                <span class="die-faces">${escapeHtml(facesText(die))}</span>
                <span class="die-mods">${escapeHtml(mods)}</span>
            `;
            diceList.appendChild(el);
        });

        const itemsContainer = this.overlay.querySelector('.shop-items')!;
        if (items.length === 0) {
            itemsContainer.innerHTML = '<div class="sold-out">Sold out</div>';
        }

        items.forEach((item, index) => {
            const el = document.createElement('div');
            el.className = 'shop-item';
            const affordable = gold >= item.price;
            const needsTarget = item.kind !== 'die';
            const eligible = item.kind === 'faceUpgrade' ? dice.filter(d => d.kind !== 'copy') : dice;
            const full = item.kind === 'die' && dice.length >= maxDice;
            const chosen = this.targetChoice.get(item);
            const options = eligible
                .map(d => `<option value="${d.id}" ${d.id === chosen ? 'selected' : ''}>#${dice.indexOf(d) + 1} ${escapeHtml(d.name)}</option>`)
                .join('');
            el.innerHTML = `
                <div class="item-name">${escapeHtml(item.name)}</div>
                <div class="item-desc">${escapeHtml(item.description)}</div>
                <div class="item-price">${item.price} gold</div>
                ${needsTarget ? `<label>Apply to: <select class="target-select">${options}</select></label>` : ''}
                <button class="buy-btn" ${!affordable || full || (needsTarget && eligible.length === 0) ? 'disabled' : ''}>
                    ${item.kind === 'die' ? (full ? 'Dice limit reached' : 'Add to Dice') : 'Buy'}
                </button>
            `;
            const select = el.querySelector<HTMLSelectElement>('.target-select');
            if (select) {
                const sync = () => {
                    this.targetChoice.set(item, select.value);
                    this.highlightDie(select.value);
                };
                select.addEventListener('change', sync);
                select.addEventListener('focus', sync);
            }
            el.querySelector('.buy-btn')!.addEventListener('click', () => callbacks.onBuy(index, select ? select.value || null : null));
            itemsContainer.appendChild(el);
        });

        const firstSelect = this.overlay.querySelector<HTMLSelectElement>('.target-select');
        if (firstSelect) this.highlightDie(firstSelect.value);

        this.overlay.querySelector('#refresh-btn')!.addEventListener('click', callbacks.onRefresh);
        this.overlay.querySelector('#skip-shop-btn')!.addEventListener('click', callbacks.onContinue);
    }

    private highlightDie(dieId: string): void {
        this.overlay.querySelectorAll('.sidebar-die').forEach(el => {
            el.classList.toggle('highlight', (el as HTMLElement).dataset.dieId === dieId);
        });
    }

    renderFaceSelection(die: Die, amount: number, onSelect: (faceIndex: number) => void, onCancel: () => void): void {
        this.overlay.innerHTML = `
            <div class="overlay-content">
                <h2>Select Face to Upgrade</h2>
                <p>Choose which face of the ${escapeHtml(die.name)} to upgrade (+${amount})</p>
                <div class="face-selection-grid">
                    ${die.faces.map((face, index) => `
                        <div class="face-option" data-index="${index}">
                            <span class="face-index">Face ${index + 1}</span>
                            <div class="face-value">${face.getValue()}</div>
                        </div>
                    `).join('')}
                </div>
                <button id="cancel-selection-btn" class="cancel-btn">Cancel</button>
            </div>
        `;
        this.overlay.querySelectorAll<HTMLElement>('.face-option').forEach(el => {
            el.addEventListener('click', () => onSelect(parseInt(el.dataset.index ?? '0', 10)));
        });
        this.overlay.querySelector('#cancel-selection-btn')!.addEventListener('click', onCancel);
    }

    hide(): void {
        this.overlay.classList.add('hidden');
        this.targetChoice.clear();
    }
}
