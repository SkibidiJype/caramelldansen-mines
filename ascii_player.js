"use strict";

// ---------------------------------------------------------------- settings ---
const COLUMNS = 320;          // ASCII detail: characters per row (lower = bigger characters)
const UPRIGHT_CHAR_WIDTH = 3; // the same for phones held upright, as the width of one
                              // character in pixels (higher = bigger characters)
const MAX_PIXEL_RATIO = 3;    // sharper than this costs phones speed for no visible gain
const FADE_MS = 1200;         // pause on the faded last frame before the next game
const CELL_FILL = 0;          // 0 = pure ASCII on black. 0.35 tints the black behind each
                              // character with its colour (or press B during the dance)
const DENSITY_GAMMA = 0.45;   // lower = denser characters in dark areas, 1 = strictly linear
const ROW_SPACING = 1.1;      // row height, as a multiple of a capital letter's height
const ASCII_FONT = "bold 100px Consolas, 'Cascadia Mono', 'Courier New', monospace";
const RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

const CLIP_FILE = "caramelldansen_clip.mp4";
const MOBILE_FILE = "caramelldansen_clip_mobile.mp4";  // same clip, 7x smaller download
const FULL_FILE = "Caramella Girls - Caramelldansen HD Version (Swedish Original).mp4";
const WINDOW_START = 50;      // used only when playing the full video: 0:50 ...
const WINDOW_END = 73;        // ... to 1:13
// -----------------------------------------------------------------------------

// Upright screens show a tall slice of the wide video. This is where the slice is centred,
// so it follows the dancers: [video frame, position from 0 (left) to 1 (right)].
// Each line is one shot. The slice glides between points and jumps at each new shot.
const VIDEO_FPS = 25;
const DANCER_PATH = [
  [[0, .50]],
  [[32, .50]],
  [[60, .48]],
  [[105, .60], [112, .63], [119, .57], [125, .47], [131, .42], [136, .45]],
  [[137, .50]],
  [[178, .53], [184, .62], [190, .61], [195, .50], [201, .40], [207, .47], [213, .52],
   [219, .61], [226, .58], [233, .53]],
  [[234, .45], [238, .56], [241, .68], [244, .73], [247, .71], [250, .64], [256, .53],
   [262, .43], [265, .38], [268, .42], [271, .60], [274, .72], [277, .64], [283, .52],
   [289, .41], [292, .34], [295, .27], [298, .22], [304, .18], [307, .26], [310, .42],
   [313, .60], [316, .74], [319, .80], [323, .82]],
  [[324, .50]],
  [[471, .54]],
  [[506, .46]],
  [[542, .47], [545, .42], [548, .42], [549, .60], [550, .61], [552, .52], [556, .49]],
];

/** Plays the video off screen and redraws each of its frames as coloured text. */
class AsciiPlayer {
  constructor({ onExit }) {
    const el = (id) => document.getElementById(id);
    this.onExit = onExit;
    this.overlay = el("dance");

    this.canvas = el("ascii");
    this.ctx = this.canvas.getContext("2d");
    this.sample = document.createElement("canvas");        // one pixel per character
    this.sampleCtx = this.sample.getContext("2d", { willReadFrequently: true });

    this.video = document.createElement("video");
    this.video.playsInline = true;
    this.video.preload = "auto";

    this.fill = CELL_FILL;
    this.active = false;
    this.ended = false;

    this.measureFont();
    this.watchFrames();
    this.bindEvents();
    this.forceWatching();
    this.ready = this.load();                              // game.js reports failures
  }

  // ------------------------------------------------------------- loading ---
  async load() {
    if (location.protocol === "file:") {
      throw new Error("The dance can't play because this page was opened directly. Close it, then double-click start_game.bat.");
    }
    // Phones and tablets draw fewer characters, so the small clip looks the same there.
    const isMobile = matchMedia("(pointer: coarse)").matches;
    for (const name of [...(isMobile ? [MOBILE_FILE] : []), CLIP_FILE, FULL_FILE]) {
      // Loading the whole file up front means playback never buffers or lags.
      const response = await fetch(encodeURIComponent(name), { cache: "no-cache" }).catch(() => null);
      if (!response?.ok) continue;
      const file = new Blob([await response.blob()], { type: "video/mp4" });
      const loaded = await new Promise((resolve) => {
        this.video.onloadeddata = () => resolve(true);
        this.video.onerror = () => resolve(false);
        this.video.src = URL.createObjectURL(file);
      });
      if (!loaded) continue;

      const { duration } = this.video;
      const isFull = duration >= WINDOW_END;
      this.from = isFull ? WINDOW_START : 0;
      this.to = isFull ? WINDOW_END : Math.min(duration, WINDOW_END - WINDOW_START);
      this.video.currentTime = this.from;
      return;
    }
    throw new Error(`The dance video is missing or can't play. Put ${CLIP_FILE} in the game folder and refresh.`);
  }

