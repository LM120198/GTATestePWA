/* Entidades: humanoides, veículos, trânsito, pedestres, capangas e polícia.
   Física arcade própria (determinística e simples de espelhar em Luau depois). */
import * as THREE from "three";
import type { Palette, VehicleDef } from "../content/bible";
import { ROAD_LINES, LAYOUT, PED_NAMES } from "../content/bible";
import { BLOCK_CENTERS } from "../content/bible";
import type { Collider } from "./city";
import { resolveCircle } from "./city";

export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}

/* ---------------- Humanoide procedural ---------------- */
export interface Humanoid {
  group: THREE.Group; torso: THREE.Mesh; head: THREE.Mesh;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  walk: (phase: number, amt: number) => void;
  raiseArms: (amt: number) => void;
}
const skinGeoCache = {
  torso: new THREE.BoxGeometry(0.52, 0.62, 0.3),
  head: new THREE.BoxGeometry(0.3, 0.32, 0.3),
  limb: new THREE.BoxGeometry(0.16, 0.62, 0.18),
  hair: new THREE.BoxGeometry(0.32, 0.12, 0.32),
};
export function makeHumanoid(p: Palette): Humanoid {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: p.skin, roughness: 0.85 });
  const shirt = new THREE.MeshStandardMaterial({ color: p.shirt, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: p.pants, roughness: 0.9 });
  const hairM = new THREE.MeshStandardMaterial({ color: p.hair, roughness: 1 });

  const torso = new THREE.Mesh(skinGeoCache.torso, shirt);
  torso.position.y = 1.16; torso.castShadow = true;
  const head = new THREE.Mesh(skinGeoCache.head, skin);
  head.position.y = 1.66; head.castShadow = true;
  const hair = new THREE.Mesh(skinGeoCache.hair, hairM);
  hair.position.y = 1.84;
  const mkLimb = (mat: THREE.Material, x: number, isArm: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, isArm ? 1.42 : 0.86, 0);
    const m = new THREE.Mesh(skinGeoCache.limb, mat);
    m.position.y = -0.3; m.castShadow = true;
    pivot.add(m);
    g.add(pivot);
    return pivot;
  };
  const armL = mkLimb(shirt, -0.36, true), armR = mkLimb(shirt, 0.36, true);
  const legL = mkLimb(pants, -0.14, false), legR = mkLimb(pants, 0.14, false);
  g.add(torso, head, hair);
  return {
    group: g, torso, head, armL, armR, legL, legR,
    walk: (phase, amt) => {
      const s = Math.sin(phase) * 0.8 * amt;
      legL.rotation.x = s; legR.rotation.x = -s;
      armL.rotation.x = -s * 0.8; armR.rotation.x = s * 0.8;
    },
    raiseArms: (amt) => { armL.rotation.x = -2.6 * amt; armR.rotation.x = -2.6 * amt; },
  };
}

/* ---------------- Jogador ---------------- */
export interface MoveInput { mx: number; mz: number; run: boolean; jump: boolean }
export class Player {
  h: Humanoid; pos: THREE.Vector3; vel = new THREE.Vector3();
  yaw = 0; phase = 0; onGround = true; radius = 0.45;
  constructor(palette: Palette) {
    this.h = makeHumanoid(palette);
    this.pos = this.h.group.position;
  }
  addTo(scene: THREE.Scene) { scene.add(this.h.group); }
  update(dt: number, input: MoveInput, camYaw: number, colliders: Collider[]) {
    const F = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const R = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
    const dir = new THREE.Vector3().addScaledVector(F, input.mz).addScaledVector(R, input.mx);
    const moving = dir.lengthSq() > 0.01;
    if (moving) dir.normalize();
    const speed = input.run ? 7.6 : 4.1;
    const target = dir.multiplyScalar(speed);
    this.vel.x += (target.x - this.vel.x) * Math.min(1, dt * 12);
    this.vel.z += (target.z - this.vel.z) * Math.min(1, dt * 12);
    if (input.jump && this.onGround) { this.vel.y = 7.6; this.onGround = false; }
    this.vel.y -= 21 * dt;
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y <= 0) { this.pos.y = 0; this.vel.y = 0; this.onGround = true; }
    resolveCircle(this.pos, this.radius, colliders);
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (hSpeed > 0.6) {
      this.yaw = lerpAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), dt * 12);
      this.phase += hSpeed * dt * 1.9;
      this.h.walk(this.phase, Math.min(1, hSpeed / 5));
    } else this.h.walk(this.phase, 0);
    this.h.group.rotation.y = this.yaw;
    return hSpeed;
  }
}

