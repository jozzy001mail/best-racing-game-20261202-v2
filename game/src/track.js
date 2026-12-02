// Harbour Loop: a closed circuit built from a Catmull-Rom spline through control points.
// The track is a sampled centreline; cars measure progress and off-track distance against it.
import { clamp, makeRng } from './random.js';

// Control points of the loop (canvas is 960 x 600). Start/finish sits on the bottom straight.
const CONTROL = [
  [210, 500], [190, 330], [210, 190], [330, 120], [520, 105],
  [680, 135], [790, 230], [800, 360], [700, 470], [560, 505],
  [470, 440], [380, 505],
];
export const ROAD_HALF = 52; // half the asphalt width, px
export const SAMPLES = 720; // centreline samples around the loop

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into evenly indexed points with headings and cumulative distance.
function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  const per = SAMPLES / n;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < per; k++) pts.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  let total = 0;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    const heading = Math.atan2(dy, dx);
    out.push({ x: a[0], y: a[1], heading, dist: total });
    total += seg;
  }
  return { points: out, length: total };
}

export const TRACK = buildTrack();

// Nearest centreline sample to (x, y), searching around a hint index for speed.
export function nearestSample(x, y, hint = 0) {
  const pts = TRACK.points;
  let best = hint;
  let bestD = Infinity;
  // Coarse sweep every 12th sample, then refine around the winner.
  for (let i = 0; i < pts.length; i += 12) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  for (let k = -14; k <= 14; k++) {
    const i = (best + k + pts.length) % pts.length;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Progress along the loop in px, continuous across the start line.
export function progressOf(sampleIndex, lap) {
  return lap * TRACK.length + TRACK.points[sampleIndex].dist;
}

// How far a point ahead on the centreline is, for AI steering targets.
export function pointAhead(index, aheadPx) {
  const pts = TRACK.points;
  const step = TRACK.length / pts.length;
  const jump = Math.round(aheadPx / step);
  return pts[(index + jump) % pts.length];
}

// ---- rendering -------------------------------------------------------------

const GRASS_A = '#3d8b40';
const GRASS_B = '#357c38';

export function drawTrack(ctx) {
  const W = 960;
  const H = 600;
  // Grass with a subtle checker of mowing stripes.
  ctx.fillStyle = GRASS_A;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = GRASS_B;
  for (let x = 0; x < W; x += 120) ctx.fillRect(x, 0, 60, H);

  // Decorations: tyre stacks, trees and a grandstand, placed clear of the asphalt.
  // Spots are fixed at load so they never shimmer between frames.
  drawDecor(ctx);

  const pts = TRACK.points;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };

  // Kerb: wide red/white edge under the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = ROAD_HALF * 2 + 14;
  ctx.stroke();

  // Asphalt.
  path();
  ctx.strokeStyle = '#3a3f47';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();

  // Centre dashes.
  ctx.setLineDash([26, 30]);
  path();
  ctx.strokeStyle = 'rgba(240, 240, 210, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);

  // Edge lines.
  path();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawStartLine(ctx);
}

function drawStartLine(ctx) {
  // Checkered start/finish line across the road at sample 0 (bottom straight).
  const p = TRACK.points[0];
  const nx = Math.cos(p.heading + Math.PI / 2);
  const ny = Math.sin(p.heading + Math.PI / 2);
  const cell = 11.5;
  for (let r = -1; r <= 1; r++) {
    for (let c = 0; c < 8; c++) {
      const off = -ROAD_HALF + c * cell;
      const along = r * 8;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(p.x + nx * off + Math.cos(p.heading) * along - 4, p.y + ny * off + Math.sin(p.heading) * along - 4, 9, 9);
    }
  }
}

// Fixed decoration spots, drawn from one seeded shuffle at load.
const DECOR_SPOTS = (() => {
  const rng = makeRng(20261202);
  const spots = [];
  for (let i = 0; i < 46; i++) {
    const x = 30 + rng() * 900;
    const y = 30 + rng() * 540;
    const { dist } = nearestSample(x, y, 0);
    if (dist > ROAD_HALF + 34) spots.push([x, y]);
  }
  return spots;
})();

function drawDecor(ctx) {
  // Trees (green circles with a darker ring) and tyre stacks, kept off the road.
  const spots = DECOR_SPOTS;
  for (const [x, y] of spots.slice(0, 22)) {
    ctx.fillStyle = '#1f6b2a';
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f9e3e';
    ctx.beginPath(); ctx.arc(x - 2, y - 2, 9, 0, Math.PI * 2); ctx.fill();
  }
  for (const [x, y] of spots.slice(22, 30)) {
    ctx.fillStyle = '#151515';
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Grandstand along the top straight.
  ctx.fillStyle = '#5a6270';
  ctx.fillRect(330, 34, 220, 26);
  ctx.fillStyle = '#7d8593';
  for (let i = 0; i < 10; i++) ctx.fillRect(336 + i * 21, 38, 14, 18);
  ctx.fillStyle = '#e8b93c';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HARBOUR LOOP', 440, 30);
  ctx.textAlign = 'left';
}

export { clamp };