  /** Call inside a click: phones only let the video play sound later if it was started by a tap. */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.video.play().catch(() => {});
    this.video.pause();
  }

  // ------------------------------------------------------------ playback ---
  start() {
    this.active = true;
    this.ended = false;
    this.overlay.hidden = false;
    this.overlay.classList.remove("ended");
    this.overlay.focus();
    document.documentElement.requestFullscreen?.().catch(() => {});
    this.layout();
    this.video.currentTime = this.frameTime = this.from;
    this.play();
    this.tick();
  }

  play() {
    if (document.hidden) return;                           // resumes when they come back
    this.video.play().catch((error) => {
      if (error.name !== "NotAllowedError" || !this.active) return;
      this.setMuted(true);                                 // silent beats frozen
      this.video.play().catch(() => {});
    });
  }

  /** Keeps playback inside the window, and finishes at the end. */
  guard() {
    const { video } = this;
    if (!this.active || this.ended) return;
    if (video.currentTime < this.from) video.currentTime = this.from;
    if (video.currentTime < this.to && !video.ended) return;
    this.ended = true;
    video.pause();
    this.overlay.classList.add("ended");
    setTimeout(() => this.exit(), FADE_MS);
  }

  exit() {
    this.active = false;
    cancelAnimationFrame(this.raf);
    this.video.pause();
    this.video.currentTime = this.from;                    // ready for next time
    this.overlay.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    this.onExit();
  }

  /** The dance can't be skipped: anything that pauses it just starts it again. */
  forceWatching() {
    const { video } = this;
    const resume = () => { if (this.active && !this.ended && !video.ended) this.play(); };
    video.addEventListener("pause", resume);
    video.addEventListener("error", () => { if (this.active) this.exit(); });
    document.addEventListener("visibilitychange", () => {
      // Leaving the tab stops the clock, so it can't be waited out.
      if (document.hidden && this.active) video.pause();
      else resume();
    });
    // Ignore keyboard media keys and the browser's own media controls.
    for (const action of ["play", "pause", "stop", "seekto", "seekforward", "seekbackward"]) {
      try { navigator.mediaSession?.setActionHandler(action, () => {}); } catch { /* unsupported */ }
    }
  }

  /** Flags each new video frame, so 25 fps video is drawn 25 times a second, not 60. */
  watchFrames() {
    this.dirty = true;
    this.hasFrameEvents = "requestVideoFrameCallback" in this.video;
    if (!this.hasFrameEvents) return;
    const onFrame = (now, { mediaTime }) => {
      this.dirty = true;
      this.frameTime = mediaTime;                          // exact time of the visible frame
      this.video.requestVideoFrameCallback(onFrame);
    };
    this.video.requestVideoFrameCallback(onFrame);
  }

  /** Runs once per screen refresh while the dance is open. */
  tick() {
    if (!this.active) return;
    this.guard();
    if (!this.hasFrameEvents && !this.video.paused) {
      this.dirty = true;
      this.frameTime = this.video.currentTime;
    }
    if (this.dirty && !this.ended && this.video.readyState >= 2) this.render();
    this.raf = requestAnimationFrame(() => this.tick());
  }

  // ----------------------------------------------------------- rendering ---
  /** Measures the font: its cell shape, and how much ink each character has. */
  measureFont() {
    const size = 100;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size * 2;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.font = ASCII_FONT;
    this.advance = ctx.measureText("M").width / size;
    // Rows are packed to the height of a capital letter. Normal line spacing
    // would leave black bands between rows and blur the picture.
    this.capHeight = ctx.measureText("M").actualBoundingBoxAscent / size;
    this.lineHeight = this.capHeight * ROW_SPACING;

    const inks = [...RAMP].map((char) => {
      ctx.clearRect(0, 0, size * 2, size * 2);
      ctx.fillText(char, size / 2, size * 1.25);
      const { data } = ctx.getImageData(0, 0, size * 2, size * 2);
      let ink = 0;
      for (let i = 3; i < data.length; i += 4) ink += data[i];
      return { char, ink };
    });

    // Brightness 0-255 -> the character whose ink is closest to that brightness.
    const densest = Math.max(...inks.map((item) => item.ink));
    this.charFor = Array.from({ length: 256 }, (_, level) => {
      const target = (level / 255) ** DENSITY_GAMMA * densest;
      return inks.reduce((best, item) =>
        Math.abs(item.ink - target) < Math.abs(best.ink - target) ? item : best).char;
    });
  }

  /** Where the dancer is in the visible frame, from 0 (left) to 1 (right). */
  dancerPosition() {
    const frame = Math.floor((this.frameTime - this.from) * VIDEO_FPS + 0.01);
    const shot = DANCER_PATH.findLast(([[first]]) => first <= frame) ?? DANCER_PATH[0];
    const next = shot.findIndex(([at]) => at > frame);
    if (next < 1) return shot.at(next)[1];                 // before or after every point
    const [[a, x], [b, y]] = [shot[next - 1], shot[next]];
    return x + (y - x) * (frame - a) / (b - a);
  }

  /** Wide screens show the whole video; upright ones fill up with a tall slice of it. */
  layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const width = this.canvas.width = Math.round(this.overlay.clientWidth * dpr);
    const height = this.canvas.height = Math.round(this.overlay.clientHeight * dpr);
    const { videoWidth, videoHeight } = this.video;
    const upright = height > width;
    const aspect = upright ? width / height : videoWidth / videoHeight;
    this.sliceWidth = videoHeight * aspect;                // in video pixels
    this.columns = upright ? Math.round(width / dpr / UPRIGHT_CHAR_WIDTH) : COLUMNS;

    this.picW = Math.min(width, height * aspect);
    this.picH = this.picW / aspect;
    this.picX = (width - this.picW) / 2;
    this.picY = (height - this.picH) / 2;
    this.sample.width = this.columns;
    this.sample.height = this.rows = Math.round(this.columns / aspect * this.advance / this.lineHeight);
    this.sampleCtx.imageSmoothingEnabled = true;
    this.sampleCtx.imageSmoothingQuality = "high";

    this.fontSize = this.picW / this.columns / this.advance;
    this.ctx.font = ASCII_FONT.replace("100px", `${this.fontSize}px`);
    this.ctx.fontKerning = "none";
    // Small sizes may round the glyph width; scale each row so columns stay exact.
    this.stretch = this.picW / this.ctx.measureText("M".repeat(this.columns)).width;
    this.dirty = true;
  }

  render() {
    const { ctx, sampleCtx, columns, rows, picX, picY, picW, picH } = this;
    this.dirty = false;
    const { video, sliceWidth } = this;
    const spare = video.videoWidth - sliceWidth;           // 0 when the whole video shows
    const left = Math.min(Math.max(this.dancerPosition() * video.videoWidth - sliceWidth / 2, 0), spare);
    // Shrink the picture until 1 pixel = 1 character.
    sampleCtx.drawImage(video, left, 0, sliceWidth, video.videoHeight, 0, 0, columns, rows);
    const { data } = sampleCtx.getImageData(0, 0, columns, rows);

    // 1. Draw every row of characters in white.
    const rowHeight = picH / rows;
    const baseline = (rowHeight + this.capHeight * this.fontSize) / 2;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#fff";
    ctx.setTransform(this.stretch, 0, 0, 1, picX, picY);
    for (let y = 0, i = 0; y < rows; y++) {
      let line = "";
      for (let x = 0; x < columns; x++, i += 4) {
        line += this.charFor[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])];
      }
      ctx.fillText(line, 0, y * rowHeight + baseline);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 2. Recolour them: each character takes the exact RGB of its own pixel.
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(this.sample, picX, picY, picW, picH);
    if (this.fill) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.globalAlpha = this.fill;
      ctx.drawImage(this.sample, picX, picY, picW, picH);
      ctx.globalAlpha = 1;
    }
  }

  redraw() {
    this.layout();
    this.render();
  }

  // -------------------------------------------------------------- events ---
  setMuted(muted) { this.video.muted = muted; }

  bindEvents() {
    // These also fire when tick() is held up.
    this.video.addEventListener("timeupdate", () => this.guard());
    this.video.addEventListener("ended", () => this.guard());
    addEventListener("resize", () => { if (this.active) this.redraw(); });
    this.overlay.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (key === "m") this.setMuted(!this.video.muted);
      if (key === "b") { this.fill = this.fill ? 0 : CELL_FILL || 0.35; this.redraw(); }
    });
  }
}