/* ---------------- Veículos ---------------- */
export interface CarMesh {
  group: THREE.Group; wheels: THREE.Object3D[]; frontWheels: THREE.Object3D[];
  headMat: THREE.MeshStandardMaterial; bodyMat: THREE.MeshStandardMaterial;
  sirenRed?: THREE.MeshStandardMaterial; sirenBlue?: THREE.MeshStandardMaterial;
}
const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12);
const wheelGeoMoto = new THREE.CylinderGeometry(0.34, 0.34, 0.14, 12);
export function makeCarMesh(def: VehicleDef): CarMesh {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.45, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: "#1c2126", roughness: 0.4, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: "#22333c", roughness: 0.15, metalness: 0.6 });
  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  const isMoto = def.kind === "moto";

  let L = 4.4, W = 2.0, H = 1.0;
  if (def.kind === "hatch") { L = 3.7; W = 1.9; H = 1.05; }
  if (def.kind === "kombi" || def.kind === "van") { L = 4.9; W = 2.15; H = 2.15; }
  if (def.kind === "police") { L = 4.5; W = 2.0; H = 1.05; }

  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), bodyMat);
  body.position.y = 0.62 + H / 2 - 0.4;
  body.castShadow = true;
  g.add(body);
  if (!isMoto) {
    const cabinH = def.kind === "kombi" || def.kind === "van" ? 0 : 0.72;
    if (cabinH) {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.34, cabinH, L * 0.5), glassMat);
      cabin.position.set(0, 0.62 + H - 0.4 + cabinH / 2 - 0.06, -L * 0.06);
      cabin.castShadow = true;
      g.add(cabin);
    }
  } else {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 1.3), bodyMat);
    tank.position.y = 1.02;
    g.add(tank);
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), darkMat);
    rider.position.set(0, 1.2, -0.6);
    g.add(rider);
  }
  const headMat = new THREE.MeshStandardMaterial({ color: "#ffe9b0", emissive: new THREE.Color("#ffe9b0"), emissiveIntensity: 0 });
  [[-1], [1]].forEach(([sx]) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
    hl.position.set(sx * (W / 2 - 0.3), 0.75, L / 2 + 0.01);
    g.add(hl);
  });
  const tailMat = new THREE.MeshStandardMaterial({ color: "#a02418", emissive: new THREE.Color("#ff3b2a"), emissiveIntensity: 0.4 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.14, 0.06), tailMat);
  tail.position.set(0, 0.85, -L / 2 - 0.01);
  g.add(tail);

  const wg = isMoto ? wheelGeoMoto : wheelGeo;
  const wpos: [number, number, boolean][] = isMoto
    ? [[0, L / 2 - 0.35, true], [0, -L / 2 + 0.35, false]]
    : [[-W / 2 + 0.12, L / 2 - 0.75, true], [W / 2 - 0.12, L / 2 - 0.75, true], [-W / 2 + 0.12, -L / 2 + 0.75, false], [W / 2 - 0.12, -L / 2 + 0.75, false]];
  wpos.forEach(([wx, wz, front]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, isMoto ? 0.34 : 0.38, wz);
    const w = new THREE.Mesh(wg, darkMat);
    w.rotation.z = Math.PI / 2;
    pivot.add(w);
    g.add(pivot);
    wheels.push(pivot);
    if (front) frontWheels.push(pivot);
  });

  const res: CarMesh = { group: g, wheels, frontWheels, headMat, bodyMat };
  if (def.kind === "police") {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.4), darkMat);
    bar.position.set(0, 1.75, -0.2);
    g.add(bar);
    const sirenRed = new THREE.MeshStandardMaterial({ color: "#ff2020", emissive: new THREE.Color("#ff2020"), emissiveIntensity: 0.4 });
    const sirenBlue = new THREE.MeshStandardMaterial({ color: "#2060ff", emissive: new THREE.Color("#2060ff"), emissiveIntensity: 0.4 });
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.3), sirenRed);
    r.position.set(-0.22, 1.86, -0.2);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.3), sirenBlue);
    b.position.set(0.22, 1.86, -0.2);
    g.add(r, b);
    res.sirenRed = sirenRed; res.sirenBlue = sirenBlue;
  }
  return res;
}

