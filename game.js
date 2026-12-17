"use strict";

// ---------------------------------------------------------------- settings ---
const GRID_SIZE = 5;          // 5 = a 5x5 board (2 to 10)
const NUM_BOMBS = 22;         // 22 bombs in 25 tiles = 88% chance to lose on the first click
const ALLOW_CASH_OUT = true;  // true: may win after 1+ gem (12% at best)
                              // false: must find every gem (about 0.04%)
const REVEAL_MS = 1200;       // how long the revealed board shows before the dance
// Settings for the ASCII dance are at the top of ascii_player.js.
// -----------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const TILES = GRID_SIZE ** 2;
const GEMS = TILES - NUM_BOMBS;
if (!(GRID_SIZE >= 2 && GRID_SIZE <= 10 && NUM_BOMBS >= 1 && GEMS >= 1)) {
  alert(`game.js: GRID_SIZE must be 2 to 10, and NUM_BOMBS 1 to ${TILES - 1}.`);
}

// ------------------------------------------------------------ sound effects ---
const sfx = {
  on: true,
  ctx: null,

  unlock() {                  // browsers only allow sound after a click
    this.ctx ??= new AudioContext();
    this.ctx.resume();
  },
  envelope(at, length, volume) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    gain.connect(this.ctx.destination);
    return gain;
  },
  tone(freq, endFreq, length, volume, type = "sine", delay = 0) {
    const at = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(endFreq, at + length);
    osc.connect(this.envelope(at, length, volume));
    osc.start(at);
    osc.stop(at + length);
  },
  noise(length, volume) {
    const { sampleRate, currentTime } = this.ctx;
    const buffer = this.ctx.createBuffer(1, sampleRate * length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.frequency.setValueAtTime(2600, currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, currentTime + length);
    source.connect(filter).connect(this.envelope(currentTime, length, volume));
    source.start();
  },
  play(name) {
    if (!this.on || !this.ctx) return;
    if (name === "click") this.tone(420, 240, 0.06, 0.12, "triangle");
    if (name === "gem") [784, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.32, 0.11, "sine", i * 0.07));
    if (name === "win") [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.45, 0.12, "triangle", i * 0.1));
    if (name === "boom") {
      this.tone(150, 32, 0.7, 0.5);
      this.noise(0.7, 0.45);
    }
  },
};

// --------------------------------------------------------------------- game ---
const player = new AsciiPlayer({ onExit: newGame });
let bombs, opened, playing;

function shuffledBombs() {
  const order = [...Array(TILES).keys()];
  for (let i = TILES - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return new Set(order.slice(0, NUM_BOMBS));
}

function choose(n, k) {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
}

function percent(chance) {
  const value = chance * 100;
  if (value > 0 && value < 0.01) return "<0.01%";
  return `${+value.toFixed(value < 1 ? 2 : 1)}%`;
}

function setStatus(text, mood = "") {
  $("status").textContent = text;
  $("status").className = mood;
}

function updateHud() {
  const hidden = TILES - opened.size;
  const gemsLeft = GEMS - opened.size;
  $("bombCount").textContent = NUM_BOMBS;
  $("gemCount").textContent = gemsLeft;
  $("loseOdds").textContent = percent(NUM_BOMBS / hidden);
  $("winOdds").textContent = percent(1 / choose(hidden, gemsLeft));
  $("cashOut").hidden = !(ALLOW_CASH_OUT && playing && opened.size > 0);
}

function newGame() {
  bombs = shuffledBombs();
  opened = new Set();
  playing = true;
  document.body.classList.remove("exploding");
  document.documentElement.style.setProperty("--size", GRID_SIZE);
  $("reset").textContent = "Reset";
  $("reset").disabled = false;
  $("game").hidden = false;
  $("board").className = "";
  $("board").replaceChildren(...Array.from({ length: TILES }, (_, i) => {
    const tile = document.createElement("button");
    tile.className = "tile";
    tile.setAttribute("aria-label", `Row ${Math.floor(i / GRID_SIZE) + 1}, column ${(i % GRID_SIZE) + 1}, hidden`);
    tile.onclick = () => openTile(i);
    return tile;
  }));
  updateHud();
  setStatus("Find a gem. Good luck.");
}

function showTile(i, extraClass = "") {
  const kind = bombs.has(i) ? "bomb" : "gem";
  const tile = $("board").children[i];
  tile.className = `tile open ${kind} ${extraClass}`;
  tile.setAttribute("aria-label", tile.getAttribute("aria-label").replace("hidden", kind));
  tile.innerHTML = `<svg aria-hidden="true"><use href="#${kind}"/></svg>`;
}

function openTile(i) {
  if (!playing || opened.has(i)) return;
  sfx.unlock();
  player.unlock();            // uses this click so the dance may play with sound later
  sfx.play("click");

  if (bombs.has(i)) return lose(i);
  opened.add(i);
  showTile(i);
  if (opened.size === GEMS) return win("You found every gem. Unbelievable.");
  sfx.play("gem");
  updateHud();
  setStatus(ALLOW_CASH_OUT ? "Gem! Cash out now, or push your luck." : "Gem! Keep going.", "good");
}

/** Shows every tile, rippling outwards from the bomb that was hit. */
function revealAll(hit = -1) {
  $("board").classList.add("locked");
  for (let i = 0; i < TILES; i++) {
    if (opened.has(i)) continue;
    const distance = hit < 0 ? 0 : Math.hypot(
      Math.floor(i / GRID_SIZE) - Math.floor(hit / GRID_SIZE), (i % GRID_SIZE) - (hit % GRID_SIZE));
    $("board").children[i].style.setProperty("--delay", `${distance * 25}ms`);
    showTile(i, i === hit ? "hit" : "missed");
  }
}

function endGame(message, mood, hit) {
  playing = false;
  revealAll(hit);
  updateHud();
  setStatus(message, mood);
  $("reset").textContent = "Play again";
}

function win(message) {
  endGame(message, "good");
  sfx.play("win");
}

function lose(hit) {
  endGame("You hit a bomb.", "bad", hit);
  $("reset").disabled = true; // no way out until the dance is over
  document.body.classList.add("exploding");
  sfx.play("boom");
  setTimeout(async () => {
    try {
      await player.ready;
    } catch {
      $("reset").disabled = false;
      return;                 // the notice above the board already says why
    }
    $("game").hidden = true;
    player.start();
  }, REVEAL_MS);
}

$("reset").onclick = newGame;
$("cashOut").onclick = () => {
  win(`Cashed out with ${opened.size} ${opened.size === 1 ? "gem" : "gems"}. You beat the odds.`);
};
$("sound").onclick = () => {
  sfx.on = !sfx.on;
  player.setMuted(!sfx.on);
  $("sound").textContent = sfx.on ? "Sound on" : "Sound off";
};

newGame();
player.ready.catch((error) => {
  $("notice").textContent = error.message;
  $("notice").hidden = false;
});
