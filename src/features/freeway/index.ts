/** Traffic on the freeways, their ramps and the two great bridges, including oncoming traffic in the riding lanes. Within about 900 m the cars are those of features/cars, beyond that simple ones (draw.ts). See docs/freeway.md. */
import { Encounters } from './visibility'
import { nearPatrol } from '../../core/patrolRange';
import type { Ctx, Feature } from '../../core/types'; import { rnd } from '../../core/shapes'; import { KINDS, colour } from '../cars/kinds'; import { quat } from '../cars/build'; import { busy, FADE, look, net, type Net, type Track } from './tracks'; import { Draw } from './draw';
import { blocks, drive, lanePosition, startDelay, type Block, type Late } from './follow';
import type { Solid } from '../../core/world';

// Keep the same identities through a pass. Wheel probes see a chain of
// overlapping discs along each visible vehicle, including on the bridges.
interface Body {
  id: number; x: number; y: number; z: number; yaw: number; speed: number;
  len: number; wide: number; high: number; discs: Solid[]; stamp: number;
}
const bodies = new Map<number, Body>();
let stamp = 0, sampled = 0, covered = 0
let encounters: Encounters
function body(id: number, kind: number, x: number, y: number, z: number, fx: number, fz: number, speed: number) {
  let car = bodies.get(id);
  if (!car) {
    const { len, wide, high } = KINDS[kind], count = Math.max(2, Math.ceil((len - wide) / (wide * .53)) + 1);
    car = { id, len, wide, high, x, y, z, speed, yaw: 0, discs: [], stamp };
    bodies.set(id, car);
    for (let i = 0; i < count; i++) {
      const disc = { x, y, z, kind: 'car', r: wide / 2, ref: car };
      car.discs.push(disc);
      C.world.moving.add(disc);
    }
  }
  car.x = x; car.y = y; car.z = z; car.yaw = Math.atan2(fx, fz); car.speed = speed; car.stamp = stamp;
  for (let i = 0; i < car.discs.length; i++) {
    const d = (car.len - car.wide) * (i / (car.discs.length - 1) - .5), o = car.discs[i];
    o.x = x + fx * d; o.z = z + fz * d; o.y = y;
  }
}
const code = import.meta.glob('../cars/index.ts'), GAP = { high: 40, mid: 52, low: 80 }, FAR = { high: 3000, mid: 2200, low: 1000 }, Q = new Float32Array(4), X = [0, 0, 0], Y = [0, 0, 0], F = [0, 0, 0]; let N: Net | null = null, draw: Draw | null = null, fleet: any = null, near: Track[] = [], ox = 1e9, oz = 1e9, C: Ctx, share = 1;
/** By car: how late it is, for those that had to brake. */
const late = new Map<number, Late>(), boxes: any[] = [], list: Block[] = [], RIDER = { reserve: false, fixed: false, x: 0, y: 0, z: 0, sy: 0, cy: 1, speed: 0, len: 2.1, wide: .8 }, LEAD = { s: 0, half: 0, v: 0 }, SOLID = 75, spots: number[] = []; let told = 0;
/** For the police: does a freeway car stand or drive within r metres of here? */
const busyAt = (x: number, z: number, y: number, r: number) => { for (let i = 0; i < spots.length; i += 3) if (Math.abs(spots[i] - x) < r && Math.abs(spots[i + 2] - z) < r && Math.abs(spots[i + 1] - y) < 4) return true; return false; };
/** Everybody who is on the road and not a number: the rider, his crew, the patrols, their wrecks and roadblocks. */
function others() {
  const r = C.ride; RIDER.x = r.x; RIDER.y = r.y; RIDER.z = r.z; RIDER.sy = Math.sin(r.yaw); RIDER.cy = -Math.cos(r.yaw); RIDER.speed = r.speed; RIDER.fixed = RIDER.reserve = !!C.reserveStart;
  let n = 0; boxes[n++] = RIDER; for (const b of (C as any).traffic?.pack ?? []) boxes[n++] = b; boxes.length = n;
}
/** The cars close enough for real bodies, put into the fleet's list while it is being made. */
function close(dark: number, lit: number) {
  if (!N || !fleet) return; stamp++; sampled = C.time; const dt = Math.min(.1, Math.max(0, C.time - told)); told = C.time; others(); spots.length = 0; let most = 0; for (const l of late.values()) most = Math.max(most, l.lag); const R = fleet.far[3] * fleet.scale * 1.35, e = C.camera.position, P = N.p, time = C.time, ride = C.ride;
  if (draw) draw.lo.value = fleet.far[3] * fleet.scale
  // The view can widen without a camera move. Re-query before the distant
  // renderer hands a lane back, including the longer range for trucks.
  if (Math.hypot(e.x - ox, e.z - oz) + R > covered) {
    ox = e.x; oz = e.z; covered = R + 80
    near = look(N, ox, oz, covered)
  }
  for (const t of near) { blocks(t, P, boxes, list); const slow = list.length > 0 || late.size > 0; for (let i = 0; i < t.near.length; i += 2) {
    // from the front of the queue to its tail, so that everybody knows what the one ahead of him does
    const go = time * t.v, n = t.to - t.from, k0 = Math.floor((t.near[i] - go) / t.gap) - 1, k1 = Math.min(k0 + n - 1, Math.ceil((t.near[i + 1] - go + most) / t.gap) + 1); let lead: typeof LEAD | null = null; for (let k = k1; k >= k0; k--) {
      const c = t.from + ((k % n) + n) % n
      const prior = late.get(c)
      let s = prior ? lanePosition(N.at[c] + go, prior.lag, t.len) : (N.at[c] + go) % t.len, speed = t.v, brake = 0
      const pt = (t.start + Math.min(t.n - 1, Math.round(s / t.step))) * 4
      const nearby = (P[pt] - e.x) ** 2 + (P[pt + 2] - e.z) ** 2 < 180 ** 2
      if (!encounters.include(c, stamp, nearby, N.rank[c], share)) continue
      if (slow) {
        let was = prior; const half = KINDS[N.kind[c]].len / 2;
        if (C.reserveStart && was?.seen !== stamp) {
          const delay=startDelay(s,half,list)
          if(delay>0){
            was={lag:(was?.lag??0)+delay,v:0,acc:0,seen:-1}
            s=lanePosition(N.at[c]+go,was.lag,t.len)
          }
        }
        // A car at the start of the lane is behind one finishing its lap.
        if (lead && lead.s < s) lead = null;
        if (was?.seen !== stamp) { const now = drive(was, s, half, t.v, list, lead, dt); if (now) { now.seen = stamp; late.set(c, now); speed = now.v; brake = now.acc < -1 || now.v < .3 ? 1 : 0; } else if (was) late.delete(c); } else { speed = was.v; brake = was.acc < -1 ? 1 : 0; }
        if (late.has(c)) { LEAD.s = s; LEAD.half = half; LEAD.v = speed; lead = LEAD; } else lead = null;
        if (s < t.near[i] - t.gap || s > t.near[i + 1] + t.gap) continue;
      }
      const u = s / t.step, j = Math.min(u | 0, t.n - 2), f = u - j, o = (t.start + j) * 4; if (!P[o + 3] || !P[o + 7]) continue; const x = P[o] + (P[o + 4] - P[o]) * f, y = P[o + 1] + (P[o + 5] - P[o + 1]) * f, z = P[o + 2] + (P[o + 6] - P[o + 2]) * f;
      const g = (m: number, q: number) => { const w = (t.start + Math.min(t.n - 1, Math.max(0, m))) * 4 + q; return P[w]; }, d = (q: number) => (g(j + 1, q) - g(j - 1, q)) * (1 - f) + (g(j + 2, q) - g(j, q)) * f; let fx = d(0), fy = d(1), fz = d(2); const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const h = Math.hypot(fx, fz) || 1;
      let here = Math.min(1, s / FADE, (t.len - s) / FADE); // Fade ambient freeway streams before the last barricade.
      // The timed sprint reserves only the northbound carriageway.
      if (fz < -.5 && C.bridgeRace?.(x, z)) continue;
      const closures=(C as any).closures;
      if(closures&&(x>9440||z< -7030||z>7530))for(const q of closures){
        const a=q.x-x,b=q.z-z,dist=a*q.fx+b*q.fz;
        if(dist<65&&dist> -160&&Math.abs(a*q.fz-b*q.fx)<q.width+2.5)here=Math.min(here,(dist-15)/45);
      }
      if (here <= 0) continue;
      const rx = ride.x - x, rz = ride.z - z; spots.push(x, y, z);
      if (here >= .5 && (rx * rx + rz * rz < SOLID * SOLID && Math.abs(ride.y - y) < 8 || nearPatrol(C.patrolGroups, x, z)))
        body(c, N.kind[c], x, y, z, fx / h, fz / h, speed);
      X[0] = fz / h; X[1] = -(N.lean[t.start + j] * (1 - f) + N.lean[t.start + j + 1] * f); X[2] = -fx / h; F[0] = fx; F[1] = fy; F[2] = fz; { const d = X[0] * fx + X[1] * fy + X[2] * fz, m = 1 / Math.hypot(X[0] - fx * d, X[1] - fy * d, X[2] - fz * d); X[0] = (X[0] - fx * d) * m; X[1] = (X[1] - fy * d) * m; X[2] = (X[2] - fz * d) * m; } Y[0] = F[1] * X[2] - F[2] * X[1]; Y[1] = F[2] * X[0] - F[0] * X[2]; Y[2] = F[0] * X[1] - F[1] * X[0]; quat(X, Y, F, Q, 0); const kd = N.kind[c], sd = N.seed[c]; fleet.add(kd, x, y, z, Q, 0, colour(kd, rnd(sd, 6)) + Math.min(.998, rnd(sd, 7)), 0, s / KINDS[kd].r % 6.28318, lit | brake, here, false, 0, undefined, 0, c); if (lit) fleet.beam(kd, x, y, z, Q, dark * here, !!brake);
    } } }
  // out of sight nobody minds: those go by the clock again
  for (const [c, l] of late) if (l.seen !== stamp) late.delete(c);
  for (const [id, car] of bodies) if (car.stamp !== stamp) {
    for (const disc of car.discs) C.world.moving.delete(disc);
    bodies.delete(id);
  }
}
export const feature: Feature = {
  name: 'freeway',
  init(ctx) {
    C = ctx; (ctx as any).freewayAt = busyAt; (ctx as any).freewayCars = () => bodies.values(); for (const k in code) code[k]().then((m: any) => { const f = m.feature; fleet = f.fleet; (f.guests as Set<any>)?.add(close); }, () => {});
    ctx.wait(net(GAP[ctx.quality],ctx.graph).then(n => { N = n; encounters = new Encounters(n.cars); draw = new Draw(n, ctx.u.time, Math.min(n.cars, 9000)); draw.hi.value = FAR[ctx.quality]; ctx.scene.add(draw.root); Object.assign(feature, { net: n, draw }); }).catch(e => console.error('freeway', e)));
    ctx.on('quality', () => { if (draw) { draw.hi.value = FAR[ctx.quality]; draw.frame(1e9, 1e9); } });
  },
  // Cars were sampled at the previous render. Advance in physics time
  // between samples so a head-on pass cannot skip the bike on a slow frame.
  step(dt, ctx) {
    const elapsed = Math.min(dt, ctx.time - sampled);
    if (elapsed <= 0) return;
    sampled += elapsed;
    for (const car of bodies.values()) {
      const dx = Math.sin(car.yaw) * car.speed * elapsed, dz = Math.cos(car.yaw) * car.speed * elapsed;
      car.x += dx; car.z += dz;
      for (const o of car.discs) { o.x += dx; o.z += dz; }
    }
  },
  frame(_dt, ctx) {
    share = Math.fround(busy(ctx.hour ?? 12)); if (!draw) return; const cam = ctx.camera, dark = ctx.night ?? 0; draw.share.value = share; draw.night.value = dark; draw.lamps.visible = dark > .04; draw.road.visible = dark > .04 && ctx.quality !== 'low'; draw.lo.value = fleet?.ready ? fleet.far[3] * fleet.scale : 0; draw.px.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, ctx.renderer.domElement.height); draw.frame(cam.position.x, cam.position.z);
  }
};
