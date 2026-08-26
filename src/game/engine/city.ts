/* City_VilaAurora + Cais do Sol — mapa modular (terreno/vias/prédios/props/interior).
   A geometria é DERIVADA dos dados de bible.ts: o mesmo conteúdo gera o mapa Web
   e, futuramente, um script de Studio emitirá Parts equivalentes no Roblox. */
import * as THREE from "three";
import { LAYOUT, ROAD_LINES, BLOCK_CENTERS, POI, type Weather, type Quality } from "../content/bible";
import {
  facadeMapTexture, facadeEmissiveTexture, waterTexture, sandTexture,
  glowTexture, clockFaceTexture, menuBoardTexture, awningTexture, signTexture,
} from "./textures";

export interface Collider { x: number; z: number; hw: number; hd: number }

export interface City {
  group: THREE.Group;
  interior: THREE.Group;
  colliders: Collider[];
  interiorColliders: Collider[];
  sun: THREE.DirectionalLight;
  stars: THREE.Points;
  rain: THREE.Points;
  rainGeo: THREE.BufferGeometry;
  windowMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
  streetLights: THREE.PointLight[];
  waterMat: THREE.MeshStandardMaterial;
  sack: THREE.Group;
  applyQuality: (q: Quality) => void;
  update: (dt: number, timeMin: number, weather: Weather, camPos: THREE.Vector3) => number;
}

/* ---------- RNG determinístico (mapa idêntico a cada carga) ---------- */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/* ---------- PINTURA DO MAPA (textura do chão + base do minimapa) ---------- */
export function paintCityMap(g: CanvasRenderingContext2D, px: number) {
  const w2p = (v: number) => ((v + LAYOUT.HALF) / LAYOUT.SIZE) * px;
  const m = (v: number) => (v / LAYOUT.SIZE) * px;
  // calçadas
  g.fillStyle = "#8f8a7b";
  g.fillRect(0, 0, px, px);
  // lotes (manchas sutis por quarteirão)
  for (let i = 0; i < LAYOUT.N; i++)
    for (let j = 0; j < LAYOUT.N; j++) {
      const x = w2p(BLOCK_CENTERS[i] - LAYOUT.BLOCK / 2), y = w2p(BLOCK_CENTERS[j] - LAYOUT.BLOCK / 2);
      g.fillStyle = hash(i * 31 + j * 7) > 0.5 ? "#87826f" : "#958f7d";
      g.fillRect(x, y, m(LAYOUT.BLOCK), m(LAYOUT.BLOCK));
    }
  // vias
  g.fillStyle = "#3c4148";
  for (const r of ROAD_LINES) {
    g.fillRect(0, w2p(r - LAYOUT.ROAD / 2), px, m(LAYOUT.ROAD));
    g.fillRect(w2p(r - LAYOUT.ROAD / 2), 0, m(LAYOUT.ROAD), px);
  }
  // faixas centrais tracejadas
  g.fillStyle = "#cfc49a";
  for (const r of ROAD_LINES)
    for (let d = -LAYOUT.HALF; d < LAYOUT.HALF; d += 7) {
      if (Math.abs(((d + LAYOUT.HALF) % LAYOUT.CELL)) < LAYOUT.ROAD + 4) continue;
      g.fillRect(w2p(d), w2p(r - 0.35), m(3.4), m(0.7));
      g.fillRect(w2p(r - 0.35), w2p(d), m(0.7), m(3.4));
    }
  // travessias nas interseções
  g.fillStyle = "rgba(230,225,205,0.55)";
  for (const rx of ROAD_LINES)
    for (const rz of ROAD_LINES) {
      for (let k = -2; k <= 2; k++) {
        g.fillRect(w2p(rx - 5.5), w2p(rz + k * 2.2 - 0.5), m(2.4), m(1));
        g.fillRect(w2p(rx + 3.1), w2p(rz + k * 2.2 - 0.5), m(2.4), m(1));
      }
    }
  // Largo do Relógio (pavimento)
  g.fillStyle = "#a8815f";
  g.fillRect(w2p(-29 - 20), w2p(-29 - 20), m(40), m(40));
  // Praça das Figueiras (grama)
  g.fillStyle = "#4f7d4a";
  g.fillRect(w2p(29 - 20), w2p(29 - 20), m(40), m(40));
  g.fillStyle = "#3f6b3e";
  for (let k = 0; k < 10; k++) {
    const tx = 29 - 16 + hash(k * 3) * 32, tz = 29 - 16 + hash(k * 5 + 1) * 32;
    g.beginPath(); g.arc(w2p(tx), w2p(tz), m(2.6), 0, Math.PI * 2); g.fill();
  }
  // pátios de armazém (concreto)
  g.fillStyle = "#7d7f80";
  for (const j of [1, 2, 3]) g.fillRect(w2p(123), w2p(BLOCK_CENTERS[j] - 22), m(44), m(44));
}

