[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/NathaniaQuentin/tidewood-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/NathaniaQuentin/tidewood-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Tidewood — Survive the Mangrove

A complete top-down 2D survival game for the [make.fun bounty](https://make.fun/bounty/best-survival-game-20261130-2200): five days stranded on a procedurally generated mangrove island. Chop mangroves, mine stone, pick berries, gather fiber, fish the channels — craft an axe, a spear, a torch, a campfire and a lean-to — keep your health, hunger and warmth up through rain and cold nights, dodge the mud crabs by day and the crocodile after dark, and on Day 5 light the Signal Fire on Signal Hill so the rescue boat comes for you.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080). No build step, no network, everything is self-contained.

| Key | Action |
| --- | --- |
| W A S D / arrows | Move (wading is slower in the water channels) |
| E | Gather / use — chop a tree, mine a rock, pick berries, gather fiber, collect driftwood, fish (with a spear), relight a campfire, sleep in a shelter, light the Signal Fire |
| Space / J / click | Swing your spear (or a bare hand) at crabs and crocodiles |
| C / Tab | Crafting menu — click a recipe or press its number key |
| 1 | Stone Axe · 2 | Torch (toggle) · 3 | Fishing Spear · 4 | Eat food · 5 | Use a bandage |
| P / Esc | Pause · M | Mute |

Hunger drains over time; berries, fish and crab meat restore it. Warmth drops at night and in the rain; a campfire or a lit torch restores it. Health drops when hunger or warmth hits zero, or when a creature bites you. Rain can douse an unprotected campfire — relight it with E and 1 wood. Sleeping in a lean-to jumps to the next dawn at a hunger cost. Survive to Day 5, build the Signal Fire on Signal Hill (wood 5, stone 3), light it, and the rescue boat sails in — win screen with your days survived and stats. Health 0 is game over. Best days survived are kept in localStorage.

## What is inside

- `game/` — the playable game as static files: `index.html` plus ES modules under `game/src/` (seeded island generation, player stats and gathering, crab and crocodile AI, crafting, day/night cycle and weather, synthesized Web Audio sound, canvas renderer with night lighting, input, and the deterministic screenshot stager).
- `main.ts` — the Node 22 hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — real renders of the game's own code: mid-day chopping, night by the campfire, the crafting menu, and the Day 5 rescue.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

## Screenshots

![Mid-day: chopping a mangrove by the camp](screenshots/1-day.jpg)
![Night: campfire light, crocodile eyes at the water](screenshots/2-night.jpg)
![Crafting menu open, shelter and campfire built](screenshots/3-craft.jpg)
![Day 5: Signal Fire blazing, rescue boat arriving](screenshots/4-rescue.jpg)

## License

MIT — see [LICENSE](LICENSE).
