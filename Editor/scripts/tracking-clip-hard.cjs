// Harder clip: smaller players, a same-kit team-mate crossing the target, an opponent in front, fast camera swings.
// Run from Editor/:  node scripts/tracking-clip-hard.cjs | ffmpeg -f rawvideo -pix_fmt rgb24 -s 1280x720 -r 25 -i - -c:v libx264 -crf 32 -pix_fmt yuv420p public/bench/veo-hard.mp4 && mv truth.json public/bench/veo-hard-truth.json
// Synthetic "Veo-like" footage: striped grass, panning camera, small players.
// Writes raw RGB frames to stdout and the target's true feet position to truth.json.
const W = 1280, H = 720, FPS = 25, SECONDS = 10, S = 0.6 // far side: players 60% size
const fs = require('fs')
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const kit = { red: [200, 30, 40], blue: [40, 70, 200] }
// Players: world coordinates (pitch 2200 wide), feet position over time.
const target = (t) => [500 + t * 95, 300 + 40 * Math.sin(t * 0.8)]
const players = [
  { kit: 'red', path: target },                                                          // target
  { kit: 'red', path: (t) => { const [x, y] = target(4.5); return [x + (4.5 - t) * 110, y + (t - 4.5) * 4] } }, // same-kit team-mate runs straight through the target at 4.5 s
  { kit: 'blue', path: (t) => { const [x, y] = target(7); return [x - 20 + (7 - t) * -90, y + 6] } },            // opponent passes just in front at 7 s
  { kit: 'blue', path: (t) => [700 + t * 40, 470 - t * 5] },
  { kit: 'blue', path: (t) => [900 + 20 * Math.sin(t), 300] },
  { kit: 'blue', path: (t) => [1100 + t * 30, 520] },
  { kit: 'red', path: (t) => [400, 560 - t * 10] },
  { kit: 'blue', path: (t) => [1500 - t * 20, 420 + t * 3] },
]
const pan = (t) => 250 + t * 70 + 140 * Math.sin(t * 1.6) // faster camera swings   // camera follows play
const frame = Buffer.alloc(W * H * 3)
const truth = []
for (let f = 0; f < FPS * SECONDS; f++) {
  const t = f / FPS, px = pan(t)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const stripe = Math.floor((x + px) / 110) % 2 ? 1.08 : 0.94
    const n = (rnd() - 0.5) * 26
    const i = (y * W + x) * 3
    frame[i] = Math.max(0, Math.min(255, 50 * stripe + n)); frame[i + 1] = Math.max(0, Math.min(255, 125 * stripe + n)); frame[i + 2] = Math.max(0, Math.min(255, 45 * stripe + n))
  }
  for (const p of players) {
    const [wx, wy] = p.path(t); const sx = Math.round(wx - px), sy = Math.round(wy)
    // 12 px wide, 30 px tall: shorts (white), shirt (kit), head (skin), feet at (sx, sy)
    const put = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 3; frame[i] = c[0]; frame[i + 1] = c[1]; frame[i + 2] = c[2] } }
    const q = (v) => Math.round(v * S)
    put(sx - q(4), sy - q(10), q(3), q(10), [30, 30, 30]); put(sx + q(1), sy - q(10), q(3), q(10), [30, 30, 30])
    put(sx - q(6), sy - q(16), q(12), q(6), [235, 235, 235])
    put(sx - q(6), sy - q(27), q(12), q(11), kit[p.kit])
    put(sx - q(3), sy - q(32), q(6), q(5), [225, 180, 150])
  }
  const [tx, ty] = players[0].path(t)
  truth.push({ t, x: (tx - px) / W, y: ty / H })
  fs.writeSync(1, frame)
}
fs.writeFileSync('truth.json', JSON.stringify(truth))