/* ---------- CONSTRUÇÃO ---------- */
export function buildCity(scene: THREE.Scene): City {
  const group = new THREE.Group();
  group.name = "City_VilaAurora";
  scene.add(group);
  const colliders: Collider[] = [];
  const H = LAYOUT.HALF;

  /* Chão */
  const groundC = document.createElement("canvas");
  groundC.width = groundC.height = 2048;
  paintCityMap(groundC.getContext("2d")!, 2048);
  const groundTex = new THREE.CanvasTexture(groundC);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = 4;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(LAYOUT.SIZE, LAYOUT.SIZE),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  /* Praia + mar (leste) */
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(LAYOUT.SAND_W + 4, LAYOUT.SIZE),
    new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(H + LAYOUT.SAND_W / 2 - 1, -0.06, 0);
  sand.receiveShadow = true;
  group.add(sand);

  const waterMat = new THREE.MeshStandardMaterial({ map: waterTexture(), roughness: 0.32, metalness: 0.45 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(260, LAYOUT.SIZE + 200), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAYOUT.WATER_X + 130, -0.42, 0);
  group.add(water);
  // barreira da água (vão liberado apenas para o pier, z ≈ -10)
  colliders.push({ x: 215, z: -100, hw: 1.2, hd: 87 }, { x: 215, z: 96, hw: 1.2, hd: 104 });

  /* Prédios genéricos (InstancedMesh) */
  const bTint = ["#c96f4a", "#d8a03c", "#7a9e7e", "#5f88a5", "#b56576", "#c9b458", "#8d99ae", "#a5673f", "#9c6b9e"];
  interface Lot { x: number; z: number; w: number; d: number; h: number; c: string }
  const lots: Lot[] = [];
  const special = new Set(["1,1", "4,1", "1,2", "2,2", "3,3", "0,4", "4,4", "5,1", "5,2", "5,3", "5,0", "0,0"]);
  const box = (x: number, z: number, w: number, d: number, h: number, mat: THREE.Material, collide = true) => {
    const msh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    msh.position.set(x, h / 2, z);
    msh.castShadow = true; msh.receiveShadow = true;
    group.add(msh);
    if (collide) colliders.push({ x, z, hw: w / 2, hd: d / 2 });
    return msh;
  };

  for (let i = 0; i < LAYOUT.N; i++)
    for (let j = 0; j < LAYOUT.N; j++) {
      if (special.has(`${i},${j}`)) continue;
      const cx = BLOCK_CENTERS[i], cz = BLOCK_CENTERS[j];
      const quads = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      quads.forEach(([qx, qz], k) => {
        const r = hash(i * 100 + j * 10 + k);
        if (r > 0.86) return; // terreno baldio
        const w = 12 + hash(i + j * 9 + k * 3) * 7;
        const d = 12 + hash(i * 7 + j + k * 5) * 7;
        const h = 8 + hash(i * 13 + j * 17 + k) * 20;
        lots.push({
          x: cx + qx * (LAYOUT.BLOCK / 4), z: cz + qz * (LAYOUT.BLOCK / 4),
          w, d, h, c: bTint[Math.floor(r * bTint.length)],
        });
      });
    }

  const windowMat = new THREE.MeshStandardMaterial({
    map: facadeMapTexture(), emissiveMap: facadeEmissiveTexture(),
    emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0, roughness: 0.9,
  });
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMesh = new THREE.InstancedMesh(bGeo, windowMat, lots.length);
  bMesh.castShadow = true; bMesh.receiveShadow = true;
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  lots.forEach((l, idx) => {
    mtx.makeScale(l.w, l.h, l.d);
    mtx.setPosition(l.x, l.h / 2, l.z);
    bMesh.setMatrixAt(idx, mtx);
    bMesh.setColorAt(idx, col.set(l.c));
    colliders.push({ x: l.x, z: l.z, hw: l.w / 2, hd: l.d / 2 });
  });
  if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
  group.add(bMesh);

  const concrete = new THREE.MeshStandardMaterial({ color: "#9a938a", roughness: 0.95 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: "#4a5058", roughness: 0.6, metalness: 0.4 });

  /* --- Marcos e POIs --- */
  // Largo do Relógio — Landmark_ClockTower
  box(POI.relogio.x, POI.relogio.z, 6, 6, 22, new THREE.MeshStandardMaterial({ color: "#c9b458", roughness: 0.85 }));
  const faceMat = new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.7 });
  [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dz]) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), faceMat);
    f.position.set(POI.relogio.x + dx * 3.02, 18.5, POI.relogio.z + dz * 3.02);
    if (dx) f.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (dz < 0) f.rotation.y = Math.PI;
    group.add(f);
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 4, 4), new THREE.MeshStandardMaterial({ color: "#8a3d2a", roughness: 0.8 }));
  roof.position.set(POI.relogio.x, 24, POI.relogio.z);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  // Building_Shop_Pastel_01
  const pastel = box(POI.pastel.x, POI.pastel.z, 12, 10, 5.5, new THREE.MeshStandardMaterial({ color: "#e8b23c", roughness: 0.9 }));
  pastel.name = "Building_Shop_Pastel_01";
  const awn = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.25, 3), new THREE.MeshStandardMaterial({ map: awningTexture("#e0563f", "#f2e9d8") }));
  awn.position.set(POI.pastel.x, 4.1, POI.pastel.z - 6.3);
  awn.rotation.x = 0.18;
  group.add(awn);
  const signP = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), new THREE.MeshStandardMaterial({ map: signTexture("PASTEL DA MARLENE", "#8a2f1f", "#ffd9a0") }));
  signP.position.set(POI.pastel.x, 5.9, POI.pastel.z - 5.05);
  group.add(signP);

  // Building_Gas_01 (Oficina Braga & Gás)
  box(95, -95, 14, 12, 6, new THREE.MeshStandardMaterial({ color: "#7a9e7e", roughness: 0.9 }));
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 14), new THREE.MeshStandardMaterial({ color: "#d8d2c4", roughness: 0.8 }));
  canopy.position.set(83, -84, 0); canopy.position.set(83, 5.5, -84);
  canopy.castShadow = true;
  group.add(canopy);
  [[-8, -4.5], [-8, 4.5]].forEach(([ox, oz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 5.5), darkMetal);
    p.position.set(83 + ox, 2.75, -84 + oz);
    group.add(p);
  });
  [[80, -84], [86, -84]].forEach(([px2, pz2]) => box(px2, pz2, 1.4, 2.4, 1.6, new THREE.MeshStandardMaterial({ color: "#c8502e", roughness: 0.7 })));
  const signG = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.8), new THREE.MeshStandardMaterial({ map: signTexture("BRAGA & GÁS", "#2c4a63", "#ffd9a0") }));
  signG.position.set(95, 6.9, -101.1);
  signG.rotation.y = Math.PI;
  group.add(signG);

  // Prop_Kiosk_01 (Quiosque VaiVem)
  const kiosk = box(POI.quiosque.x, POI.quiosque.z, 4.2, 3.6, 3, new THREE.MeshStandardMaterial({ color: "#2e8f7a", roughness: 0.85 }));
  kiosk.name = "Prop_Kiosk_01";
  const kSign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), new THREE.MeshStandardMaterial({ map: signTexture("VAIVEM", "#0c2229", "#3ddbb4") }));
  kSign.position.set(POI.quiosque.x, 3.6, POI.quiosque.z - 1.85);
  group.add(kSign);
  // abrigo de ônibus
  const shelter = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 2.4), darkMetal);
  shelter.position.set(-92, 2.6, -30);
  group.add(shelter);
  [[-94.6, -30], [-89.4, -30]].forEach(([sx, sz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6), darkMetal);
    p.position.set(sx, 1.3, sz);
    group.add(p);
  });

  // Building_Hospital_01
  const hosp = box(POI.hospital.x, 95, 22, 14, 17, new THREE.MeshStandardMaterial({ color: "#d8d2c4", roughness: 0.9 }));
  hosp.name = "Building_Hospital_01";
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ map: signTexture("+", "#e8ecef", "#e0563f"), transparent: true }));
  cross.position.set(POI.hospital.x, 19, 87.9);
  group.add(cross);

  // Building_Police_01
  const police = box(POI.delegacia.x, 95, 18, 14, 11, new THREE.MeshStandardMaterial({ color: "#5f88a5", roughness: 0.9 }));
  police.name = "Building_Police_01";
  const signD = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.8), new THREE.MeshStandardMaterial({ map: signTexture("3ª CIA — PM", "#23303c", "#cfe8ff") }));
  signD.position.set(POI.delegacia.x, 12, 87.9);
  group.add(signD);

  // Armazéns do Cais
  const whMat1 = new THREE.MeshStandardMaterial({ color: "#8a5a3b", roughness: 0.95 });
  const whMat2 = new THREE.MeshStandardMaterial({ color: "#6d7a6a", roughness: 0.95 });
  box(138, -87, 26, 22, 9, whMat2);
  box(POI.armazem.x, POI.armazem.z, 26, 20, 8, whMat1);
  box(135, 29, 22, 18, 8, whMat2);
  // baldios cercados (5,0) e (0,0): muretas baixas
  [[145, -145], [-145, -145]].forEach(([lx, lz]) => {
    [[0, -21, 42, 1], [0, 21, 42, 1], [-21, 0, 1, 42], [21, 0, 1, 42]].forEach(([ox, oz, w, d]) =>
      box(lx + ox, lz + oz, w, d, 1.1, concrete, false)
    );
  });

  /* Pier + caixas + fardo */
  const plankMat = new THREE.MeshStandardMaterial({ color: "#7a5c3a", roughness: 0.95 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(50, 0.35, 4.4), plankMat);
  pier.position.set(224, 0.15, -10);
  pier.receiveShadow = true;
  group.add(pier);
  colliders.push({ x: 224, z: -8.4, hw: 25, hd: 0.3 }, { x: 224, z: -11.6, hw: 25, hd: 0.3 }, { x: 248.6, z: -10, hw: 0.4, hd: 2.2 });
  for (let k = 0; k < 6; k++) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.4), plankMat);
    pil.position.set(204 + k * 8.5, -0.9, k % 2 ? -8.4 : -11.6);
    group.add(pil);
  }
  const crateMat = new THREE.MeshStandardMaterial({ color: "#a3703c", roughness: 0.9 });
  const crates = new THREE.Group();
  [[0, 0, 0], [1.5, 0, 0.4], [0.7, 1.4, 0], [-1.3, 0, -0.3]].forEach(([ox, oy, oz]) => {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), crateMat);
    cr.position.set(ox, 0.75 + oy, oz);
    cr.castShadow = true;
    crates.add(cr);
  });
  crates.position.set(POI.crates.x, 0.32, POI.crates.z);
  group.add(crates);
  colliders.push({ x: POI.crates.x, z: POI.crates.z, hw: 2.2, hd: 1.6 });

  const sack = new THREE.Group();
  const sackMat = new THREE.MeshStandardMaterial({ color: "#e3d7bd", roughness: 1 });
  [[0, 0], [0.7, 0.5]].forEach(([ox, oz], i2) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.7), sackMat);
    s.position.set(ox, 0.4 + (i2 ? 0.75 : 0), oz);
    s.rotation.y = i2 ? 0.5 : 0;
    s.castShadow = true;
    sack.add(s);
  });
  sack.position.set(POI.sack.x, 0, POI.sack.z);
  group.add(sack);

  /* Árvores (instanced) */
  const treePos: [number, number, number][] = [];
  for (let k = 0; k < 14; k++)
    treePos.push([29 - 16 + hash(k * 3) * 32, 29 - 16 + hash(k * 5 + 1) * 32, 2.4 + hash(k) * 1.6]);
  for (let i = 0; i < LAYOUT.N; i++) {
    treePos.push([BLOCK_CENTERS[i] + 20.5, -52, 2.6], [BLOCK_CENTERS[i] - 20.5, 52, 2.6]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.2);
  const crownGeo = new THREE.IcosahedronGeometry(1.5, 1);
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#5c4326", roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: "#3f6b3e", roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePos.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePos.length);
  crowns.castShadow = true;
  treePos.forEach(([tx, tz, s], idx) => {
    mtx.makeTranslation(tx, 1.1, tz);
    trunks.setMatrixAt(idx, mtx);
    mtx.makeScale(s * 0.8, s * 0.8, s * 0.8);
    mtx.setPosition(tx, 2.4 + s * 0.5, tz);
    crowns.setMatrixAt(idx, mtx);
    colliders.push({ x: tx, z: tz, hw: 0.35, hd: 0.35 });
  });
  group.add(trunks, crowns);

  /* Postes de luz (instanced) + bulbos emissivos */
  const lampGeo = new THREE.CylinderGeometry(0.1, 0.14, 6);
  const lampMat = new THREE.MeshStandardMaterial({ color: "#31363c", roughness: 0.6, metalness: 0.5 });
  const lampPos: [number, number][] = [];
  for (const rx of ROAD_LINES) for (const rz of ROAD_LINES) lampPos.push([rx + 8, rz + 8]);
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampPos.length);
  const bulbMat = new THREE.MeshStandardMaterial({ color: "#5c5346", emissive: new THREE.Color("#ffc46b"), emissiveIntensity: 0, roughness: 0.5 });
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 8), bulbMat, lampPos.length);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  lampPos.forEach(([lx, lz], idx) => {
    mtx.makeTranslation(lx, 3, lz);
    lamps.setMatrixAt(idx, mtx);
    mtx.makeTranslation(lx, 6.05, lz);
    bulbs.setMatrixAt(idx, mtx);
    if (idx % 6 === 0) {
      const sp = new THREE.Sprite(glowMat);
      sp.position.set(lx, 6, lz);
      sp.scale.set(5, 5, 1);
      group.add(sp);
    }
  });
  group.add(lamps, bulbs);

  /* Bancos */
  const benchMat = new THREE.MeshStandardMaterial({ color: "#5c4326", roughness: 0.9 });
  [[-24, -40], [-34, -40], [-40, -24], [24, 40], [34, 40], [40, 34]].forEach(([bx2, bz2]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.7), benchMat);
    b.position.set(bx2, 0.45, bz2);
    b.castShadow = true;
    group.add(b);
  });

  /* ----- Interior: Pastel da Marlene (Interior_Shop_Pastel_01) ----- */
  const interior = new THREE.Group();
  interior.name = "Interior_Shop_Pastel_01";
  interior.position.set(600, 0, 0);
  interior.visible = false;
  scene.add(interior);
  const intColliders: Collider[] = [];
  const floorMat = new THREE.MeshStandardMaterial({ color: "#7a5c3a", roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: "#d8a03c", roughness: 0.95 });
  const iFloor = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), floorMat);
  iFloor.rotation.x = -Math.PI / 2; iFloor.position.y = 0.01;
  interior.add(iFloor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), new THREE.MeshStandardMaterial({ color: "#c9b458" }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.4;
  interior.add(ceil);
  const wallBox = (x: number, z: number, w: number, d: number) => {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, d), wallMat);
    wl.position.set(x, 1.7, z);
    interior.add(wl);
    intColliders.push({ x: 600 + x, z, hw: w / 2, hd: d / 2 });
  };
  wallBox(0, 4.6, 12.4, 0.4);   // norte
  wallBox(-6.1, 0, 0.4, 9);     // oeste
  wallBox(6.1, 0, 0.4, 9);      // leste
  wallBox(-3.6, -4.6, 5, 0.4);  // sul (vão da porta no meio)
  wallBox(3.6, -4.6, 5, 0.4);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, 1.2), new THREE.MeshStandardMaterial({ color: "#8a5a2e", roughness: 0.8 }));
  counter.position.set(600, 0.55, 3.2);
  interior.add(counter);
  intColliders.push({ x: 600, z: 3.2, hw: 3.5, hd: 0.6 });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.6), new THREE.MeshStandardMaterial({ map: menuBoardTexture(), emissive: new THREE.Color("#ffffff"), emissiveMap: menuBoardTexture(), emissiveIntensity: 0.55 }));
  board.position.set(600, 2.3, 4.35);
  board.rotation.y = Math.PI;
  interior.add(board);
  const winGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.8), new THREE.MeshStandardMaterial({ color: "#0c2229", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0.9 }));
  winGlow.position.set(-5.88, 1.9, 0);
  winGlow.rotation.y = Math.PI / 2;
  interior.add(winGlow);
  [[-3, 1.6], [-1, 1.6], [1, 1.6]].forEach(([sx2, sz2]) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.7), benchMat);
    st.position.set(600 + sx2, 0.35, sz2);
    interior.add(st);
  });
  const iLight = new THREE.PointLight("#ffd9a0", 26, 16, 1.6);
  iLight.position.set(600, 3, 0);
  interior.add(iLight);
  interior.add(new THREE.AmbientLight("#ffe9c8", 0.5));

  /* ----- Iluminação & ambiente ----- */
  const hemi = new THREE.HemisphereLight("#bcd8e0", "#3a3a34", 0.6);
  scene.add(hemi);
  const amb = new THREE.AmbientLight("#8899a5", 0.25);
  scene.add(amb);
  const sun = new THREE.DirectionalLight("#ffe3b8", 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -120; sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120; sun.shadow.camera.bottom = -120;
  sun.shadow.camera.far = 500;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(sun.target);

  // estrelas
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.48 + 0.05;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * 480;
    starPos[i * 3 + 1] = Math.sin(e) * 480;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 480;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: "#cfe0ff", size: 1.6, transparent: true, opacity: 0, sizeAttenuation: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // chuva
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 70;
    rainPos[i * 3 + 1] = Math.random() * 30;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: "#9fc8d8", size: 0.09, transparent: true, opacity: 0.55 });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.visible = false;
  scene.add(rain);

  // pontos de luz de destaque (praça/pastel/posto)
  const streetLights: THREE.PointLight[] = [];
  [[POI.relogio.x, POI.relogio.z], [POI.pastel.x, POI.pastel.z - 6], [83, -84]].forEach(([lx, lz]) => {
    const pl = new THREE.PointLight("#ffc46b", 0, 26, 1.8);
    pl.position.set(lx, 5.5, lz);
    scene.add(pl);
    streetLights.push(pl);
  });

  scene.fog = new THREE.Fog("#8fc0d4", 60, 260);

  /* ----- update ambiental ----- */
  const dayCol = new THREE.Color("#7fc4d8"), duskCol = new THREE.Color("#f4763f"), nightCol = new THREE.Color("#0a1420");
  const cloudCol = new THREE.Color("#5a6a70"), tmp = new THREE.Color(), tmp2 = new THREE.Color();
  let glowPulse = 0;

  function update(dt: number, timeMin: number, weather: Weather, camPos: THREE.Vector3): number {
    const elev = Math.sin(((timeMin - 360) / 1440) * Math.PI * 2); // -1..1 (nasce 6h, põe 18h)
    const daylight = Math.max(0, elev);
    const nightF = Math.min(1, Math.max(0, 0.35 - elev * 1.4));
    const duskF = Math.max(0, 1 - Math.abs(elev) * 4) * (weather === "clear" ? 1 : 0.4);

    tmp.copy(dayCol).lerp(duskCol, duskF).lerp(nightCol, nightF);
    if (weather !== "clear") tmp.lerp(cloudCol, weather === "rain" ? 0.55 : 0.35);
    scene.background = tmp.clone();
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(tmp);

    const wMul = weather === "rain" ? 0.45 : weather === "clouds" ? 0.7 : 1;
    sun.intensity = 0.25 + daylight * 2.4 * wMul;
    sun.color.copy(tmp2.set("#ffe3b8").lerp(new THREE.Color("#ff9a5c"), duskF));
    const az = ((timeMin / 1440) * Math.PI * 2) + Math.PI / 2;
    sun.position.set(camPos.x + Math.cos(az) * 180, Math.max(20, elev * 220), camPos.z + Math.sin(az) * 180);
    sun.target.position.set(camPos.x, 0, camPos.z);
    hemi.intensity = 0.22 + daylight * 0.5 * wMul;
    amb.intensity = 0.12 + daylight * 0.2;

    windowMat.emissiveIntensity = nightF * 1.15;
    bulbMat.emissiveIntensity = nightF * 2.6;
    glowMat.opacity = nightF * 0.5;
    streetLights.forEach((pl) => (pl.intensity = nightF * 30));
    (starMat as THREE.PointsMaterial).opacity = nightF * (weather === "clear" ? 0.9 : 0.15);

    // água
    (waterMat.map as THREE.Texture).offset.x += dt * 0.015;
    (waterMat.map as THREE.Texture).offset.y += dt * 0.006;

    // chuva
    const raining = weather === "rain";
    rain.visible = raining;
    if (raining) {
      glowPulse += dt;
      const arr = rainGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < 900; i++) {
        arr[i * 3 + 1] -= dt * 26;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 26 + Math.random() * 4;
      }
      rainGeo.attributes.position.needsUpdate = true;
      rain.position.set(camPos.x, 0, camPos.z);
    }
    stars.position.set(camPos.x, 0, camPos.z);
    return nightF;
  }

  function applyQuality(q: Quality) {
    const fog = scene.fog as THREE.Fog;
    if (q === "low") { sun.castShadow = false; fog.far = 150; }
    else if (q === "med") { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); fog.far = 260; }
    else { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); fog.far = 360; }
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null as any; }
  }

  return {
    group, interior, colliders, interiorColliders: intColliders,
    sun, stars, rain, rainGeo, windowMat, lampMat: bulbMat, streetLights,
    waterMat, sack, applyQuality, update,
  };
}

/* ---------- Colisão círculo × AABB (plano XZ) ---------- */
export function resolveCircle(pos: THREE.Vector3, r: number, colliders: Collider[]): boolean {
  let hit = false;
  for (const c of colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const px = c.hw + r - Math.abs(dx);
    if (px <= 0) continue;
    const pz = c.hd + r - Math.abs(dz);
    if (pz <= 0) continue;
    hit = true;
    if (px < pz) pos.x += dx > 0 ? px : -px;
    else pos.z += dz > 0 ? pz : -pz;
  }
  return hit;
}
