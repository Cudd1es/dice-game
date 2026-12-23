// src/main.ts
import './style.css';
import { Game } from './game.ts';

declare global {
    interface Window {
        game: Game;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const game = new Game();
    game.init();
    window.game = game;
    console.log(
        'Game initialized. Debug helpers: game.setSeed(n), game.setLevel(n, "no-reroll" | "max-zero"), ' +
        'game.setDiceValues([..]), game.addSpecialDice(kind), game.openShopWith([keys]), game.addGold(n), game.getState()'
    );
});
