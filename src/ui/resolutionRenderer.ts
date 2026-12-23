// src/ui/resolutionRenderer.ts
import type { ResolutionStep } from '../types.ts';
import type { LevelOutcome } from '../gameState.ts';

export class ResolutionRenderer {
    private container: HTMLElement;

    constructor(containerId: string) {
        this.container = document.getElementById(containerId)!;
    }

    // Bumped by clear(); a running animation stops when it no longer matches.
    private generation = 0;

    // Resolves to false if the animation was cancelled by clear().
    async showResolution(steps: ResolutionStep[], totalScore: number): Promise<boolean> {
        const generation = ++this.generation;
        this.container.innerHTML = '';
        this.container.classList.add('active');

        for (let i = 0; i < steps.length; i++) {
            await this.showStep(steps[i], i + 1);
            if (generation !== this.generation) return false;
            await this.delay(600);
            if (generation !== this.generation) return false;
        }

        // Show total
        const totalEl = document.createElement('div');
        totalEl.className = 'resolution-total';
        totalEl.innerHTML = `<strong>Total Score: ${totalScore}</strong>`;
        this.container.appendChild(totalEl);
        await this.animateIn(totalEl);
        return generation === this.generation;
    }

    private async showStep(step: ResolutionStep, position: number): Promise<void> {
        const stepEl = document.createElement('div');
        stepEl.className = 'resolution-step';

        // Die header
        const header = document.createElement('div');
        header.className = 'step-header';
        header.innerHTML = `<span class="step-pos">#${position}</span> ${step.dieName}: <span class="step-value">${step.originalValue}</span>`;
        stepEl.appendChild(header);

        // Effects
        if (step.appliedEffects.length > 0) {
            const effectsList = document.createElement('div');
            effectsList.className = 'step-effects';

            for (const effect of step.appliedEffects) {
                const effectEl = document.createElement('div');
                effectEl.className = 'step-effect';
                effectEl.innerHTML = `
                    <span class="effect-source">${effect.source}</span>
                    <span class="effect-calc">${effect.valueBefore} -> ${effect.valueAfter}</span>
                `;
                effectsList.appendChild(effectEl);
            }
            stepEl.appendChild(effectsList);
        }

        // Final value
        const finalEl = document.createElement('div');
        finalEl.className = 'step-final';
        finalEl.innerHTML = `= <span class="final-value">${step.finalValue}</span>`;
        stepEl.appendChild(finalEl);

        this.container.appendChild(stepEl);
        await this.animateIn(stepEl);
    }

    private animateIn(el: HTMLElement): Promise<void> {
        return new Promise(resolve => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(10px)';
            requestAnimationFrame(() => {
                el.style.transition = 'all 0.3s ease-out';
                el.style.opacity = '1';
                el.style.transform = 'translateY(0)';
                setTimeout(resolve, 300);
            });
        });
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    showOutcome(outcome: LevelOutcome): void {
        const el = document.createElement('div');
        el.className = `resolution-outcome ${outcome.won ? 'won' : 'lost'}`;
        if (outcome.won && outcome.reward) {
            const r = outcome.reward;
            const parts = [`base ${r.base}`];
            if (r.overscore > 0) parts.push(`overscore ${r.overscore}`);
            if (r.rerolls > 0) parts.push(`unused rerolls ${r.rerolls}`);
            if (r.boss > 0) parts.push(`boss ${r.boss}`);
            el.textContent = `Cleared! ${outcome.score} / ${outcome.target}. Gold +${r.total} (${parts.join(', ')})`;
        } else {
            el.textContent = `Failed: ${outcome.score} / ${outcome.target}`;
        }
        this.container.appendChild(el);
    }

    clear(): void {
        this.generation++;
        this.container.innerHTML = '';
        this.container.classList.remove('active');
    }
}
