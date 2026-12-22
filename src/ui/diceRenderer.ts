// src/ui/diceRenderer.ts
import type { Die } from '../types.ts';

export interface DiceRendererCallbacks {
    onArrange(die: Die): void;
    onUnarrange(die: Die): void;
    onReorder(die: Die, newIndex: number): void;
    onSelectionChange(selected: Die[]): void;
    canSelectForReroll(die: Die): boolean;
}

// Tray: click toggles reroll selection, double-click or drag places the die.
// Arrangement zone: click returns the die, drag reorders.
export class DiceRenderer {
    private tray: HTMLElement;
    private zone: HTMLElement;
    private callbacks: DiceRendererCallbacks;
    private currentPool: Die[] = [];
    private currentArranged: Die[] = [];
    private selected = new Set<Die>();
    private draggedDie: Die | null = null;
    private dragSource: 'pool' | 'arranged' | null = null;
    private locked = true;

    constructor(trayId: string, zoneId: string, callbacks: DiceRendererCallbacks) {
        this.tray = document.getElementById(trayId)!;
        this.zone = document.getElementById(zoneId)!;
        this.callbacks = callbacks;
        this.setupDropZones();
    }

    // When locked, dice cannot be selected, dragged or moved.
    setLocked(locked: boolean): void {
        this.locked = locked;
        this.tray.classList.toggle('locked', locked);
        this.zone.classList.toggle('locked', locked);
        this.tray.querySelectorAll<HTMLElement>('.die').forEach(el => (el.draggable = !locked));
        this.zone.querySelectorAll<HTMLElement>('.die').forEach(el => (el.draggable = !locked));
    }

    getSelected(): Die[] {
        return this.currentPool.filter(d => this.selected.has(d));
    }

    clearSelection(): void {
        this.selected.clear();
        this.callbacks.onSelectionChange([]);
    }

    render(pool: Die[], arranged: Die[]): void {
        this.currentPool = pool;
        this.currentArranged = arranged;
        for (const die of [...this.selected]) {
            if (!pool.includes(die)) this.selected.delete(die);
        }
        this.renderTray();
        this.renderZone();
        this.callbacks.onSelectionChange(this.getSelected());
    }

    private renderTray(): void {
        this.tray.innerHTML = '';
        if (this.currentPool.length === 0) {
            this.tray.innerHTML = '<span class="zone-hint">Dice tray</span>';
        }
        this.currentPool.forEach(die => this.tray.appendChild(this.createDieElement(die, 'pool')));
    }

    private renderZone(): void {
        this.zone.innerHTML = '';
        if (this.currentArranged.length === 0) {
            this.zone.innerHTML = '<span class="zone-hint">Drag or double-click dice to place them here (left resolves first)</span>';
        }
        this.currentArranged.forEach((die, index) => {
            const el = this.createDieElement(die, 'arranged');
            const posLabel = document.createElement('span');
            posLabel.className = 'pos-label';
            posLabel.textContent = `${index + 1}`;
            el.appendChild(posLabel);
            this.zone.appendChild(el);
        });
    }

    private setupDropZones(): void {
        const bind = (target: HTMLElement, accepts: 'pool' | 'arranged', onDrop: (die: Die) => void) => {
            target.addEventListener('dragover', e => {
                if (this.locked || this.dragSource !== accepts) return;
                e.preventDefault();
                target.classList.add('drag-over');
            });
            target.addEventListener('dragleave', () => target.classList.remove('drag-over'));
            target.addEventListener('drop', e => {
                e.preventDefault();
                target.classList.remove('drag-over');
                this.clearDropIndicators();
                const die = this.draggedDie;
                const source = this.dragSource;
                this.draggedDie = null;
                this.dragSource = null;
                if (!this.locked && die && source === accepts) onDrop(die);
            });
        };
        bind(this.zone, 'pool', die => this.callbacks.onArrange(die));
        bind(this.tray, 'arranged', die => this.callbacks.onUnarrange(die));
    }

    private dieLabel(die: Die): string {
        if (!die.hasRolled) return '-';
        if (die.kind === 'copy') return '?';
        return `${die.getCurrentValue()}`;
    }

