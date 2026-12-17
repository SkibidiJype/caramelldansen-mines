# Mines Bomb

**Play it: https://skibidijype.github.io/caramelldansen-mines/**

Find the gems among 22 bombs. Lose, and you have to watch 23 seconds of Caramelldansen,
drawn live as coloured ASCII from the real video.

## Run it on your computer

Double-click `start_game.bat`. Your browser opens the game. Keep the black window open while
you play, and close it to stop. It needs Python or Node.js.

The dance can't be skipped, paused or fast-forwarded. Leaving the tab stops the clock until you
come back, and a new game starts when it ends. `M` mutes,
and `B` tints the black behind each character for colours closer to the video.

On a phone held upright, the dance fills the tall screen with a slice of the video that follows
the dancers. On its side, or on a computer, you see the whole video.

Change these, save, then refresh the page:

| File | Setting | What it does |
| --- | --- | --- |
| `game.js` | `NUM_BOMBS`, `GRID_SIZE` | Difficulty. 22 bombs in 5x5 is an 88% loss chance. |
| `game.js` | `ALLOW_CASH_OUT` | `false` means every gem must be found to win. |
| `ascii_player.js` | `COLUMNS` | ASCII detail: characters per row. 320 is very detailed, 100 has big characters. |
| `ascii_player.js` | `UPRIGHT_CHAR_WIDTH` | Character size on upright phones. Higher is bigger. |
| `ascii_player.js` | `CELL_FILL` | `0` is pure ASCII. `0.35` starts with the tint on. |
| `ascii_player.js` | `DENSITY_GAMMA` | Lower is brighter in dark areas. |

Phones load `caramelldansen_clip_mobile.mp4`, a smaller copy of the same clip, so the game starts
faster. Computers load `caramelldansen_clip.mp4`.

## Credits

Song and video: *Caramelldansen* by Caramella Girls (https://youtu.be/PDJLvF1dUek). They belong to
their owners, and this is an unofficial fan project.
