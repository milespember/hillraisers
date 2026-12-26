/** Drivers for the freeway cars near the rider. A freeway car is only a number that runs along its lane by the clock, so it used to go
 *  straight through whatever stood there: a patrol, a wreck, a roadblock, the crew, a rider at a halt. Here each one near the rider may fall
 *  behind its number by some metres (`lag`), queue behind whoever is in the way, and win those metres back afterwards. No three.js in here. */
export interface Late { /** Metres behind its place by the clock. */ lag: number; /** Metres a second it really does. */ v: number; acc: number; seen: number }
/** Something in a lane: metres along it, half its length, its speed along the lane. */
export interface Block { reserve?: boolean; fixed?: boolean; s: number; half: number; v: number }
interface Box { reserve?: boolean; fixed?: boolean; x: number; y?: number; z: number; sy: number; cy: number; speed: number; len: number; wide: number }
interface Lane { start: number; n: number; step: number; len: number; v: number; near: number[]; box: [number, number, number, number] }
const { abs, floor, hypot, max, min, sqrt } = Math;
/** m/s²: pulls away, brakes in comfort, brakes for its life, brakes for somebody who comes the wrong way (he had better move). */
const PULL = 2.4, EASE = 3.6, HARD = 9, HEADON = 4;
/** Whoever stands or drives in this lane, among all of `boxes`. */
export function blocks(t: Lane, p: Float32Array, boxes: Box[], out: Block[]): Block[] {
  out.length = 0;
  for (const b of boxes) {
    if (b.x < t.box[0] - 8 || b.x > t.box[2] + 8 || b.z < t.box[1] - 8 || b.z > t.box[3] + 8) continue;
    let best = 1e9, s = 0, fx = 0, fz = 0;
    for (let q = 0; q < t.near.length; q += 2) for (let k = floor(t.near[q] / t.step), e = min(t.n - 2, floor(t.near[q + 1] / t.step)); k <= e; k++) {
      const o = (t.start + k) * 4, ax = p[o], az = p[o + 2]; if (abs(ax - b.x) > 24 || abs(az - b.z) > 24 || !p[o + 3] || !p[o + 7]) continue;
      const ux = p[o + 4] - ax, uz = p[o + 6] - az, l2 = ux * ux + uz * uz || 1, f = min(1, max(0, ((b.x - ax) * ux + (b.z - az) * uz) / l2)), d = hypot(b.x - ax - ux * f, b.z - az - uz * f);
      if (d >= best || b.y !== undefined && abs(p[o + 1] + (p[o + 5] - p[o + 1]) * f - b.y) > 3) continue;
      const l = sqrt(l2); best = d; s = (k + f) * t.step; fx = ux / l; fz = uz / l;
    }
    if (best > 9) continue; const along = abs(b.sy * fx + b.cy * fz), across = abs(b.sy * fz - b.cy * fx);
    // half of an ordinary car and a hand's breadth on its own side of the lane
    if (best > 1.25 + b.wide / 2 * along + b.len / 2 * across) continue;
    out.push({ s, reserve: b.reserve, fixed: b.fixed, half: b.len / 2 * along + b.wide / 2 * across, v: b.speed * (b.sy * fx + b.cy * fz) });
  }
  return out;
}
// A map start can put a stationary rider inside a moving stream. Queue
// affected cars behind the start while loading. Their normal following
// state keeps both meshes and collisions in the same place on release.
export function startDelay(s:number, half:number, list:Block[]) {
  let delay=0
  for(const b of list){
    if(!b.reserve)continue
    const gap=b.s-s, room=half+b.half
    if(gap>=-room-.5 && gap<room+2.6)delay=Math.max(delay,room+2.6-gap)
  }
  return delay
}
/** What one driver does about whoever is ahead of him: m/s². gap from bumper to bumper, u the other one's speed. */
export function foot(gap: number, v: number, u: number, want: number, headway: number): number {
  const free = 1 - (v / max(want, .1)) ** 4, keep = 2.6 + max(0, v * headway + v * (v - max(0, u)) / (2 * sqrt(PULL * EASE)));
  return min(PULL, max(u < -3 ? -HEADON : -HARD, PULL * (free - (keep / max(gap, .15)) ** 2)));
}
/** One car for dt seconds. Returns its state while it is late or braking, else null: it runs by the clock again. */
export function drive(was: Late | undefined, at: number, half: number, lane: number, list: Block[], ahead: { s: number; half: number; v: number } | null, dt: number): Late | null {
  const lag = was?.lag ?? 0, v = was?.v ?? lane, nose = at + half; let a = PULL, room = Infinity;
  const want = lane * (1 + min(.16, lag * .02));
  for (const b of list) {
    if (b.s < at) continue;
    const gap = b.s - b.half - nose;
    if (gap > 190) continue;
    if (b.fixed) room = min(room, gap);
    a = min(a, foot(gap, v, b.v, want, 1));
  }
  if (ahead) {
    const gap = ahead.s - ahead.half - nose;
    room = min(room, gap);
    a = min(a, foot(gap, v, ahead.v, want, .55));
  }
  if (!was && a > -.35) return null;
  a = min(a, (want - v) * 2);
  let u = max(0, v + a * dt), travel = (v + u) * .5 * dt;
  // A roadblock can appear inside the braking distance. Stop at contact
  // instead of integrating through a parked cruiser or the queue behind it.
  if (travel > room) {
    travel = max(0, room);
    u = 0;
    a = -HARD;
  }
  const late = lag + lane * dt - travel;
  if (late < .12 && late < lag && u >= lane - .6) return null; // a hand's breadth: nobody sees the last of it
  const st = was ?? { lag: 0, v, acc: 0, seen: 0 }; st.lag = max(0, late); st.v = late <= 0 ? min(u, lane) : u; st.acc = u ? a : -1.5; return st;
}

// Only the actual car crossing the end should wrap. A delayed vehicle can
// still be stationary in a queue when its scheduled position starts over.
export function lanePosition(scheduled: number, lag: number, length: number) {
  const s = (scheduled - lag) % length;
  return s < 0 ? s + length : s;
}