export interface VehicleInput { throttle: number; steer: number; brake: boolean }
export class Vehicle {
  def: VehicleDef; mesh: CarMesh; pos: THREE.Vector3;
  heading: number; speed = 0; radius: number; visible = true;
  occupied = false; isTraffic = false; isPolice = false;
  constructor(def: VehicleDef, x: number, z: number, heading: number) {
    this.def = def;
    this.mesh = makeCarMesh(def);
    this.pos = this.mesh.group.position;
    this.pos.set(x, 0, z);
    this.heading = heading;
    this.mesh.group.rotation.y = heading;
    this.radius = def.kind === "moto" ? 1.0 : def.kind === "kombi" || def.kind === "van" ? 2.3 : 1.9;
  }
  addTo(scene: THREE.Scene) { scene.add(this.mesh.group); }
  forward(out: THREE.Vector3): THREE.Vector3 { return out.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  update(dt: number, input: VehicleInput, colliders: Collider[]): boolean {
    const max = this.def.maxSpeed, acc = this.def.accel;
    if (input.throttle > 0) this.speed += acc * input.throttle * dt;
    else if (input.throttle < 0) this.speed += acc * 0.7 * input.throttle * dt;
    else this.speed *= 1 - Math.min(1, dt * 1.1);
    if (input.brake) this.speed *= 1 - Math.min(1, dt * 4.5);
    this.speed = Math.max(-8, Math.min(max, this.speed));
    if (Math.abs(this.speed) < 0.08 && input.throttle === 0) this.speed = 0;
    const grip = Math.min(1, Math.abs(this.speed) / 5) * (1 - (Math.abs(this.speed) / max) * 0.4);
    this.heading += input.steer * 2.0 * grip * dt * Math.sign(this.speed || 1);
    const F = this.forward(new THREE.Vector3());
    this.pos.addScaledVector(F, this.speed * dt);
    const hit = resolveCircle(this.pos, this.radius, colliders);
    if (hit && Math.abs(this.speed) > 6) this.speed *= 0.5;
    this.mesh.group.rotation.y = this.heading;
    this.mesh.wheels.forEach((w) => w.children[0].rotation.x += (this.speed * dt) / 0.38);
    const steerVis = input.steer * 0.45;
    this.mesh.frontWheels.forEach((w) => (w.rotation.y = steerVis));
    this.mesh.group.visible = this.visible;
    return hit;
  }
}

/* ---------------- Trânsito (grade de vias, pooling) ---------------- */
interface AICar { v: Vehicle; axis: "x" | "z"; line: number; dir: 1 | -1; handled: number; targetSpeed: number }
export class TrafficSystem {
  cars: AICar[] = [];
  scene: THREE.Scene;
  defs: VehicleDef[];
  constructor(scene: THREE.Scene, defs: VehicleDef[], count: number) {
    this.scene = scene;
    this.defs = defs;
    for (let i = 0; i < count; i++) {
      const def = defs[i % defs.length];
      const v = new Vehicle(def, 0, 0, 0);
      v.isTraffic = true;
      v.mesh.group.userData = { hitKind: "car" };
      v.addTo(scene);
      this.cars.push({ v, axis: "x", line: ROAD_LINES[1], dir: 1, handled: -1, targetSpeed: 8 + Math.random() * 3 });
      this.respawn(this.cars[i], new THREE.Vector3(0, 0, 0), true);
    }
  }
  setCount(n: number) {
    while (this.cars.length > n) this.cars.pop()!.v.mesh.group.removeFromParent();
    while (this.cars.length < n) {
      const def = this.defs[this.cars.length % this.defs.length];
      const v = new Vehicle(def, 0, 0, 0);
      v.isTraffic = true;
      v.mesh.group.userData = { hitKind: "car" };
      v.addTo(this.scene);
      const c: AICar = { v, axis: "x", line: ROAD_LINES[1], dir: 1, handled: -1, targetSpeed: 8 + Math.random() * 3 };
      this.cars.push(c);
      this.respawn(c, new THREE.Vector3(0, 0, 0), true);
    }
  }
  respawn(c: AICar, playerPos: THREE.Vector3, anywhere = false) {
    for (let tries = 0; tries < 20; tries++) {
      const axis: "x" | "z" = Math.random() < 0.5 ? "x" : "z";
      const line = ROAD_LINES[Math.floor(Math.random() * ROAD_LINES.length)];
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const t = (Math.random() * 2 - 1) * (LAYOUT.HALF - 12);
      const lane = axis === "x" ? line - 3.4 * dir : line + 3.4 * dir;
      const px = axis === "x" ? t : lane;
      const pz = axis === "x" ? lane : t;
      const d = Math.hypot(px - playerPos.x, pz - playerPos.z);
      if (!anywhere && (d < 60 || d > 150)) continue;
      c.axis = axis; c.line = line; c.dir = dir; c.handled = -1;
      c.v.pos.set(px, 0, pz);
      c.v.speed = c.targetSpeed * 0.6;
      return;
    }
  }
  update(dt: number, playerPos: THREE.Vector3, dyn: { x: number; z: number; r: number }[]) {
    for (const c of this.cars) {
      const v = c.v;
      const Fx = c.axis === "x" ? c.dir : 0;
      const Fz = c.axis === "z" ? c.dir : 0;
      // sensor de obstáculo à frente
      let blocked = false;
      const ax = v.pos.x + Fx * 7, az = v.pos.z + Fz * 7;
      for (const o of dyn) {
        if (Math.hypot(ax - o.x, az - o.z) < o.r + 2.6 || Math.hypot(v.pos.x + Fx * 3.4 - o.x, v.pos.z + Fz * 3.4 - o.z) < o.r + 1.4) { blocked = true; break; }
      }
      const target = blocked ? 0 : c.targetSpeed;
      v.speed += (target - v.speed) * Math.min(1, dt * (blocked ? 5 : 1.2));
      v.pos.x += Fx * v.speed * dt;
      v.pos.z += Fz * v.speed * dt;
      // convergência p/ faixa
      const lane = c.axis === "x" ? c.line - 3.4 * c.dir : c.line + 3.4 * c.dir;
      if (c.axis === "x") v.pos.z += (lane - v.pos.z) * Math.min(1, dt * 4);
      else v.pos.x += (lane - v.pos.x) * Math.min(1, dt * 4);
      const targetHeading = c.axis === "x" ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.dir > 0 ? 0 : Math.PI;
      v.heading = lerpAngle(v.heading, targetHeading, dt * 6);
      v.mesh.group.rotation.y = v.heading;
      v.mesh.wheels.forEach((w) => (w.children[0].rotation.x += (v.speed * dt) / 0.38));
      // cruzamentos: trocar de eixo
      const along = c.axis === "x" ? v.pos.x : v.pos.z;
      for (let k = 0; k < ROAD_LINES.length; k++) {
        if (Math.abs(along - ROAD_LINES[k]) < 1.6 && c.handled !== k) {
          c.handled = k;
          if (Math.random() < 0.42 && Math.abs(v.speed) > 2) {
            const ndir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
            const oldLine = c.line;
            c.axis = c.axis === "x" ? "z" : "x";
            c.dir = ndir;
            c.line = ROAD_LINES[k];
            if (c.axis === "x") { v.pos.x = oldLine; v.pos.z = ROAD_LINES[k]; }
            else { v.pos.z = oldLine; v.pos.x = ROAD_LINES[k]; }
          }
        }
      }
      if (Math.hypot(v.pos.x - playerPos.x, v.pos.z - playerPos.z) > 160) this.respawn(c, playerPos);
    }
  }
  getDynamics(): { x: number; z: number; r: number }[] {
    return this.cars.map((c) => ({ x: c.v.pos.x, z: c.v.pos.z, r: 2.2 }));
  }
}

/* ---------------- Pedestres ---------------- */
interface Ped { h: Humanoid; pos: THREE.Vector3; corner: number; block: [number, number]; speed: number; fleeT: number; phase: number; name: string }
const PALETTES: Palette[] = [
  { skin: "#8a5a3b", shirt: "#c96f4a", pants: "#2b3440", hair: "#17130f" },
  { skin: "#a9713f", shirt: "#5f88a5", pants: "#3d3a45", hair: "#4a3524" },
  { skin: "#6f4630", shirt: "#c9b458", pants: "#274043", hair: "#1f1b18" },
  { skin: "#c98e5f", shirt: "#7a9e7e", pants: "#33302e", hair: "#6b6b6b" },
  { skin: "#8a5a3b", shirt: "#b56576", pants: "#2c2f33", hair: "#2a1f16" },
];
export class PedSystem {
  peds: Ped[] = [];
  scene: THREE.Scene;
  constructor(scene: THREE.Scene) { this.scene = scene; }
  setCount(n: number) {
    while (this.peds.length > n) this.peds.pop()!.h.group.removeFromParent();
  }
  private spawn(playerPos: THREE.Vector3) {
    const bi = Math.floor(Math.random() * LAYOUT.N), bj = Math.floor(Math.random() * LAYOUT.N);
    const cx = BLOCK_CENTERS[bi], cz = BLOCK_CENTERS[bj];
    if (Math.hypot(cx - playerPos.x, cz - playerPos.z) > 110) return;
    const p = PALETTES[Math.floor(Math.random() * PALETTES.length)];
    const h = makeHumanoid(p);
    h.torso.userData = { hitKind: "ped" };
    this.scene.add(h.group);
    const corner = Math.floor(Math.random() * 4);
    const [ox, oz] = [[-19, -19], [19, -19], [19, 19], [-19, 19]][corner];
    h.group.position.set(cx + ox, 0, cz + oz);
    this.peds.push({
      h, pos: h.group.position, corner, block: [bi, bj],
      speed: 1.2 + Math.random() * 0.6, fleeT: 0, phase: Math.random() * 6,
      name: PED_NAMES[Math.floor(Math.random() * PED_NAMES.length)],
    });
  }
  update(dt: number, playerPos: THREE.Vector3, threat: THREE.Vector3 | null, maxCount: number) {
    while (this.peds.length < maxCount) {
      const before = this.peds.length;
      this.spawn(playerPos);
      if (this.peds.length === before) break;
    }
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      const [bi, bj] = p.block;
      const cx = BLOCK_CENTERS[bi], cz = BLOCK_CENTERS[bj];
      if (Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z) > 130) {
        p.h.group.removeFromParent();
        this.peds.splice(i, 1);
        continue;
      }
      if (threat && p.fleeT <= 0 && Math.hypot(p.pos.x - threat.x, p.pos.z - threat.z) < 20) p.fleeT = 5;
      if (p.fleeT > 0) {
        p.fleeT -= dt;
        const dx = p.pos.x - (threat?.x ?? playerPos.x), dz = p.pos.z - (threat?.z ?? playerPos.z);
        const l = Math.hypot(dx, dz) || 1;
        p.pos.x += (dx / l) * 5.4 * dt;
        p.pos.z += (dz / l) * 5.4 * dt;
        p.h.group.rotation.y = lerpAngle(p.h.group.rotation.y, Math.atan2(dx, dz), dt * 8);
        p.phase += 11 * dt;
        p.h.walk(p.phase, 1);
        p.h.raiseArms(Math.min(1, p.fleeT));
        continue;
      }
      p.h.raiseArms(0);
      const [ox, oz] = [[-19, -19], [19, -19], [19, 19], [-19, 19]][(p.corner + 1) % 4];
      const tx = cx + ox, tz = cz + oz;
      const dx = tx - p.pos.x, dz = tz - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.8) p.corner = (p.corner + 1) % 4;
      else {
        p.pos.x += (dx / d) * p.speed * dt;
        p.pos.z += (dz / d) * p.speed * dt;
        p.h.group.rotation.y = lerpAngle(p.h.group.rotation.y, Math.atan2(dx, dz), dt * 6);
        p.phase += p.speed * dt * 3.4;
        p.h.walk(p.phase, 0.85);
      }
    }
  }
  getDynamics(): { x: number; z: number; r: number }[] {
    return this.peds.map((p) => ({ x: p.pos.x, z: p.pos.z, r: 0.5 }));
  }
  witnessesNear(pos: THREE.Vector3, radius: number): number {
    let n = 0;
    for (const p of this.peds) if (Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < radius) n++;
    return n;
  }
  panic(pos: THREE.Vector3) {
    for (const p of this.peds) if (Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < 24) p.fleeT = 6;
  }
  hitTargets(): THREE.Object3D[] { return this.peds.map((p) => p.h.torso); }
}

