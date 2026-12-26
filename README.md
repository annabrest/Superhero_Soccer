# Superhero_Soccer
Our project with my 7 years old to create a super game

**Now:** the first draft. One short match: attack, defend, first to 3 goals lifts the trophy.

```bash
npm install
```
```bash
npm run dev
```

- `src/settings.js`: **Itai's numbers.** Change one and see what happens.
- `src/game.js`: the rules of the match. `actors.js`: how the hero and robots move. `fx.js`: fireballs, shield, trophy. `hud.js`: score and buttons.
- `src/sound.js`: everything you hear. `flags.js`: the flags in the crowd.
- `src/world.js`: the scene, lights and camera. `main.js`: starts the game and reads the keyboard.
- `src/pitch.js`, `stadium.js`, `city.js`, `cape.js`, `ball.js`: one file for each thing you see.
- `tools/`: the Python scripts that built the characters and textures. Only needed to change the models.
- `CREDITS.md`: who made the art and the licences.
