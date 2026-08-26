/* Game — orquestrador da CAMADA WEB.
   Todo o conteúdo vem de bible.ts (portável); toda a lógica de motor fica aqui. */
import * as THREE from "three";
import {
  LAYOUT, POI, MISSIONS, DIALOGS, SHOPS, WEAPONS, VEHICLES, NPCS, PROTAGONIST,
  JOB, JOB_DROPS, AMBIENT_LINES,
  type MissionDef, type ObjectiveDef, type Weather, type Quality,
} from "../content/bible";
import { buildCity, resolveCircle, type City, type Collider } from "./city";
import { Player, Vehicle, TrafficSystem, PedSystem, GangMember, PoliceSystem, lerpAngle, makeHumanoid } from "./entities";
import { AudioSys, Combat, Fx } from "./systems";
import { useNova, bridge, SAVE_KEY, loadSettings, persistSettings, hasSave } from "../core/store";

const GIVER_DIALOG = ["dlg_marlene_m1", "dlg_marlene_m2", "dlg_osvaldo_m3", "dlg_osvaldo_m4", "dlg_ferreira_m5"];
const TALK_DONE_DIALOG: Record<string, string> = { Mission_Main_001: "dlg_bia_m1" };
const IDLE_DIALOG: Record<string, string> = {
  npc_marlene: "dlg_marlene_idle", npc_osvaldo: "dlg_osvaldo_idle",
  npc_bia: "dlg_bia_idle", npc_ferreira: "dlg_ferreira_idle",
};