    private createDieElement(die: Die, location: 'pool' | 'arranged'): HTMLElement {
        const el = document.createElement('div');
        el.className = `die kind-${die.kind}`;
        if (location === 'arranged') el.classList.add('arranged');
        if (this.selected.has(die)) el.classList.add('selected');
        el.dataset.dieId = die.id;
        el.draggable = !this.locked;

        const value = document.createElement('span');
        value.className = 'die-value';
        value.textContent = this.dieLabel(die);
        el.appendChild(value);

        if (die.kind !== 'standard') {
            const kind = document.createElement('span');
            kind.className = 'kind-label';
            kind.textContent = die.name.replace(/ Die$/, '');
            el.appendChild(kind);
        }

        const faces = die.kind === 'copy' ? 'copies previous die' : die.faces.map(f => f.getValue()).join(', ');
        const mods = die.modifiers.length > 0 ? `\nModifiers: ${die.modifiers.map(m => m.name).join(', ')}` : '';
        const poolHint = this.callbacks.canSelectForReroll(die)
            ? 'Click: select for reroll. Double-click or drag: place.'
            : 'Double-click or drag: place.';
        const hint = location === 'pool' ? poolHint : 'Click: return to tray. Drag: reorder.';
        el.title = `${die.name}\nFaces: ${faces}${mods}\n${hint}`;

        if (die.modifiers.length > 0) {
            const badge = document.createElement('span');
            badge.className = 'mod-badge';
            badge.textContent = die.modifiers.length === 1 ? die.modifiers[0].name : `${die.modifiers.length} mods`;
            el.appendChild(badge);
        }

        el.addEventListener('dragstart', e => {
            if (this.locked) {
                e.preventDefault();
                return;
            }
            this.draggedDie = die;
            this.dragSource = location;
            el.classList.add('dragging');
            e.dataTransfer?.setData('text/plain', die.id);
        });
        el.addEventListener('dragend', () => {
            el.classList.remove('dragging');
            this.clearDropIndicators();
            this.draggedDie = null;
            this.dragSource = null;
        });

        if (location === 'pool') {
            el.addEventListener('click', e => {
                e.stopPropagation();
                if (this.locked) return;
                this.toggleSelection(die, el);
            });
            el.addEventListener('dblclick', e => {
                e.stopPropagation();
                if (this.locked) return;
                this.selected.delete(die);
                this.callbacks.onArrange(die);
            });
        } else {
            el.addEventListener('click', e => {
                e.stopPropagation();
                if (this.locked) return;
                this.callbacks.onUnarrange(die);
            });
            this.bindReorder(el, die);
        }
        return el;
    }

    private toggleSelection(die: Die, el: HTMLElement): void {
        if (this.selected.has(die)) {
            this.selected.delete(die);
        } else {
            if (!this.callbacks.canSelectForReroll(die)) return;
            this.selected.add(die);
        }
        el.classList.toggle('selected', this.selected.has(die));
        this.callbacks.onSelectionChange(this.getSelected());
    }

    private bindReorder(el: HTMLElement, die: Die): void {
        const dropIndex = (e: DragEvent): number => {
            const rect = el.getBoundingClientRect();
            const targetIndex = this.currentArranged.indexOf(die);
            return e.clientX < rect.left + rect.width / 2 ? targetIndex : targetIndex + 1;
        };
        el.addEventListener('dragover', e => {
            if (this.locked || this.dragSource !== 'arranged' || this.draggedDie === die) return;
            e.preventDefault();
            e.stopPropagation();
            this.clearDropIndicators();
            el.classList.add(dropIndex(e) === this.currentArranged.indexOf(die) ? 'drop-left' : 'drop-right');
        });
        el.addEventListener('dragleave', () => el.classList.remove('drop-left', 'drop-right'));
        el.addEventListener('drop', e => {
            if (this.dragSource !== 'arranged') return; // let the zone handle tray drops
            e.preventDefault();
            e.stopPropagation();
            const dragged = this.draggedDie;
            this.clearDropIndicators();
            this.draggedDie = null;
            this.dragSource = null;
            if (this.locked || !dragged || dragged === die) return;
            let newIndex = dropIndex(e);
            if (this.currentArranged.indexOf(dragged) < newIndex) newIndex--;
            this.callbacks.onReorder(dragged, newIndex);
        });
    }

    private clearDropIndicators(): void {
        this.zone.querySelectorAll('.die').forEach(el => el.classList.remove('drop-left', 'drop-right'));
    }
}