/* ---------------- Capangas (combate) ---------------- */
export class GangMember {
  h: Humanoid; pos: THREE.Vector3; hp = 3; state: "idle" | "chase" | "dead" = "idle";
  attackCd = 0; phase = 0; deadT = 0;
  constructor(x: number, z: number) {
    this.h = makeHumanoid({ skin: "#8a5a3b", shirt: "#23262b", pants: "#17181c", hair: "#0e0c0a" });
    this.pos = this.h.group.position;
    this.pos.set(x, 0, z);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.34), new THREE.MeshStandardMaterial({ color: "#a02418" }));
    cap.position.y = 1.87;
    this.h.group.add(cap);
  }
  hit(): boolean {
    if (this.state === "dead") return false;
    this.hp -= 1;
    if (this.hp <= 0) { this.state = "dead"; this.deadT = 8; return true; }
    this.state = "chase";
    return false;
  }
  update(dt: number, playerPos: THREE.Vector3, damagePlayer: (n: number) => void): boolean {
    if (this.state === "dead") {
      this.h.group.rotation.x = Math.max(-Math.PI / 2, this.h.group.rotation.x - dt * 5);
      this.h.group.position.y = Math.max(0.28, this.h.group.position.y - 0);
      this.deadT -= dt;
      return this.deadT <= 0;
    }
    const dx = playerPos.x - this.pos.x, dz = playerPos.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (this.state === "idle" && d < 24) this.state = "chase";
    if (this.state === "chase") {
      this.attackCd -= dt;
      if (d > 1.8) {
        this.pos.x += (dx / d) * 3.6 * dt;
        this.pos.z += (dz / d) * 3.6 * dt;
        this.h.group.rotation.y = lerpAngle(this.h.group.rotation.y, Math.atan2(dx, dz), dt * 10);
        this.phase += 9 * dt;
        this.h.walk(this.phase, 1);
        this.h.raiseArms(0);
      } else if (this.attackCd <= 0) {
        this.attackCd = 1.15;
        this.h.raiseArms(1);
        damagePlayer(8);
        return true; // atingiu o jogador
      }
    }
    return false;
  }
}

