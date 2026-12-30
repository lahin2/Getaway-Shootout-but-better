# Turnip Tumble

Four root vegetables are escaping a farm kitchen by hot-air balloon, and there is room for one.
A two-button, wobbly hop-racing game for one or two players on one keyboard, with bots filling
the empty places.

## Play

You need Node 22 or later. There is nothing to install.

    npm start

Then open http://127.0.0.1:8080.

There is no walking. Hold a direction to lean and build up a hop, then let go to launch: a short
hold goes up, a long hold goes far. The first to touch the balloon wins the round, and three
rounds win the match. If nobody gets there in 90 seconds, whoever is furthest along wins.

|          | Hop left / right | Use item |
|----------|------------------|----------|
| Player 1 | `A` / `D`        | `W`      |
| Player 2 | `←` / `→`        | `↑`      |

`Escape` pauses, as does leaving the window. Menus take the mouse, or the hop keys and `Enter`.

Parcels hold one of three items:

- **Pepper Jet**: a burst of thrust in the direction you lean.
- **Pea Popper**: three peas that shove and stun.
- **Jam Jar**: a slippery puddle.

## Develop

    npm test

The simulation in `src/sim/` runs in fixed steps and knows nothing about the browser. `src/render/`
draws it on a canvas without changing it. `src/main.js` connects the keyboard, menus and both.
