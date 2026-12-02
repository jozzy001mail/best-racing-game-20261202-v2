// Turbo Drift GP — top-down 2D racing: 3 laps around Harbour Loop against 3 rivals.
// States: title -> countdown -> racing -> finished. `?shot=start|play|end&seed=N`
// renders a fixed deterministic frame for screenshots.
import { TRACK, drawTrack } from './track.js';
import { gridCars, stepPlayer, stepAI, separate, drawCar, MAX_SPEED } from './cars.js';
import { makeRng, clamp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 960;
const H = 600;
const TOTAL_LAPS = 3;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1');

let state = 'title'; // title | countdown | racing | paused | finished
let cars = gridCars();
let player = cars[0];
let raceTime = 0; // seconds since GO
let countdownT = 0;
let countdownShown = '3';
let keys = {};
let lastTs = 0;
let raceSeed = 7;
let flash = 0; // off-track warning flash

function resetRace() {
  cars = gridCars();
  player = cars[0];
  raceTime = 0;
  countdownT = 3.6;
  countdownShown = '3';
  state = 'countdown';
  raceSeed = 7;
}

function fmtTime(sec) {
  if (sec === null || sec === undefined || !isFinite(sec)) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function positionOf(car) {
  const sorted = [...cars].sort((a, b) => b.progress - a.progress);
  return sorted.indexOf(car) + 1;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

// ---- deterministic screenshot states ---------------------------------------

function applyShot() {
  if (!shot) return;
  // Fixed mid-race scene: player chasing VEX through the top hairpin, lap 2.
  const place = (car, sampleIdx, lateral, speed) => {
    const p = TRACK.points[sampleIdx % TRACK.points.length];
    const nx = Math.cos(p.heading + Math.PI / 2);
    const ny = Math.sin(p.heading + Math.PI / 2);
    car.x = p.x + nx * lateral;
    car.y = p.y + ny * lateral;
    car.angle = p.heading;
    car.sample = sampleIdx % TRACK.points.length;
    car.speed = speed;
    car.lap = 2;
    car.lapStart = 42.1;
    car.lapTimes = [58.42];
    car.bestLap = 58.42;
    car.progress = TRACK.length + TRACK.points[car.sample].dist;
  };
  if (shot === 'start') {
    state = 'countdown';
    countdownT = 2.4;
    countdownShown = '3';
    raceTime = 0;
  } else if (shot === 'play') {
    state = 'racing';
    raceTime = 87.35;
    place(cars[1], 430, -14, 372); // VEX ahead
    place(cars[0], 388, 10, 396); // player closing in
    place(cars[2], 340, 16, 355);
    place(cars[3], 300, -8, 348);
    player.lapTimes = [61.05];
    player.bestLap = 61.05;
  } else if (shot === 'end') {
    state = 'finished';
    raceTime = 184.62;
    place(cars[0], 40, 0, 0);
    place(cars[1], 660, -14, 0);
    place(cars[2], 610, 16, 0);
    place(cars[3], 540, -8, 0);
    for (const c of cars) {
      c.finished = true;
      c.lap = 4;
      c.lapTimes = [58.42, 61.10, 59.87];
      c.bestLap = 58.42;
      c.progress = 3 * TRACK.length + (c.isPlayer ? 900 : 0);
    }
    cars[0].finishTime = 184.62;
    cars[1].finishTime = 187.90;
    cars[2].finishTime = 191.44;
    cars[3].finishTime = 195.03;
    cars[0].lapTimes = [61.05, 62.40, 61.17];
    cars[0].bestLap = 61.05;
    cars[1].bestLap = 58.42;
    cars[2].bestLap = 59.31;
    cars[3].bestLap = 60.18;
  }
}

// ---- input ------------------------------------------------------------------

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ' || e.key === 'Enter') {
    if (state === 'title') resetRace();
    else if (state === 'finished') resetRace();
  }
  if (e.key.toLowerCase() === 'r' && (state === 'racing' || state === 'paused' || state === 'finished')) resetRace();
  if (e.key.toLowerCase() === 'p') {
    if (state === 'racing') state = 'paused';
    else if (state === 'paused') state = 'racing';
  }
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function readInput() {
  return {
    up: !!(keys['arrowup'] || keys['w']),
    down: !!(keys['arrowdown'] || keys['s']),
    left: !!(keys['arrowleft'] || keys['a']),
    right: !!(keys['arrowright'] || keys['d']),
  };
}

// ---- update -----------------------------------------------------------------

function step(dt) {
  if (state === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT - 0.6);
    countdownShown = countdownT <= 0.6 ? 'GO!' : String(Math.max(1, n));
    if (countdownT <= 0) {
      state = 'racing';
      for (const c of cars) c.lapStart = 0;
    }
    return;
  }
  if (state !== 'racing') return;
  raceTime += dt;
  const input = readInput();
  stepPlayer(player, input, dt, raceTime);
  for (const c of cars) if (!c.isPlayer) stepAI(c, dt, raceTime, makeRng(raceSeed++));
  separate(cars);
  if (player.offTrack) flash = 0.35;
  else flash = Math.max(0, flash - dt);
  if (player.finished) state = 'finished';
}

// ---- render -----------------------------------------------------------------

function drawHUD() {
  const kmh = Math.round(Math.abs(player.speed) / MAX_SPEED * 250);
  ctx.textAlign = 'left';
  // Speed + lap panel (top left).
  panel(12, 12, 218, 108);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px Verdana, sans-serif';
  ctx.fillText(`${kmh}`, 26, 52);
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('km/h', 96, 50);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText(`LAP ${Math.max(1, Math.min(player.lap, TOTAL_LAPS))} / ${TOTAL_LAPS}`, 26, 82);
  ctx.fillText(`${ordinal(positionOf(player))}  /  4`, 26, 106);
  // Times panel (top right).
  panel(W - 230, 12, 218, 108);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(`TIME   ${fmtTime(raceTime)}`, W - 216, 38);
  ctx.fillText(`BEST   ${fmtTime(player.bestLap)}`, W - 216, 64);
  ctx.fillText(`LAST   ${fmtTime(player.lapTimes[player.lapTimes.length - 1])}`, W - 216, 90);
  if (player.offTrack) {
    ctx.fillStyle = flash > 0.15 ? '#ff5040' : '#ffb020';
    ctx.font = 'bold 18px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — SLOW!', W / 2, 40);
    ctx.textAlign = 'left';
  }
  drawMinimap();
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 14, 30, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap() {
  const mw = 150;
  const mh = 94;
  const x0 = W - mw - 14;
  const y0 = H - mh - 14;
  panel(x0 - 6, y0 - 6, mw + 12, mh + 12);
  const sx = mw / W;
  const sy = mh / H;
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < TRACK.points.length; i++) {
    const p = TRACK.points[i];
    if (i === 0) ctx.moveTo(x0 + p.x * sx, y0 + p.y * sy);
    else ctx.lineTo(x0 + p.x * sx, y0 + p.y * sy);
  }
  ctx.closePath();
  ctx.stroke();
  for (const c of cars) {
    ctx.fillStyle = c.isPlayer ? '#ffd23e' : c.color;
    ctx.beginPath();
    ctx.arc(x0 + c.x * sx, y0 + c.y * sy, c.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6, 10, 24, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px Verdana, sans-serif';
  ctx.fillText('TURBO DRIFT GP', W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px Verdana, sans-serif';
  ctx.fillText('Harbour Loop  ·  3 laps  ·  4 cars', W / 2, 240);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '18px Verdana, sans-serif';
  ctx.fillText('Arrow keys / WASD to drive — stay on the asphalt,', W / 2, 300);
  ctx.fillText('overtake VEX, NOVA and ORBIT, and take the chequered flag first.', W / 2, 328);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText('Press SPACE to start', W / 2, 400);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillText('P pause  ·  R restart  ·  first across the line after 3 laps wins', W / 2, 440);
  ctx.textAlign = 'left';
}

function drawCountdown() {
  ctx.textAlign = 'center';
  ctx.fillStyle = countdownShown === 'GO!' ? '#37d67a' : '#ffd23e';
  ctx.font = 'bold 92px Verdana, sans-serif';
  ctx.fillText(countdownShown, W / 2, H / 2 - 40);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('Get ready…', W / 2, H / 2 + 10);
  ctx.textAlign = 'left';
}

function drawResults() {
  ctx.fillStyle = 'rgba(6, 10, 24, 0.82)';
  ctx.fillRect(0, 0, W, H);
  const sorted = [...cars].sort((a, b) => (a.finishTime ?? 1e9) - (b.finishTime ?? 1e9));
  ctx.textAlign = 'center';
  const won = sorted[0].isPlayer;
  ctx.fillStyle = won ? '#37d67a' : '#ffd23e';
  ctx.font = 'bold 46px Verdana, sans-serif';
  ctx.fillText(won ? 'YOU WIN!' : `${ordinal(positionOf(player))} PLACE`, W / 2, 110);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText(`Harbour Loop — ${TOTAL_LAPS} laps`, W / 2, 150);
  // Results table.
  const x0 = W / 2 - 260;
  const y0 = 190;
  panel(x0, y0, 520, 40 + sorted.length * 44);
  ctx.font = 'bold 18px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('POS', x0 + 20, y0 + 28);
  ctx.fillText('DRIVER', x0 + 100, y0 + 28);
  ctx.fillText('BEST LAP', x0 + 260, y0 + 28);
  ctx.fillText('TOTAL', x0 + 400, y0 + 28);
  sorted.forEach((c, i) => {
    const y = y0 + 28 + (i + 1) * 44;
    ctx.fillStyle = c.isPlayer ? '#ffd23e' : '#fff';
    ctx.fillText(`${i + 1}`, x0 + 20, y);
    ctx.fillStyle = c.color;
    ctx.fillRect(x0 + 62, y - 14, 22, 12);
    ctx.fillStyle = c.isPlayer ? '#ffd23e' : '#fff';
    ctx.fillText(c.name, x0 + 100, y);
    ctx.fillText(fmtTime(c.bestLap), x0 + 260, y);
    ctx.fillText(fmtTime(c.finishTime), x0 + 400, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('Press SPACE to race again', W / 2, y0 + 60 + sorted.length * 44 + 30);
  ctx.textAlign = 'left';
}

function drawPaused() {
  ctx.fillStyle = 'rgba(6, 10, 24, 0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px Verdana, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2);
  ctx.font = '18px Verdana, sans-serif';
  ctx.fillText('Press P to resume', W / 2, H / 2 + 40);
  ctx.textAlign = 'left';
}

function render() {
  drawTrack(ctx);
  for (const c of cars) drawCar(ctx, c);
  if (state === 'racing' || state === 'paused' || state === 'countdown') drawHUD();
  if (state === 'title') drawTitle();
  if (state === 'countdown') drawCountdown();
  if (state === 'paused') drawPaused();
  if (state === 'finished') drawResults();
}

// ---- loop -------------------------------------------------------------------

function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  if (!shot) step(dt);
  render();
  if (!shot) requestAnimationFrame(frame);
}

applyShot();

// Debug handle for automated play-tests (read-only snapshot of race state).
window.TURBO_DRIFT_GP = {
  get state() { return state; },
  get raceTime() { return raceTime; },
  get player() {
    return { lap: player.lap, speed: player.speed, progress: player.progress, finished: player.finished, x: player.x, y: player.y };
  },
  get standings() {
    return [...cars].sort((a, b) => b.progress - a.progress).map((c) => ({ name: c.name, lap: c.lap, finished: c.finished }));
  },
};

if (shot) {
  lastTs = 0;
  render();
} else {
  requestAnimationFrame((ts) => { lastTs = ts; requestAnimationFrame(frame); });
}
