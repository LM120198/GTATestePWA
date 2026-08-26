/* Sistemas transversais: ÁUDIO (placeholder sintetizado — WebAudio, sem arquivos
   externos; será substituído por assets OGG em assets/audio/ na fase de polimento),
   COMBATE (raycast + tracers) e FX (fagulhas). */
import * as THREE from "three";
import { WEAPONS } from "../content/bible";

/* ---------------- ÁUDIO sintetizado ---------------- */
export class AudioSys {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  volume = 0.7;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private rainSrc: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private sirenTimer: number | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }
  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slideTo?: number) {
    if (!this.ctx || !this.master) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(this.ctx.currentTime + dur + 0.02);
  }
  private burst(dur: number, gain: number, freq: number) {
    if (!this.ctx || !this.master) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }
  shot() { this.burst(0.16, 0.5, 1400); this.tone(120, 0.12, "square", 0.22, 40); }
  empty() { this.tone(900, 0.06, "square", 0.12); }
  punch() { this.burst(0.08, 0.3, 500); }
  reload() { this.tone(500, 0.06, "square", 0.14); setTimeout(() => this.tone(700, 0.07, "square", 0.14), 320); }
  horn() { this.tone(392, 0.4, "sawtooth", 0.1); this.tone(466, 0.4, "sawtooth", 0.1); }
  cash() { this.tone(880, 0.09, "sine", 0.2); setTimeout(() => this.tone(1318, 0.14, "sine", 0.2), 90); }
  pickup() { this.tone(660, 0.1, "sine", 0.18, 990); }
  hit() { this.tone(160, 0.18, "sawtooth", 0.25, 60); }
  crash() { this.burst(0.35, 0.5, 700); this.tone(90, 0.3, "sawtooth", 0.2, 40); }
  chime() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, "sine", 0.16), i * 110)); }
  fail() { this.tone(300, 0.3, "sawtooth", 0.18, 120); }
  engine(on: boolean, ratio = 0) {
    if (!this.ctx || !this.master) return;
    if (on) {
      if (!this.engineOsc) {
        this.engineOsc = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();
        this.engineOsc.type = "sawtooth";
        this.engineGain.gain.value = 0.03;
        this.engineOsc.connect(this.engineGain);
        this.engineGain.connect(this.master);
        this.engineOsc.start();
      }
      this.engineOsc.frequency.value = 55 + ratio * 110;
      if (this.engineGain) this.engineGain.gain.value = 0.025 + ratio * 0.02;
    } else if (this.engineOsc) {
      this.engineOsc.stop(); this.engineOsc.disconnect();
      this.engineOsc = null; this.engineGain = null;
    }
  }
  siren(on: boolean) {
    if (on) {
      if (this.sirenTimer !== null || !this.ctx || !this.master) return;
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenGain = this.ctx.createGain();
      this.sirenOsc.type = "triangle";
      this.sirenGain.gain.value = 0.035;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.master);
      this.sirenOsc.start();
      let hi = false;
      this.sirenTimer = window.setInterval(() => {
        hi = !hi;
        if (this.sirenOsc) this.sirenOsc.frequency.value = hi ? 920 : 640;
      }, 380);
    } else if (this.sirenTimer !== null) {
      clearInterval(this.sirenTimer);
      this.sirenTimer = null;
      if (this.sirenOsc) { this.sirenOsc.stop(); this.sirenOsc.disconnect(); }
      this.sirenOsc = null; this.sirenGain = null;
    }
  }
  rain(on: boolean) {
    if (!this.ctx || !this.master) return;
    if (on && !this.rainSrc) {
      const n = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.rainSrc = this.ctx.createBufferSource();
      this.rainSrc.buffer = buf; this.rainSrc.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.4;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.05;
      this.rainSrc.connect(f); f.connect(this.rainGain); this.rainGain.connect(this.master);
      this.rainSrc.start();
    } else if (!on && this.rainSrc) {
      this.rainSrc.stop(); this.rainSrc.disconnect();
      this.rainSrc = null; this.rainGain = null;
    }
  }
  dispose() { this.engine(false); this.siren(false); this.rain(false); if (this.ctx) this.ctx.close(); }
}

/* ---------------- FX (fagulhas) ---------------- */
interface Spark { m: THREE.Mesh; v: THREE.Vector3; life: number }
const sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
export class Fx {
  sparks: Spark[] = [];
  scene: THREE.Scene;
  constructor(scene: THREE.Scene) { this.scene = scene; }
  burst(point: THREE.Vector3, color: string, n = 6) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color }));
      m.position.copy(point);
      this.scene.add(m);
      this.sparks.push({
        m, life: 0.35,
        v: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5 + 1, (Math.random() - 0.5) * 6),
      });
    }
  }
  update(dt: number) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.v.y -= 14 * dt;
      s.m.position.addScaledVector(s.v, dt);
      (s.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life * 3);
      (s.m.material as THREE.MeshBasicMaterial).transparent = true;
      if (s.life <= 0) { s.m.removeFromParent(); this.sparks.splice(i, 1); }
    }
  }
}

