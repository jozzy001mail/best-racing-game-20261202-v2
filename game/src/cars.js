// Cars: arcade physics for the player and racing-line AI for the rivals.
import { TRACK, nearestSample, pointAhead, ROAD_HALF } from './track.js';
import { angleDiff, clamp, lerp } from './random.js';

export const MAX_SPEED = 340; // px/s, about 250 km/h on the HUD scale
export const CAR_W = 34;
export const CAR_H = 19;

export function makeCar(opts) {
  return {
    name: opts.name,
    color: opts.color,
    accent: opts.accent,
    isPlayer: !!opts.isPlayer,
    x: opts.x,
    y: opts.y,
    angle: opts.angle,
    speed: 0,
    lap: 0, // 0 = still on the grid behind the line; crossing it starts lap 1
    sample: 0,
    progress: 0,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStart: 0,
    bestLap: null,
    offTrack: false,
    // AI tuning
    pace: opts.pace ?? 1,
    lateral: opts.lateral ?? 0,
    steer: 0,
  };
}

// Place the four cars on the grid behind the start line, player at the back.
export function gridCars() {
  const start = TRACK.points[0];
  const back = Math.cos(start.heading);
  const sideX = Math.cos(start.heading + Math.PI / 2);
  const sideY = Math.sin(start.heading + Math.PI / 2);
  const mk = (row, col, def) => {
    const d = 34 + row * 44;
    const lat = (col === 0 ? -20 : 20);
    return makeCar({
      ...def,
      x: start.x - back * d + sideX * lat,
      y: start.y - Math.sin(start.heading) * d + sideY * lat,
      angle: start.heading,
      sample: 0,
    });
  };
  return [
    mk(0, 0, { name: 'YOU', color: '#e8392e', accent: '#ffd23e', isPlayer: true }),
    mk(0, 1, { name: 'VEX', color: '#2e7de8', accent: '#ffffff', pace: 0.965, lateral: -14 }),
    mk(1, 0, { name: 'NOVA', color: '#f2a007', accent: '#222222', pace: 0.945, lateral: 16 }),
    mk(1, 1, { name: 'ORBIT', color: '#8b46e8', accent: '#ffffff', pace: 0.925, lateral: -8 }),
  ];
}

function updateLap(car, now) {
  const { index, dist } = nearestSample(car.x, car.y, car.sample);
  const prev = car.sample;
  car.sample = index;
  car.offTrack = dist > ROAD_HALF;
  // Crossing the start line forward: sample wraps from the end of the loop to 0.
  if (prev > TRACK.points.length - 40 && index < 40 && car.speed > 20) {
    if (car.lap === 0) {
      // First crossing: the race proper starts, no lap time to record.
      car.lap = 1;
      car.lapStart = now;
    } else {
      const lapTime = now - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap += 1;
      car.lapStart = now;
      if (car.lap > 3 && !car.finished) {
        car.finished = true;
        car.finishTime = now;
      }
    }
  }
  car.progress = (car.lap - 1) * TRACK.length + TRACK.points[index].dist;
  if (car.finished) car.progress += 1e6; // finished cars sort ahead
}

// Player input: {up, down, left, right} booleans.
export function stepPlayer(car, input, dt, now) {
  const accel = 300;
  const brake = 460;
  const drag = 0.55;
  const grip = car.offTrack ? 0.45 : 1;
  if (input.up) car.speed += accel * grip * dt;
  if (input.down) car.speed -= (car.speed > 5 ? brake : 190) * dt;
  if (!input.up && !input.down) car.speed -= Math.sign(car.speed) * 140 * dt;
  const cap = car.offTrack ? 175 : MAX_SPEED;
  car.speed = clamp(car.speed, -90, cap);
  if (Math.abs(car.speed) < 4 && !input.up && !input.down) car.speed = 0;
  // Steering bites harder at speed, less when crawling.
  const steerAuthority = clamp(Math.abs(car.speed) / 170, 0, 1) * 2.5;
  const dir = car.speed >= 0 ? 1 : -1;
  if (input.left) car.angle -= steerAuthority * dir * dt;
  if (input.right) car.angle += steerAuthority * dir * dt;
  // A touch of drift: the nose follows the steering, the body lags a little.
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  car.speed -= car.speed * drag * dt * 0.12;
  updateLap(car, now);
}

// AI: chase a point ahead on the racing line, ease off for tight corners.
export function stepAI(car, dt, now, rng) {
  const pts = TRACK.points;
  const look = 90 + Math.abs(car.speed) * 0.32;
  const target = pointAhead(car.sample, look);
  const tx = target.x + Math.cos(target.heading + Math.PI / 2) * car.lateral;
  const ty = target.y + Math.sin(target.heading + Math.PI / 2) * car.lateral;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(car.angle, want);
  const steerRate = 2.9;
  car.angle += clamp(diff, -steerRate * dt, steerRate * dt);
  // Corner speed: slow when the road ahead bends sharply.
  const ahead = pts[(car.sample + 90) % pts.length];
  const bend = Math.abs(angleDiff(pts[car.sample].heading, ahead.heading));
  const cornerCap = lerp(MAX_SPEED, 190, clamp(bend / 1.1, 0, 1));
  const targetSpeed = cornerCap * car.pace;
  if (car.speed < targetSpeed) car.speed += 300 * dt;
  else car.speed -= 420 * dt;
  car.speed = clamp(car.speed, 0, MAX_SPEED);
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  updateLap(car, now);
}

// Soft circle push-apart so cars do not overlap.
export function separate(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.fillRect(-CAR_W / 2 + 2, -CAR_H / 2 + 3, CAR_W, CAR_H);
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR_W / 2, -CAR_H / 2, CAR_W, CAR_H, 6);
  ctx.fill();
  // Nose stripe + cockpit.
  ctx.fillStyle = car.accent;
  ctx.fillRect(CAR_W / 2 - 9, -CAR_H / 2 + 3, 6, CAR_H - 6);
  ctx.fillStyle = '#101418';
  roundRect(ctx, -6, -CAR_H / 2 + 4, 12, CAR_H - 8, 3);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(-CAR_W / 2 + 2, -CAR_H / 2 - 3, 9, 4);
  ctx.fillRect(-CAR_W / 2 + 2, CAR_H / 2 - 1, 9, 4);
  ctx.fillRect(CAR_W / 2 - 11, -CAR_H / 2 - 3, 9, 4);
  ctx.fillRect(CAR_W / 2 - 11, CAR_H / 2 - 1, 9, 4);
  ctx.restore();
  // Name tag above rivals.
  if (!car.isPlayer) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.font = 'bold 10px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(car.name, car.x, car.y - 18);
    ctx.textAlign = 'left';
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