/* ---------------- Polícia ---------------- */
export interface PoliceCar { v: Vehicle; active: boolean; spawnT: number }
export class PoliceSystem {
  cars: PoliceCar[] = [];
  scene: THREE.Scene;
  t = 0;
  constructor(scene: THREE.Scene, def: VehicleDef) {
    this.scene = scene;
    for (let i = 0; i < 3; i++) {
      const v = new Vehicle(def, 0, -300, 0);
      v.isPolice = true;
      v.visible = false;
      v.mesh.group.userData = { hitKind: "police", police: true };
      v.addTo(scene);
      this.cars.push({ v, active: false, spawnT: 0 });
    }
  }
  private spawn(c: PoliceCar, playerPos: THREE.Vector3) {
    for (let tries = 0; tries < 24; tries++) {
      const line = ROAD_LINES[Math.floor(Math.random() * ROAD_LINES.length)];
      const axis = Math.random() < 0.5;
      const t = (Math.random() * 2 - 1) * (LAYOUT.HALF - 14);
      const x = axis ? t : line, z = axis ? line : t;
      const d = Math.hypot(x - playerPos.x, z - playerPos.z);
      if (d > 70 && d < 140) {
        c.v.pos.set(x, 0, z);
        c.v.speed = 0;
        c.v.visible = true;
        c.active = true;
        return;
      }
    }
  }
  update(dt: number, playerPos: THREE.Vector3, playerVehicle: Vehicle | null, wanted: number, colliders: Collider[]): { rammed: boolean; canArrest: boolean } {
    this.t += dt;
    let rammed = false, canArrest = false;
    const wantCars = Math.min(wanted, 3);
    this.cars.forEach((c, idx) => {
      if (idx < wantCars) {
        if (!c.active) this.spawn(c, playerPos);
      } else if (c.active) { c.active = false; c.v.visible = false; c.v.pos.set(0, -300, 0); }
      if (!c.active) return;
      const v = c.v;
      const dx = playerPos.x - v.pos.x, dz = playerPos.z - v.pos.z;
      const d = Math.hypot(dx, dz);
      const desired = Math.atan2(dx, dz);
      v.heading = lerpAngle(v.heading, desired, dt * 2.6);
      const targetSpeed = d > 30 ? 23 : d > 12 ? 19 : 13;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 1.4);
      const F = v.forward(new THREE.Vector3());
      v.pos.addScaledVector(F, v.speed * dt);
      resolveCircle(v.pos, 1.9, colliders);
      v.mesh.group.rotation.y = v.heading;
      v.mesh.wheels.forEach((w) => (w.children[0].rotation.x += (v.speed * dt) / 0.38));
      // giroflex
      const on = Math.sin(this.t * 9) > 0;
      if (v.mesh.sirenRed) v.mesh.sirenRed.emissiveIntensity = on ? 3 : 0.15;
      if (v.mesh.sirenBlue) v.mesh.sirenBlue.emissiveIntensity = on ? 0.15 : 3;
      // contato
      if (d < 3.6) {
        if (playerVehicle) {
          if (v.speed > 8) { rammed = true; playerVehicle.speed *= 0.78; }
        } else {
          v.speed *= 0.4;
          const ps = Math.hypot(playerPos.x - v.pos.x, playerPos.z - v.pos.z);
          if (ps < 3.2) canArrest = true;
        }
      }
    });
    return { rammed, canArrest };
  }
}