/* ---------------- COMBATE ---------------- */
export interface ShotResult { point: THREE.Vector3; obj: THREE.Object3D | null }
export interface CombatHooks {
  audio: AudioSys;
  getTargets: () => THREE.Object3D[];
  onShot: (r: ShotResult) => void;
  onPunch: () => void;
  setAmmoUi: (mag: number, reserve: number) => void;
}
export class Combat {
  scene: THREE.Scene; camera: THREE.Camera; hooks: CombatHooks;
  hasGun = false; weaponOut = true;
  mag = 0; reserve = 0;
  firing = false;
  private cd = 0; private reloading = 0;
  gun: THREE.Group; private flash: THREE.Sprite;
  private ray = new THREE.Raycaster();
  private tracers: { line: THREE.Line; mat: THREE.LineBasicMaterial; life: number }[] = [];
  punchAnim = 0;

  constructor(scene: THREE.Scene, camera: THREE.Camera, hooks: CombatHooks) {
    this.scene = scene; this.camera = camera; this.hooks = hooks;
    this.gun = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: "#23262b", roughness: 0.4, metalness: 0.6 });
    const grip = new THREE.MeshStandardMaterial({ color: "#3a2f24", roughness: 0.8 });
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.34), metal);
    slide.position.set(0, 0.05, 0.1);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.2), grip);
    body.position.set(0, -0.04, 0);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.06), metal);
    muzzle.position.set(0, 0.05, 0.3);
    this.gun.add(slide, body, muzzle);
    this.gun.visible = false;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture((() => {
        const c = document.createElement("canvas"); c.width = c.height = 64;
        const g = c.getContext("2d")!;
        const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
        grad.addColorStop(0, "#fff6d8"); grad.addColorStop(0.4, "#ffb454"); grad.addColorStop(1, "rgba(255,90,40,0)");
        g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
        return c;
      })()),
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.flash.scale.set(0.5, 0.5, 1);
    this.gun.add(this.flash);
    this.flash.position.set(0, 0.05, 0.36);
  }
  syncUi() { this.hooks.setAmmoUi(this.mag, this.reserve); }
  setWeapon(owned: boolean, mag: number, reserve: number) {
    this.hasGun = owned; this.mag = mag; this.reserve = reserve;
    this.weaponOut = owned;
    this.syncUi();
  }
  toggle() {
    if (!this.hasGun) return;
    this.weaponOut = !this.weaponOut;
  }
  update(dt: number) {
    this.cd -= dt;
    this.punchAnim = Math.max(0, this.punchAnim - dt * 5);
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        const def = WEAPONS.w_sentinela;
        const need = def.magSize - this.mag;
        const take = Math.min(need, this.reserve);
        this.mag += take; this.reserve -= take;
        this.syncUi();
      }
    }
    const flashMat = this.flash.material as THREE.SpriteMaterial;
    flashMat.opacity = Math.max(0, flashMat.opacity - dt * 22);
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.mat.opacity = Math.max(0, t.life / 0.09) * 0.9;
      if (t.life <= 0) { t.line.removeFromParent(); this.tracers.splice(i, 1); }
    }
    if (this.firing && this.cd <= 0 && this.reloading <= 0) this.fire();
  }
  reload() {
    if (!this.weaponOut || !this.hasGun || this.reloading > 0) return;
    if (this.mag >= WEAPONS.w_sentinela.magSize || this.reserve <= 0) return;
    this.reloading = WEAPONS.w_sentinela.reloadTime;
    this.hooks.audio.reload();
  }
  private muzzlePos(out: THREE.Vector3): THREE.Vector3 {
    if (this.weaponOut && this.hasGun) return this.flash.getWorldPosition(out);
    return this.gun.parent ? this.gun.parent.getWorldPosition(out) : out.set(0, 0, 0);
  }
  private fire() {
    const def = this.weaponOut && this.hasGun ? WEAPONS.w_sentinela : WEAPONS.w_fists;
    this.cd = def.fireInterval;
    if (def.id === "w_fists") {
      this.punchAnim = 1;
      this.hooks.audio.punch();
      this.hooks.onPunch();
      return;
    }
    if (this.mag <= 0) {
      this.hooks.audio.empty();
      if (this.reserve > 0) this.reload();
      this.cd = 0.35;
      return;
    }
    this.mag -= 1;
    this.syncUi();
    this.hooks.audio.shot();
    (this.flash.material as THREE.SpriteMaterial).opacity = 1;
    // raycast pelo centro da câmera
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.ray.far = def.range;
    const hits = this.ray.intersectObjects(this.hooks.getTargets(), true);
    const origin = this.muzzlePos(new THREE.Vector3());
    let point: THREE.Vector3;
    let obj: THREE.Object3D | null = null;
    if (hits.length > 0) {
      point = hits[0].point;
      let o: THREE.Object3D | null = hits[0].object;
      while (o && !o.userData.hitKind) o = o.parent;
      obj = o;
    } else {
      const dir = this.ray.ray.direction.clone().multiplyScalar(def.range);
      point = this.ray.ray.origin.clone().add(dir);
      point.y = Math.max(0.05, point.y);
    }
    this.spawnTracer(origin, point);
    this.hooks.onShot({ point, obj });
  }
  private spawnTracer(a: THREE.Vector3, b: THREE.Vector3) {
    const geo = new THREE.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: "#ffd9a0", transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, mat, life: 0.09 });
    if (this.tracers.length > 8) {
      const old = this.tracers.shift()!;
      old.line.removeFromParent();
    }
  }
  attachTo(hand: THREE.Object3D) { hand.add(this.gun); }
  updateVisibility() {
    this.gun.visible = this.hasGun && this.weaponOut;
  }
}