interface InteractCandidate { d: number; label: string; act: () => void }
interface SaveData {
  v: number; timeMin: number; day: number; weather: Weather;
  pos: [number, number]; yaw: number; money: number; health: number;
  ammoMag: number; ammoReserve: number; hasGun: boolean; wanted: number; reputation: number;
  missionIdx: number; mission: { idx: number; objIdx: number; checkpointIdx: number; gangSpawned: boolean; carrying: boolean } | null;
  hasMoto: boolean; chapterDone: boolean;
}

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  city: City;
  player: Player;
  traffic: TrafficSystem;
  peds: PedSystem;
  police: PoliceSystem;
  combat: Combat;
  audio = new AudioSys();
  fx: Fx;
  vehicles: Vehicle[] = [];
  kombi: Vehicle; moto: Vehicle | null = null;
  gang: GangMember[] = [];
  npcs: { id: string; pos: THREE.Vector3; sprite: THREE.Sprite; mat: THREE.SpriteMaterial }[] = [];
  activeColliders: Collider[];

  mode: "attract" | "foot" | "drive" | "interior" = "attract";
  currentVehicle: Vehicle | null = null;
  camYaw = Math.PI; camPitch = 0.22; camDist = 6.5;
  private camPos = new THREE.Vector3(-14, 4, 14);
  private driveYaw = 0;

  timeMin = 8 * 60 + 30; day = 1;
  internalWeather: Weather = "clear"; forcedWeather: Weather | null = null;
  wanted = 0; private crimeCd = 0; private farT = 0; private arrestT = 0;
  private regenT = 0; private ambientT = 20; private autosaveT = 0;
  private clockCache = ""; private nightF = 0;

  missionIdx = 0; mission: MissionDef | null = null; objIdx = 0;
  missionTimer = 0; checkpointIdx = 0; gangSpawned = false; carrying = false;
  jobPhase: "off" | "pickup" | "deliver" = "off"; jobDrop = 0; jobTimer = 0;
  private lastDialogKey = "";

  private keys = new Set<string>();
  private touch = { mx: 0, mz: 0, camDX: 0, camDY: 0, jump: false, fire: false };
  private interactCd = 0; private candidate: InteractCandidate | null = null;
  private lastPrompt = ""; private promptCd = 0;
  private frames = 0; private fpsT = 0;
  private raf = 0; private clock = new THREE.Clock();
  private container: HTMLElement;
  private disposed = false;
  private exteriorSave: { x: number; z: number; yaw: number } | null = null;
  private bound: Record<string, EventListener> = {};
  private attractA = 0;

  marker: THREE.Group; beamMat: THREE.MeshBasicMaterial; ringMat: THREE.MeshBasicMaterial;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 700);
    this.camera.position.copy(this.camPos);

    this.city = buildCity(this.scene);
    this.activeColliders = this.city.colliders;
    this.player = new Player(PROTAGONIST.palette);
    this.player.addTo(this.scene);
    this.player.pos.set(POI.spawn.x, 0, POI.spawn.z);

    // veículos dirigíveis
    const mk = (id: string, x: number, z: number, h: number, hidden = false) => {
      const v = new Vehicle(VEHICLES[id], x, z, h);
      v.mesh.group.userData = { hitKind: id === "v_police" ? "police" : "car", police: id === "v_police" };
      if (hidden) { v.visible = false; v.mesh.group.visible = false; }
      v.addTo(this.scene);
      this.vehicles.push(v);
      return v;
    };
    mk("v_sedan", POI.sedan.x, POI.sedan.z, POI.sedan.heading);
    mk("v_hatch", -42, -14, 0.2);
    mk("v_van", 128, -47, Math.PI / 2);
    mk("v_police", POI.copCar.x, POI.copCar.z, POI.copCar.heading);
    this.kombi = mk("v_kombi", POI.kombiSpot.x, POI.kombiSpot.z, POI.kombiSpot.heading, true);
    mk("v_hatch", 45, 104, -1.2);

    this.traffic = new TrafficSystem(this.scene, [VEHICLES.v_hatch, VEHICLES.v_van, VEHICLES.v_hatch], 10);
    this.peds = new PedSystem(this.scene);
    this.police = new PoliceSystem(this.scene, VEHICLES.v_police);
    this.fx = new Fx(this.scene);

    // NPCs de conteúdo
    this.buildNpcs();

    // combate
    this.combat = new Combat(this.scene, this.camera, {
      audio: this.audio,
      getTargets: () => this.combatTargets(),
      onShot: (r) => this.onShot(r.point, r.obj),
      onPunch: () => this.onPunch(),
      setAmmoUi: (mag, reserve) => useNova.getState().patch({ ammoMag: mag, ammoReserve: reserve }),
    });
    this.combat.attachTo(this.player.h.armR);
    this.combat.gun.position.set(0.02, -0.62, 0.24);
    this.combat.gun.rotation.x = -Math.PI / 2 + 0.25;

    // marcador de objetivo (feixe + anel)
    this.marker = new THREE.Group();
    this.beamMat = new THREE.MeshBasicMaterial({ color: "#ffb454", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 34, 12, 1, true), this.beamMat);
    beam.position.y = 17;
    this.ringMat = new THREE.MeshBasicMaterial({ color: "#ffb454", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 28), this.ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
    this.marker.add(beam, ring);
    this.marker.visible = false;
    this.scene.add(this.marker);

    this.applyQuality(useNova.getState().settings.quality);
    const saved = loadSettings();
    if (saved) {
      useNova.getState().patch({ settings: saved });
      this.applyQuality(saved.quality);
      this.audio.setVolume(saved.volume);
    }
    useNova.getState().patch({ saveExists: hasSave() });

    this.bindInput();
    bridge.game = this;
    this.clock.start();
    const loop = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      this.tick();
    };
    loop();
  }

  /* ---------------- NPCs ---------------- */
  private bangTex = new Map<string, THREE.Texture>();
  private getBang(color: string): THREE.Texture {
    let t = this.bangTex.get(color);
    if (!t) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      g.font = "900 92px Archivo, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = "rgba(8,16,20,0.6)";
      g.beginPath(); g.roundRect(26, 10, 76, 108, 16); g.fill();
      g.strokeStyle = color; g.lineWidth = 4;
      g.beginPath(); g.roundRect(26, 10, 76, 108, 16); g.stroke();
      g.fillStyle = color;
      g.fillText("!", 64, 70);
      t = new THREE.CanvasTexture(c);
      this.bangTex.set(color, t);
    }
    return t;
  }
  private buildNpcs() {
    for (const def of NPCS) {
      const h = makeHumanoid(def.palette);
      h.group.position.set(def.pos.x, 0, def.pos.z);
      this.scene.add(h.group);
      const mat = new THREE.SpriteMaterial({ map: this.getBang("#8b98a0"), transparent: true, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.position.set(def.pos.x, 2.6, def.pos.z);
      sp.scale.set(0.8, 0.8, 1);
      this.scene.add(sp);
      this.npcs.push({ id: def.id, pos: h.group.position, sprite: sp, mat });
    }
  }

  /* ---------------- input ---------------- */
  private bindInput() {
    const el = this.renderer.domElement;
    const on = (t: EventTarget, ev: string, fn: EventListener) => { t.addEventListener(ev, fn); };
    on(el, "mousedown", ((e: MouseEvent) => {
      this.audio.ensure();
      const st = useNova.getState();
      if (st.screen !== "playing") return;
      if (document.pointerLockElement !== el && !this.isTouch()) { el.requestPointerLock(); return; }
      if (e.button === 0) this.combat.firing = true;
    }) as EventListener);
    on(window, "mouseup", (() => { this.combat.firing = false; }) as EventListener);
    on(window, "mousemove", ((e: MouseEvent) => {
      if (document.pointerLockElement !== el) return;
      const s = useNova.getState().settings.sensitivity;
      this.camYaw -= e.movementX * 0.0021 * s;
      this.camPitch = Math.max(-0.35, Math.min(0.95, this.camPitch + e.movementY * 0.0018 * s));
    }) as EventListener);
    on(el, "wheel", ((e: WheelEvent) => {
      this.camDist = Math.max(3.2, Math.min(11, this.camDist + e.deltaY * 0.006));
    }) as EventListener);
    on(window, "keydown", ((e: KeyboardEvent) => {
      if (e.code === "Space") e.preventDefault();
      this.keys.add(e.code);
      const st = useNova.getState();
      if (e.code === "F3") { st.patch({ showDebug: !st.showDebug }); return; }
      if (st.screen !== "playing") return;
      if (e.code === "KeyE") this.tryInteract();
      if (e.code === "KeyR") this.combat.reload();
      if (e.code === "KeyQ") { this.combat.toggle(); this.syncWeaponUi(); }
      if (e.code === "KeyF" && this.mode === "drive") this.audio.horn();
    }) as EventListener);
    on(window, "keyup", ((e: KeyboardEvent) => { this.keys.delete(e.code); }) as EventListener);
    on(document, "pointerlockchange", (() => {
      const st = useNova.getState();
      if (document.pointerLockElement !== el && st.screen === "playing" && !this.isTouch() && !st.dialog && !st.shop) {
        st.setScreen("paused");
      }
    }) as EventListener);
    on(window, "resize", (() => {
      const w = this.container.clientWidth, h = this.container.clientHeight;
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }) as EventListener);
    on(el, "contextmenu", ((e: Event) => e.preventDefault()) as EventListener);
  }
  isTouch() { return matchMedia("(pointer: coarse)").matches; }

  /* API p/ controles touch (UI → engine) */
  setTouchMove(mx: number, mz: number) { this.touch.mx = mx; this.touch.mz = mz; }
  addLook(dx: number, dy: number) { this.touch.camDX += dx; this.touch.camDY += dy; }
  touchJump() { this.touch.jump = true; }
  setTouchFire(b: boolean) { this.touch.fire = b; this.audio.ensure(); }
  touchInteract() { this.audio.ensure(); this.tryInteract(); }
  touchReload() { this.combat.reload(); }
  lockPointer() { if (!this.isTouch()) this.renderer.domElement.requestPointerLock(); }

  /* ---------------- fluxo de jogo ---------------- */
  newGame() {
    this.audio.ensure();
    this.audio.siren(false); this.audio.engine(false);
    this.combat.firing = false;
    this.timeMin = 8 * 60 + 30; this.day = 1; this.internalWeather = "clear"; this.forcedWeather = null;
    this.wanted = 0; this.missionIdx = 0; this.mission = null; this.objIdx = 0;
    this.gangSpawned = false; this.carrying = false; this.checkpointIdx = 0;
    this.jobPhase = "off"; this.arrestT = 0;
    this.clearGang();
    if (this.moto) { this.moto.mesh.group.removeFromParent(); this.vehicles = this.vehicles.filter((v) => v !== this.moto); this.moto = null; }
    this.kombi.visible = false; this.kombi.mesh.group.visible = false;
    this.city.sack.visible = true;
    this.exitVehicle(true);
    this.exitInterior(true);
    this.player.pos.set(POI.spawn.x, 0, POI.spawn.z);
    this.camYaw = Math.PI; this.mode = "foot";
    const st = useNova.getState();
    st.patch({
      money: PROTAGONIST.startMoney, health: 100, ammoMag: 0, ammoReserve: 0,
      wanted: 0, reputation: 0, missionActive: false, missionsDone: 0, chapterDone: false,
      objectiveTitle: "Vila Aurora", objectiveText: "Fale com Dona Marlene (marcador !)",
      hasGun: false, weaponOut: false, weaponName: "Punhos", inVehicle: false, jobActive: false, jobText: null,
      dialog: null, shop: null, screen: "playing", gameOverInfo: "",
    });
    this.combat.setWeapon(false, 0, 0);
    this.syncWeaponUi();
    st.toast("Bem-vindo a Nova Aurora, Cauã.", "mission");
    st.toast("WASD move · Shift corre · Espaço pula · E interage", "info");
    if (!this.isTouch()) this.renderer.domElement.requestPointerLock();
  }

  startMission(idx: number) {
    const def = MISSIONS[idx];
    this.mission = def; this.objIdx = 0; this.checkpointIdx = 0; this.missionTimer = 0;
    this.gangSpawned = false; this.carrying = false;
    const st = useNova.getState();
    st.patch({ missionActive: true, objectiveTitle: def.title, dialog: null });
    if (def.setTime !== undefined) this.timeMin = def.setTime;
    if (def.setWeather) this.forcedWeather = def.setWeather;
    if (def.id === "Mission_Main_003") {
      this.kombi.visible = true; this.kombi.mesh.group.visible = true;
      this.combat.setWeapon(true, WEAPONS.w_sentinela.magSize, 24);
      this.syncWeaponUi();
      st.patch({ hasGun: true, weaponOut: true, weaponName: "Sentinela 9" });
      st.toast("Sentinela 9 recebida — clique dispara, R recarrega, Q alterna.", "mission");
    }
    if (def.id === "Mission_Main_005") {
      this.forcedWeather = "rain";
      st.toast("A noite desce sobre o Cais do Sol...", "mission");
    }
    this.setObjective(def.objectives[0]);
  }

  private setObjective(o: ObjectiveDef) {
    useNova.getState().patch({ objectiveText: o.label });
    if (o.kind === "checkpoints") this.missionTimer = o.timeLimit;
    if (o.kind === "defeatGang" && !this.gangSpawned) this.spawnGang(o.count);
  }
  private spawnGang(n: number) {
    this.gangSpawned = true;
    const spots = [[152, 38], [162, 44], [157, 47], [150, 44]];
    for (let i = 0; i < n; i++) {
      const g = new GangMember(spots[i % spots.length][0], spots[i % spots.length][1]);
      g.h.torso.userData = { hitKind: "gang", ref: g };
      this.scene.add(g.h.group);
      this.gang.push(g);
    }
    useNova.getState().toast("Capangas do Gordo na área!", "warn");
  }
  private clearGang() {
    this.gang.forEach((g) => g.h.group.removeFromParent());
    this.gang = [];
  }

  private completeObjective() {
    if (!this.mission) return;
    const def = this.mission;
    const done = def.objectives[this.objIdx];
    const st = useNova.getState();
    // efeitos de conclusão
    if (done.kind === "pickup" && def.id === "Mission_Main_002") {
      this.carrying = true;
      this.city.sack.visible = false;
      this.openDialog("dlg_sack");
    }
    if (done.kind === "pickup" && def.id === "Mission_Main_005") this.openDialog("dlg_crates");
    if (done.kind === "talk" && TALK_DONE_DIALOG[def.id]) this.openDialog(TALK_DONE_DIALOG[def.id]);
    this.objIdx++;
    if (this.objIdx >= def.objectives.length) { this.missionComplete(); return; }
    this.setObjective(def.objectives[this.objIdx]);
    this.audio.pickup();
    void st;
  }

  private missionComplete() {
    if (!this.mission) return;
    const def = this.mission;
    const st = useNova.getState();
    if (def.id === "Mission_Main_005") {
      this.wanted = 0;
      st.patch({ wanted: 0 });
      this.audio.siren(false);
      this.forcedWeather = null;
    }
    st.addMoney(def.reward);
    st.patch({ reputation: st.reputation + def.reputation, missionsDone: st.missionsDone + 1 });
    this.audio.cash();
    this.audio.chime();
    st.toast(`Missão concluída: ${def.title}`, "mission");
    st.toast(`+R$ ${def.reward}  ·  +${def.reputation} reputação`, "money");
    this.missionIdx++;
    this.mission = null;
    this.objIdx = 0;
    st.patch({ missionActive: false, objectiveTitle: "Vila Aurora", objectiveText: this.missionIdx < MISSIONS.length ? "Procure o próximo marcador !" : "Capítulo 1 concluído — explore a vila" });
    if (this.missionIdx >= MISSIONS.length) {
      st.patch({ chapterDone: true, chapter1DoneSeen: false });
      if (def.endLines) this.openDialog(def.endLines);
    } else if (def.endLines) this.openDialog(def.endLines);
    this.save(true);
  }

  failMission(reason: string) {
    if (!this.mission) return;
    const st = useNova.getState();
    this.audio.fail();
    st.toast(reason, "warn");
    this.mission = null;
    st.patch({ missionActive: false, objectiveTitle: "Vila Aurora", objectiveText: "Volte a falar com o contato da missão" });
  }

  /* ---------------- diálogos / lojas / trabalho ---------------- */
  openDialog(key: string) {
    const d = DIALOGS[key];
    if (!d) return;
    this.lastDialogKey = key;
    let choices = d.choices;
    if (key === "dlg_bia_idle" && this.missionIdx < 2) choices = choices.filter((c) => c.action !== "startJob");
    useNova.getState().patch({ dialog: { title: d.title, lines: d.lines, choices } });
    if (document.pointerLockElement) document.exitPointerLock();
  }
  dialogChoice(action: string) {
    useNova.getState().patch({ dialog: null });
    if (action === "startMission") this.startMission(this.missionIdx);
    else if (action === "openShop") this.openShopFor(this.lastDialogKey);
    else if (action === "startJob") this.startJob();
    else if (action === "close") {
      if (this.lastDialogKey === "dlg_crates") {
        this.addWanted(2, "Armadilha no porto");
      }
      if (this.lastDialogKey === "dlg_finale") {
        const st = useNova.getState();
        st.patch({ chapter1DoneSeen: true });
        st.toast("NOVA AURORA voltará — Capítulo 2: Orla do Sol", "mission");
      }
    }
  }
  private openShopFor(dialogKey: string) {
    const map: Record<string, [string, string]> = {
      dlg_marlene_idle: ["shop_marlene", "Pastel da Marlene"],
      dlg_bia_idle: ["shop_bia", "Banquinha da Bia"],
      dlg_osvaldo_idle: ["shop_osvaldo", "Oficina Braga & Gás"],
    };
    const m = map[dialogKey] ?? map.dlg_marlene_idle;
    const shop = SHOPS[m[0]];
    const st = useNova.getState();
    if (st.dialog?.choices) { /* mantido */ }
    st.patch({ shop: { npcId: dialogKey, title: m[1], items: shop.items } });
  }
  buy(itemId: string) {
    const st = useNova.getState();
    if (!st.shop) return;
    const item = st.shop.items.find((i) => i.id === itemId);
    if (!item) return;
    if (st.money < item.price) { st.toast("Dinheiro insuficiente.", "warn"); this.audio.fail(); return; }
    st.addMoney(-item.price);
    this.audio.cash();
    if (item.kind === "food" && item.heal) { st.heal(item.heal); st.toast(`${item.name}: +${item.heal} vida`, "info"); }
    else if (item.kind === "ammo" && item.ammo) {
      const mag = this.combat.mag, res = this.combat.reserve + item.ammo;
      this.combat.reserve = res; this.combat.syncUi();
      st.toast(`+${item.ammo} munição (reserva: ${res})`, "info");
      void mag;
    } else if (item.kind === "vehicle" && item.vehicleId) {
      if (this.moto) { st.toast("Você já tem a Turuna.", "info"); st.addMoney(item.price); return; }
      this.moto = new Vehicle(VEHICLES[item.vehicleId], POI.motoSpot.x, POI.motoSpot.z, POI.motoSpot.heading);
      this.moto.addTo(this.scene);
      this.vehicles.push(this.moto);
      st.toast("Turuna 160 na garagem do posto!", "mission");
      st.patch({ shop: null });
    } else st.toast(`${item.name} adquirido.`, "info");
  }
  startJob() {
    this.jobPhase = "pickup";
    this.jobTimer = 0;
    const st = useNova.getState();
    st.patch({ jobActive: true, jobText: "Pegue o pacote no Quiosque VaiVem", dialog: null });
    st.toast(`Trabalho: ${JOB.name}`, "mission");
  }
  private completeJobPickup() {
    this.jobPhase = "deliver";
    this.jobDrop = Math.floor(Math.random() * JOB_DROPS.length);
    this.jobTimer = JOB.timeLimit;
    this.audio.pickup();
    useNova.getState().patch({ jobText: `Entregue em: ${JOB_DROPS[this.jobDrop].label}` });
  }
  private completeJobDrop() {
    const reward = JOB.rewardMin + Math.floor(Math.random() * (JOB.rewardMax - JOB.rewardMin));
    const st = useNova.getState();
    st.addMoney(reward);
    st.patch({ jobActive: false, jobText: null, reputation: st.reputation + 2 });
    this.audio.cash();
    st.toast(`Entrega concluída: +R$ ${reward}`, "money");
    this.jobPhase = "off";
  }

  /* ---------------- crime / polícia ---------------- */
  addWanted(n: number, reason?: string) {
    const st = useNova.getState();
    this.wanted = Math.min(4, this.wanted + n);
    st.patch({ wanted: this.wanted });
    if (reason) st.toast(`${reason} — Procurado ${"★".repeat(this.wanted)}`, "warn");
    if (this.wanted > 0) { this.audio.siren(true); this.farT = 0; }
  }
  private crime(kind: "shot" | "ped" | "police") {
    if (this.crimeCd > 0) return;
    if (kind === "shot") {
      if (this.peds.witnessesNear(this.player.pos, 26) > 0) { this.addWanted(1, "Disparo em via pública"); this.crimeCd = 6; }
      this.peds.panic(this.player.pos);
    } else if (kind === "ped") { this.addWanted(2, "Atropelamento"); this.crimeCd = 5; this.peds.panic(this.player.pos); }
    else { this.addWanted(2, "Colisão com a viatura"); this.crimeCd = 5; }
  }

  private arrested() {
    const st = useNova.getState();
    this.exitVehicle(true);
    this.wanted = 0; this.arrestT = 0;
    this.audio.siren(false);
    this.police.cars.forEach((c) => { c.active = false; c.v.visible = false; c.v.pos.set(0, -300, 0); });
    const fine = Math.floor(st.money * 0.1);
    st.addMoney(-fine);
    this.player.pos.set(76, 0, 58);
    resolveCircle(this.player.pos, 0.5, this.activeColliders);
    st.patch({ wanted: 0 });
    st.toast(`Detido pela PM. Multa de R$ ${fine}.`, "warn");
  }
  downed() {
    const st = useNova.getState();
    this.audio.siren(false);
    this.wanted = 0;
    this.exitVehicle(true);
    st.patch({ screen: "gameover", wanted: 0, gameOverInfo: "Você apagou e acordou no Hospital Santa Clara. Os médicos cobraram caro." });
  }
  respawn() {
    const st = useNova.getState();
    const fee = Math.floor(st.money * 0.1);
    st.addMoney(-fee);
    st.patch({ health: 80, screen: "playing" });
    this.player.pos.set(POI.respawn.x, 0, POI.respawn.z);
    this.camYaw = Math.PI;
    this.exitInterior(true);
    this.mode = "foot";
    st.toast(`Taxa hospitalar: R$ ${fee}`, "warn");
    if (!this.isTouch()) this.renderer.domElement.requestPointerLock();
  }

  /* ---------------- interação ---------------- */
  private tryInteract() {
    if (this.interactCd > 0) return;
    this.interactCd = 0.35;
    if (this.candidate) this.candidate.act();
  }
  private enterVehicle(v: Vehicle) {
    if (v.def.id === "v_police" && this.wanted === 0) this.addWanted(1, "Roubo de viatura");
    this.currentVehicle = v;
    v.occupied = true;
    this.mode = "drive";
    this.player.h.group.visible = false;
    this.driveYaw = v.heading + Math.PI;
    this.audio.engine(true, 0);
    const st = useNova.getState();
    st.patch({ inVehicle: true, vehicleName: v.def.name });
    if (v.def.id === "v_police") st.toast("Viatura da PM... melhor não ser visto.", "warn");
  }
  exitVehicle(silent = false) {
    if (this.mode !== "drive" || !this.currentVehicle) { if (this.mode === "drive") this.mode = "foot"; return; }
    const v = this.currentVehicle;
    if (Math.abs(v.speed) > 6 && !silent) { useNova.getState().toast("Devagar! Não dá pra saltar nessa velocidade.", "warn"); return; }
    const side = new THREE.Vector3(Math.cos(v.heading), 0, -Math.sin(v.heading)).multiplyScalar(-2.6);
    this.player.pos.set(v.pos.x + side.x, 0, v.pos.z + side.z);
    resolveCircle(this.player.pos, 0.5, this.activeColliders);
    v.occupied = false;
    this.currentVehicle = null;
    this.mode = "foot";
    this.player.h.group.visible = true;
    this.audio.engine(false);
    useNova.getState().patch({ inVehicle: false, vehicleName: "" });
  }
  enterInterior() {
    this.exteriorSave = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.camYaw };
    this.mode = "interior";
    this.player.pos.set(600, 0, -3);
    this.camYaw = 0;
    this.city.group.visible = false;
    this.activeColliders = this.city.interiorColliders;
    this.city.interior.visible = true;
    useNova.getState().toast("Pastel da Marlene — cheiro de massa frita.", "info");
  }
  exitInterior(silent = false) {
    if (this.mode !== "interior") return;
    this.mode = "foot";
    if (this.exteriorSave) this.player.pos.set(this.exteriorSave.x, 0, this.exteriorSave.z);
    this.city.group.visible = true;
    this.city.interior.visible = false;
    this.activeColliders = this.city.colliders;
    if (!silent) resolveCircle(this.player.pos, 0.5, this.activeColliders);
  }

  /* ---------------- combate: alvos e eventos ---------------- */
  private combatTargets(): THREE.Object3D[] {
    const t: THREE.Object3D[] = [];
    for (const p of this.peds.peds) t.push(p.h.torso);
    for (const g of this.gang) if (g.state !== "dead") t.push(g.h.torso);
    for (const c of this.traffic.cars) t.push(c.v.mesh.group);
    for (const c of this.police.cars) if (c.active) t.push(c.v.mesh.group);
    for (const v of this.vehicles) if (v !== this.currentVehicle && v.visible) t.push(v.mesh.group);
    return t;
  }
  private onShot(point: THREE.Vector3, obj: THREE.Object3D | null) {
    this.fx.burst(point, "#ffd9a0", 4);
    if (obj && obj.userData.hitKind === "gang") {
      const g = obj.userData.ref as GangMember;
      if (g.hit()) useNova.getState().toast("Capanga neutralizado.", "info");
    } else if (obj && obj.userData.hitKind === "ped") {
      this.peds.panic(point);
      this.crime("shot");
      this.addWanted(0);
      useNova.getState().toast("Ei! Cuidado onde atira!", "warn");
    } else if (obj && (obj.userData.hitKind === "car" || obj.userData.hitKind === "police")) {
      if (obj.userData.police) this.crime("police");
    }
    this.crime("shot");
  }
  private onPunch() {
    this.player.h.armR.rotation.x = -1.6;
    let best: { d: number; obj: THREE.Object3D } | null = null;
    for (const o of this.combatTargets()) {
      const p = new THREE.Vector3();
      o.getWorldPosition(p);
      const d = p.distanceTo(this.player.pos);
      if (d < 2.3 && (!best || d < best.d)) best = { d, obj: o };
    }
    if (!best) return;
    const kind = best.obj.userData.hitKind;
    if (kind === "gang") {
      const g = best.obj.userData.ref as GangMember;
      if (g.hit()) useNova.getState().toast("Capanga neutralizado.", "info");
      this.fx.burst(best.obj.getWorldPosition(new THREE.Vector3()).setY(1.2), "#ff8a5c", 3);
    } else if (kind === "ped") {
      this.peds.panic(this.player.pos);
      this.addWanted(1, "Agressão");
    }
  }

  /* ---------------- save / load ---------------- */
  save(silent = false) {
    const st = useNova.getState();
    const data: SaveData = {
      v: 1, timeMin: this.timeMin, day: this.day, weather: this.currentWeather(),
      pos: [this.player.pos.x, this.player.pos.z], yaw: this.camYaw,
      money: st.money, health: st.health,
      ammoMag: this.combat.mag, ammoReserve: this.combat.reserve, hasGun: this.combat.hasGun,
      wanted: this.wanted, reputation: st.reputation,
      missionIdx: this.missionIdx,
      mission: this.mission ? { idx: this.missionIdx, objIdx: this.objIdx, checkpointIdx: this.checkpointIdx, gangSpawned: this.gangSpawned, carrying: this.carrying } : null,
      hasMoto: !!this.moto, chapterDone: st.chapterDone,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      st.patch({ saveExists: true });
      if (!silent) st.toast("Progresso salvo.", "info");
    } catch { useNova.getState().toast("Não foi possível salvar (armazenamento indisponível).", "warn"); }
  }
  continueGame() {
    this.audio.ensure();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { this.newGame(); return; }
      const d = JSON.parse(raw) as SaveData;
      this.timeMin = d.timeMin; this.day = d.day; this.internalWeather = d.weather; this.forcedWeather = null;
      this.clearGang();
      this.exitVehicle(true); this.exitInterior(true);
      this.player.pos.set(d.pos[0], 0, d.pos[1]);
      this.camYaw = d.yaw ?? Math.PI;
      this.mode = "foot";
      this.wanted = 0; this.missionIdx = d.missionIdx; this.jobPhase = "off";
      if (d.hasMoto && !this.moto) {
        this.moto = new Vehicle(VEHICLES.v_moto, POI.motoSpot.x, POI.motoSpot.z, POI.motoSpot.heading);
        this.moto.addTo(this.scene);
        this.vehicles.push(this.moto);
      }
      this.kombi.visible = d.missionIdx >= 2; this.kombi.mesh.group.visible = this.kombi.visible;
      this.city.sack.visible = !(d.missionIdx >= 2 || (d.mission?.idx === 1 && d.mission.carrying));
      this.combat.setWeapon(d.hasGun, d.ammoMag, d.ammoReserve);
      const st = useNova.getState();
      st.patch({
        money: d.money, health: d.health, wanted: 0, reputation: d.reputation,
        missionsDone: d.missionIdx, chapterDone: d.chapterDone,
        missionActive: false, hasGun: d.hasGun, weaponOut: d.hasGun,
        weaponName: d.hasGun ? "Sentinela 9" : "Punhos",
        inVehicle: false, jobActive: false, jobText: null, dialog: null, shop: null, screen: "playing",
        objectiveTitle: "Vila Aurora",
        objectiveText: d.mission ? `Retome: ${MISSIONS[d.mission.idx].title}` : d.missionIdx < MISSIONS.length ? "Procure o marcador !" : "Capítulo 1 concluído — explore a vila",
      });
      this.syncWeaponUi();
      if (d.mission) {
        this.mission = null;
        // missão pendente volta a ficar disponível com o contato
      }
      st.toast("Jogo carregado.", "info");
      if (!this.isTouch()) this.renderer.domElement.requestPointerLock();
    } catch { this.newGame(); }
  }
  quitToTitle() {
    this.save(true);
    this.exitVehicle(true);
    this.exitInterior(true);
    this.audio.engine(false); this.audio.siren(false);
    this.mode = "attract";
    if (document.pointerLockElement) document.exitPointerLock();
    useNova.getState().patch({ screen: "title", dialog: null, shop: null, objectiveTitle: null, objectiveText: null, missionActive: false });
  }

  /* ---------------- qualidade ---------------- */
  applyQuality(q: Quality) {
    const dpr = Math.min(window.devicePixelRatio || 1, q === "low" ? 1 : q === "med" ? 1.5 : 2);
    this.renderer.setPixelRatio(dpr);
    this.city.applyQuality(q);
    this.traffic.setCount(q === "low" ? 6 : q === "med" ? 10 : 14);
    this.peds.setCount(q === "low" ? 8 : q === "med" ? 12 : 16);
  }
  setSettings(s: { quality: Quality; sensitivity: number; volume: number; weather: "auto" | Weather }) {
    useNova.getState().patch({ settings: s });
    persistSettings(s);
    this.applyQuality(s.quality);
    this.audio.setVolume(s.volume);
  }
  currentWeather(): Weather {
    if (this.forcedWeather) return this.forcedWeather;
    const s = useNova.getState().settings.weather;
    return s === "auto" ? this.internalWeather : s;
  }

  private syncWeaponUi() {
    const st = useNova.getState();
    this.combat.updateVisibility();
    st.patch({
      weaponOut: this.combat.weaponOut && this.combat.hasGun,
      weaponName: this.combat.hasGun && this.combat.weaponOut ? "Sentinela 9" : "Punhos",
    });
  }

  /* ---------------- loop principal ---------------- */
  private tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const st = useNova.getState();
    this.interactCd -= dt;
    this.crimeCd -= dt;
    this.promptCd -= dt;

    if (this.mode === "attract" || st.screen === "title") {
      this.attractA += dt * 0.05;
      const r = 140;
      this.camera.position.set(Math.cos(this.attractA) * r, 58, Math.sin(this.attractA) * r);
      this.camera.lookAt(0, 6, 0);
      this.nightF = this.city.update(dt, 17.7 * 60, this.currentWeather(), this.camera.position);
      this.traffic.update(dt, new THREE.Vector3(Math.cos(this.attractA) * 40, 0, Math.sin(this.attractA) * 40), []);
      this.peds.update(dt, this.camera.position, null, 10);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (st.screen === "playing" && !st.dialog && !st.shop) this.simulate(dt);
    this.nightF = this.city.update(dt, this.timeMin, this.currentWeather(), this.camera.position);
    this.fx.update(dt);
    this.renderer.render(this.scene, this.camera);

    // FPS / debug
    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 0.5) {
      const fps = Math.round(this.frames / this.fpsT);
      this.frames = 0; this.fpsT = 0;
      if (bridge.fpsEl) {
        const inf = this.renderer.info.render;
        bridge.fpsEl.textContent = `FPS ${fps} · calls ${inf.calls} · tris ${(inf.triangles / 1000).toFixed(0)}k · ${this.mode} · peds ${this.peds.peds.length} · cars ${this.traffic.cars.length} · wanted ${this.wanted}`;
      }
    }
  }

  private simulate(dt: number) {
    const st = useNova.getState();
    // tempo & clima
    this.timeMin += dt;
    if (this.timeMin >= 1440) {
      this.timeMin -= 1440; this.day++;
      const r = Math.random();
      this.internalWeather = r < 0.6 ? "clear" : r < 0.85 ? "clouds" : "rain";
      st.patch({ day: this.day });
    }
    const clock = `${String(Math.floor(this.timeMin / 60)).padStart(2, "0")}:${String(Math.floor(this.timeMin % 60)).padStart(2, "0")}`;
    const wx = this.currentWeather();
    if (clock !== this.clockCache || st.weather !== wx) {
      this.clockCache = clock;
      st.patch({ clock, weather: wx, day: this.day });
      this.audio.rain(wx === "rain");
    }

    // entrada
    const k = this.keys;
    let mx = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0) + this.touch.mx;
    let mz = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0) + this.touch.mz;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const run = k.has("ShiftLeft") || k.has("ShiftRight");
    const jump = k.has("Space") || this.touch.jump;
    this.touch.jump = false;
    // câmera (toque)
    if (this.touch.camDX !== 0 || this.touch.camDY !== 0) {
      this.camYaw -= this.touch.camDX * 0.005;
      this.camPitch = Math.max(-0.35, Math.min(0.95, this.camPitch + this.touch.camDY * 0.004));
      this.touch.camDX = 0; this.touch.camDY = 0;
    }
    this.combat.firing = this.combat.firing || this.touch.fire;

    if (this.mode === "interior") {
      this.player.update(dt, { mx, mz, run, jump }, this.camYaw, this.activeColliders);
      if (this.player.pos.z < -4.1) this.exitInterior();
    } else if (this.mode === "drive" && this.currentVehicle) {
      const v = this.currentVehicle;
      const throttle = mz !== 0 ? mz : 0;
      const steer = -mx;
      v.update(dt, { throttle, steer, brake: k.has("Space") }, this.activeColliders);
      this.audio.engine(true, Math.min(1, Math.abs(v.speed) / v.def.maxSpeed));
      if (bridge.speedEl) bridge.speedEl.textContent = `${Math.round(Math.abs(v.speed) * 3.6)}`;
      // faróis
      v.mesh.headMat.emissiveIntensity = this.nightF > 0.4 ? 2.2 : 0;
      // atropelamento
      if (Math.abs(v.speed) > 7) {
        for (const d of this.peds.getDynamics()) {
          if (Math.hypot(d.x - v.pos.x, d.z - v.pos.z) < 1.7) {
            this.crime("ped");
            this.peds.panic(v.pos);
            break;
          }
        }
      }
      // colisão com outros veículos
      for (const c of this.traffic.cars) {
        const dx = c.v.pos.x - v.pos.x, dz = c.v.pos.z - v.pos.z;
        const dd = Math.hypot(dx, dz);
        if (dd < 3.4 && dd > 0.01) {
          const push = (3.4 - dd) / 2;
          v.pos.x -= (dx / dd) * push; v.pos.z -= (dz / dd) * push;
          c.v.pos.x += (dx / dd) * push; c.v.pos.z += (dz / dd) * push;
          if (Math.abs(v.speed) > 8) { this.audio.crash(); this.fx.burst(new THREE.Vector3(v.pos.x + dx / 2, 1, v.pos.z + dz / 2), "#cfd6dd", 6); v.speed *= 0.7; c.v.speed *= 0.3; }
        }
      }
      if (k.has("KeyE")) { this.keys.delete("KeyE"); this.exitVehicle(); }
    } else {
      this.player.update(dt, { mx, mz, run, jump }, this.camYaw, this.activeColliders);
      this.combat.updateVisibility();
    }

    // limites do mundo
    const HB = LAYOUT.HALF + LAYOUT.SAND_W - 2;
    this.player.pos.x = Math.max(-LAYOUT.HALF + 2, Math.min(HB + 44, this.player.pos.x));
    this.player.pos.z = Math.max(-LAYOUT.HALF + 2, Math.min(LAYOUT.HALF - 2, this.player.pos.z));

    // faróis do tráfego à noite
    for (const c of this.traffic.cars) c.v.mesh.headMat.emissiveIntensity = this.nightF > 0.4 ? 1.6 : 0;

    const playerPos = this.mode === "drive" && this.currentVehicle ? this.currentVehicle.pos : this.player.pos;
    const threat = this.wanted > 0 || this.combat.firing ? playerPos : null;
    this.traffic.update(dt, playerPos, [
      { x: playerPos.x, z: playerPos.z, r: this.mode === "drive" ? 2.4 : 0.6 },
      ...this.gang.filter((g) => g.state !== "dead").map((g) => ({ x: g.pos.x, z: g.pos.z, r: 0.5 })),
    ]);
    if (this.mode !== "interior") {
      this.peds.update(dt, playerPos, threat, useNova.getState().settings.quality === "low" ? 8 : 12);
      const policeRes = this.police.update(dt, playerPos, this.mode === "drive" ? this.currentVehicle : null, this.wanted, this.activeColliders);
      if (policeRes.rammed) { this.crime("police"); this.audio.crash(); }
      if (this.wanted > 0) {
        if (policeRes.canArrest) {
          this.arrestT += dt;
          if (this.arrestT > 2) this.arrested();
        } else this.arrestT = Math.max(0, this.arrestT - dt * 2);
        let near = false;
        for (const c of this.police.cars) if (c.active && c.v.pos.distanceTo(playerPos) < 60) near = true;
        if (!near) {
          this.farT += dt;
          if (this.farT > 16) {
            this.farT = 0;
            this.wanted = Math.max(0, this.wanted - 1);
            useNova.getState().patch({ wanted: this.wanted });
            if (this.wanted === 0) { this.audio.siren(false); useNova.getState().toast("Você despistou a ronda.", "info"); }
          }
        } else this.farT = 0;
      }
    }

    // capangas
    for (let i = this.gang.length - 1; i >= 0; i--) {
      const g = this.gang[i];
      const hitPlayer = g.update(dt, this.player.pos, (n) => {
        if (this.mode !== "drive") { st.damage(n); this.audio.hit(); if (st.health - n <= 0) this.downed(); }
      });
      if (hitPlayer) this.audio.hit();
      if (g.state === "dead" && g.deadT <= 0) { g.h.group.removeFromParent(); this.gang.splice(i, 1); }
    }

    if (this.mode === "drive") this.combat.firing = false; // sem drive-by: arma só a pé
    this.combat.update(dt);
    if (this.combat.punchAnim > 0.8) this.player.h.armR.rotation.x = -1.6 * this.combat.punchAnim;

    // regeneração
    this.regenT += dt;
    if (this.regenT > 4 && st.health > 0 && st.health < 100 && this.wanted === 0) {
      this.regenT = 0;
      st.heal(1);
    }

    // ambient lines
    this.ambientT -= dt;
    if (this.ambientT <= 0 && this.mode !== "interior") {
      this.ambientT = 45 + Math.random() * 40;
      const nearPed = this.peds.peds.find((p) => p.pos.distanceTo(playerPos) < 8);
      if (nearPed) {
        st.toast(`${nearPed.name}: “${AMBIENT_LINES[Math.floor(Math.random() * AMBIENT_LINES.length)]}”`, "info");
      }
    }

    this.updateObjectives(dt, playerPos);
    this.updatePrompts();
    this.updateMarker(dt);
    this.updateCamera(dt);
    this.syncBridge();

    // autosave
    this.autosaveT += dt;
    if (this.autosaveT > 90) { this.autosaveT = 0; this.save(true); }
  }

  /* ---------------- objetivos ---------------- */
  private updateObjectives(dt: number, playerPos: THREE.Vector3) {
    const st = useNova.getState();
    const dist = (at: { x: number; z: number }) => Math.hypot(at.x - playerPos.x, at.z - playerPos.z);
    if (this.mission) {
      const o = this.mission.objectives[this.objIdx];
      if (!o) return;
      switch (o.kind) {
        case "goto": if (this.mode !== "drive" && dist(o.at) < o.radius) this.completeObjective(); break;
        case "enterVehicle": if (this.mode === "drive") this.completeObjective(); break;
        case "driveTo": if (this.mode === "drive" && dist(o.at) < o.radius) this.completeObjective(); break;
        case "defeatGang": if (this.gangSpawned && this.gang.filter((g) => g.state !== "dead").length === 0) this.completeObjective(); break;
        case "checkpoints": {
          this.missionTimer -= dt;
          if (this.missionTimer <= 0) { this.failMission("Tempo esgotado! Osvaldo balançou a cabeça..."); break; }
          const p = o.points[this.checkpointIdx];
          if (this.mode === "drive" && Math.hypot(p.x - playerPos.x, p.z - playerPos.z) < o.radius) {
            this.checkpointIdx++;
            this.audio.pickup();
            if (this.checkpointIdx >= o.points.length) this.completeObjective();
            else st.patch({ objectiveText: `Checkpoint ${this.checkpointIdx + 1}/${o.points.length}` });
          }
          break;
        }
        case "escape": if (dist(o.at) < o.radius) this.completeObjective(); break;
        default: break;
      }
    }
    // trabalho
    if (this.jobPhase === "deliver") {
      this.jobTimer -= dt;
      if (this.jobTimer <= 0) {
        this.jobPhase = "off";
        st.patch({ jobActive: false, jobText: null });
        st.toast("Entrega atrasada — Bia vai ficar brava.", "warn");
      }
    }
  }

  private updatePrompts() {
    const cands: InteractCandidate[] = [];
    const p = this.player.pos;
    if (this.mode === "foot") {
      for (const v of this.vehicles) {
        if (!v.visible) continue;
        const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
        if (d < 3.4) cands.push({ d, label: `Dirigir ${v.def.name}`, act: () => this.enterVehicle(v) });
      }
      for (const n of this.npcs) {
        const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
        if (d < 2.7) cands.push({ d: d - 0.01, label: `Conversar com ${NPCS.find((x) => x.id === n.id)?.name ?? "NPC"}`, act: () => this.talkTo(n.id) });
      }
      const dd = Math.hypot(POI.pastelDoor.x - p.x, POI.pastelDoor.z - p.z);
      if (dd < 2.4) cands.push({ d: dd, label: "Entrar no Pastel da Marlene", act: () => this.enterInterior() });
      if (this.mission) {
        const o = this.mission.objectives[this.objIdx];
        if (o && o.kind === "pickup") {
          const d = Math.hypot(o.at.x - p.x, o.at.z - p.z);
          if (d < o.radius) cands.push({ d: d - 0.5, label: o.interactText, act: () => this.completeObjective() });
        }
      }
      if (this.jobPhase === "pickup") {
        const d = Math.hypot(POI.quiosque.x - p.x, POI.quiosque.z - p.z);
        if (d < 3.2) cands.push({ d: d - 0.5, label: "Pegar pacote de entrega", act: () => this.completeJobPickup() });
      }
      if (this.jobPhase === "deliver") {
        const drop = JOB_DROPS[this.jobDrop];
        const d = Math.hypot(drop.pos.x - p.x, drop.pos.z - p.z);
        if (d < 3.2) cands.push({ d: d - 0.5, label: "Entregar pacote", act: () => this.completeJobDrop() });
      }
    } else if (this.mode === "interior") {
      const d = Math.hypot(600 - p.x, 3.2 - p.z);
      if (d < 2.6) cands.push({ d, label: "Comprar no balcão", act: () => { this.lastDialogKey = "dlg_marlene_idle"; this.openShopFor("dlg_marlene_idle"); } });
      if (p.z < -3) cands.push({ d: 0.1, label: "Sair do Pastel", act: () => this.exitInterior() });
    } else if (this.mode === "drive") {
      cands.push({ d: 0, label: "Sair do veículo (E)", act: () => this.exitVehicle() });
    }
    cands.sort((a, b) => a.d - b.d);
    this.candidate = cands[0] ?? null;
    const label = this.candidate?.label ?? null;
    if (label !== this.lastPrompt && this.promptCd <= 0) {
      this.lastPrompt = label ?? "";
      this.promptCd = 0.12;
      useNova.getState().patch({ prompt: label });
    }
  }

  private talkTo(npcId: string) {
    // missão ativa com objetivo de conversa
    if (this.mission) {
      const o = this.mission.objectives[this.objIdx];
      if (o && o.kind === "talk" && o.npcId === npcId) { this.completeObjective(); return; }
    }
    // próxima missão disponível
    if (!this.mission && this.missionIdx < MISSIONS.length && MISSIONS[this.missionIdx].giver === npcId) {
      this.openDialog(GIVER_DIALOG[this.missionIdx]);
      return;
    }
    const idle = IDLE_DIALOG[npcId];
    if (idle) this.openDialog(idle);
  }

  /* ---------------- marcador 3D ---------------- */
  private updateMarker(dt: number) {
    let pos: { x: number; z: number } | null = null;
    let color = "#ffb454";
    if (this.mission) {
      const o = this.mission.objectives[this.objIdx];
      if (o) {
        switch (o.kind) {
          case "goto": case "driveTo": case "pickup": case "escape": pos = o.at; break;
          case "talk": { const n = this.npcs.find((x) => x.id === o.npcId); if (n) pos = { x: n.pos.x, z: n.pos.z }; break; }
          case "enterVehicle": {
            let best: Vehicle | null = null; let bd = 1e9;
            for (const v of this.vehicles) if (v.visible && !v.occupied) { const d = v.pos.distanceTo(this.player.pos); if (d < bd) { bd = d; best = v; } }
            if (best) pos = { x: best.pos.x, z: best.pos.z };
            break;
          }
          case "defeatGang": pos = POI.hideout; break;
          case "checkpoints": if (this.checkpointIdx < o.points.length) pos = o.points[this.checkpointIdx]; break;
        }
      }
    } else if (this.missionIdx < MISSIONS.length) {
      const g = MISSIONS[this.missionIdx].giver;
      const n = this.npcs.find((x) => x.id === g);
      if (n) { pos = { x: n.pos.x, z: n.pos.z }; color = "#ffcf5c"; }
    }
    if (this.jobPhase === "pickup") { pos = { x: POI.quiosque.x, z: POI.quiosque.z }; color = "#3ddbb4"; }
    if (this.jobPhase === "deliver") { pos = JOB_DROPS[this.jobDrop].pos; color = "#3ddbb4"; }
    if (pos && this.mode !== "interior") {
      this.marker.visible = true;
      this.marker.position.set(pos.x, 0, pos.z);
      this.beamMat.color.set(color);
      this.ringMat.color.set(color);
      const s = 1 + Math.sin(performance.now() * 0.005) * 0.18;
      this.marker.children[1].scale.set(s, s, s);
      this.marker.rotation.y += dt * 0.8;
    } else this.marker.visible = false;

    // sprites "!" dos NPCs
    for (const n of this.npcs) {
      const isGiver = !this.mission && this.missionIdx < MISSIONS.length && MISSIONS[this.missionIdx].giver === n.id;
      this.npcSpriteState(n, isGiver);
      n.sprite.position.y = 2.55 + Math.sin(performance.now() * 0.003 + n.pos.x) * 0.08;
    }
  }
  private npcSpriteCache = new WeakMap<THREE.SpriteMaterial, boolean>();
  private npcSpriteState(n: { mat: THREE.SpriteMaterial }, giver: boolean) {
    if (this.npcSpriteCache.get(n.mat) === giver) return;
    this.npcSpriteCache.set(n.mat, giver);
    n.mat.map = this.getBang(giver ? "#ffb454" : "#8b98a0");
    n.mat.needsUpdate = true;
  }

  /* ---------------- câmera ---------------- */
  private updateCamera(dt: number) {
    if (this.mode === "drive" && this.currentVehicle) {
      const v = this.currentVehicle;
      this.driveYaw = lerpAngle(this.driveYaw, v.heading + Math.PI, dt * 2.4);
      const d = 8.5 + Math.abs(v.speed) * 0.12;
      const desired = new THREE.Vector3(
        v.pos.x + Math.sin(this.driveYaw + (this.camYaw - this.driveYaw) * 0) * d * Math.cos(0.35),
        3.4 + Math.abs(v.speed) * 0.03,
        v.pos.z + Math.cos(this.driveYaw) * d * Math.cos(0.35)
      );
      this.camPos.lerp(desired, 1 - Math.exp(-6 * dt));
      this.camera.position.copy(this.camPos);
      const F = new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading));
      this.camera.lookAt(v.pos.x + F.x * 4, 1.4, v.pos.z + F.z * 4);
      return;
    }
    const target = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.65, this.player.pos.z);
    const pitch = this.camPitch + 0.3;
    const d = this.mode === "interior" ? Math.min(this.camDist, 4.5) : this.camDist;
    const desired = new THREE.Vector3(
      target.x - Math.sin(this.camYaw) * Math.cos(pitch) * d,
      target.y + Math.sin(pitch) * d,
      target.z - Math.cos(this.camYaw) * Math.cos(pitch) * d
    );
    desired.y = Math.max(0.6, desired.y);
    this.camPos.lerp(desired, 1 - Math.exp(-12 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(target);
  }

  /* ---------------- bridge p/ HUD ---------------- */
  private syncBridge() {
    const pv = this.mode === "drive" && this.currentVehicle ? this.currentVehicle.pos : this.player.pos;
    bridge.player.x = pv.x; bridge.player.z = pv.z;
    bridge.player.yaw = this.mode === "drive" && this.currentVehicle ? this.currentVehicle.heading : this.camYaw;
    const mk = bridge.markers;
    mk.length = 0;
    if (this.marker.visible) mk.push({ x: this.marker.position.x, z: this.marker.position.z, color: `#${this.beamMat.color.getHexString()}`, shape: "diamond" });
    if (!this.mission && this.missionIdx < MISSIONS.length) {
      const n = this.npcs.find((x) => x.id === MISSIONS[this.missionIdx].giver);
      if (n) mk.push({ x: n.pos.x, z: n.pos.z, color: "#ffcf5c", shape: "star" });
    }
    for (const c of this.police.cars) if (c.active) mk.push({ x: c.v.pos.x, z: c.v.pos.z, color: "#ff4d4d", shape: "dot" });
    const px = pv.x;
    useNova.getState();
    const district = px > 118 ? "Cais do Sol" : "Vila Aurora";
    const st = useNova.getState();
    if (st.district !== district) st.patch({ district });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}


