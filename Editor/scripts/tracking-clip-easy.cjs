// Makes a synthetic Veo-like test clip for Auto-follow (see src/analysis/__tests__/trackOffline.test.ts).
// Run from Editor/:  node scripts/tracking-clip-easy.cjs | ffmpeg -f rawvideo -pix_fmt rgb24 -s 1280x720 -r 25 -i - -c:v libx264 -crf 20 -pix_fmt yuv420p public/bench/veo-like.mp4 && mv truth.json public/bench/veo-like-truth.json
// Synthetic "Veo-like" footage: striped grass, panning camera, small players.
// Writes raw RGB frames to stdout and the target's true feet position to truth.json.
const W = 1280, H = 720, FPS = 25, SECONDS = 10
const fs = require('fs')
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const kit = { red: [200, 30, 40], blue: [40, 70, 200] }
// Players: world coordinates (pitch 2200 wide), feet position over time.
const players = [
  { kit: 'red', path: (t) => [500 + t * 95, 380 + 40 * Math.sin(t * 0.8)] },          // target
  { kit: 'red', path: (t) => [1350 - t * 60, 350 + t * 6] },                            // same-kit teammate crossing near the target ~ t 4.5
  { kit: 'blue', path: (t) => [700 + t * 40, 470 - t * 5] },
  { kit: 'blue', path: (t) => [900 + 20 * Math.sin(t), 300] },
  { kit: 'blue', path: (t) => [1100 + t * 30, 520] },
  { kit: 'red', path: (t) => [400, 560 - t * 10] },
  { kit: 'blue', path: (t) => [1500 - t * 20, 420 + t * 3] },
]
const pan = (t) => 250 + t * 70 + 60 * Math.sin(t * 0.9)   // camera follows play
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
    put(sx - 4, sy - 10, 3, 10, [30, 30, 30]); put(sx + 1, sy - 10, 3, 10, [30, 30, 30])
    put(sx - 6, sy - 16, 12, 6, [235, 235, 235])
    put(sx - 6, sy - 27, 12, 11, kit[p.kit])
    put(sx - 3, sy - 32, 6, 5, [225, 180, 150])
  }
  const [tx, ty] = players[0].path(t)
  truth.push({ t, x: (tx - px) / W, y: ty / H })
  fs.writeSync(1, frame)
}
fs.writeFileSync('truth.json', JSON.stringify(truth))
