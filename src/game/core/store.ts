/* Estado global (HUD ↔ engine) + bridge de dados por-frame.
   O engine lê/escreve via useNova.getState(); a UI re-renderiza só quando necessário. */
import { create } from "zustand";
import type { Quality, Weather } from "../content/bible";

export type Screen = "title" | "playing" | "paused" | "gameover";

export interface Toast { id: number; text: string; kind: "info" | "money" | "warn" | "mission" }
export interface ActiveDialog {
  title: string;
  lines: { speaker: string; text: string }[];
  choices: { label: string; action: "startMission" | "openShop" | "startJob" | "close" }[];
}
export interface ActiveShop {
  npcId: string; title: string;
  items: { id: string; name: string; desc: string; price: number; kind: string; heal?: number; ammo?: number; vehicleId?: string }[];
}

export interface Settings { quality: Quality; sensitivity: number; volume: number; weather: "auto" | Weather }

interface NovaState {
  screen: Screen;
  gameOverInfo: string;
  money: number; health: number; maxHealth: number;
  ammoMag: number; ammoReserve: number;
  wanted: number; reputation: number;
  clock: string; day: number; weather: Weather;
  district: string;
  objectiveTitle: string | null; objectiveText: string | null;
  missionActive: boolean; missionsDone: number; chapterDone: boolean;
  prompt: string | null;
  toasts: Toast[];
  dialog: ActiveDialog | null;
  shop: ActiveShop | null;
  inVehicle: boolean; vehicleName: string;
  hasGun: boolean; weaponOut: boolean; weaponName: string;
  jobActive: boolean; jobText: string | null;
  showDebug: boolean;
  settings: Settings;
  saveExists: boolean;
  installAvailable: boolean;
  chapter1DoneSeen: boolean;

  setScreen: (s: Screen) => void;
  toast: (text: string, kind?: Toast["kind"]) => void;
  addMoney: (n: number) => void;
  damage: (n: number) => void;
  heal: (n: number) => void;
  patch: (p: Partial<NovaState>) => void;
}

let toastId = 1;

export const useNova = create<NovaState>((set, get) => ({
  screen: "title",
  gameOverInfo: "",
  money: 150, health: 100, maxHealth: 100,
  ammoMag: 0, ammoReserve: 0,
  wanted: 0, reputation: 0,
  clock: "08:30", day: 1, weather: "clear",
  district: "Vila Aurora",
  objectiveTitle: null, objectiveText: null,
  missionActive: false, missionsDone: 0, chapterDone: false,
  prompt: null,
  toasts: [],
  dialog: null, shop: null,
  inVehicle: false, vehicleName: "",
  hasGun: false, weaponOut: false, weaponName: "Punhos",
  jobActive: false, jobText: null,
  showDebug: false,
  settings: { quality: "med", sensitivity: 1, volume: 0.7, weather: "auto" },
  saveExists: false,
  installAvailable: false,
  chapter1DoneSeen: false,

  setScreen: (s) => set({ screen: s }),
  toast: (text, kind = "info") => {
    const t: Toast = { id: toastId++, text, kind };
    set({ toasts: [...get().toasts.slice(-3), t] });
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== t.id) }), 4200);
  },
  addMoney: (n) => set({ money: Math.max(0, get().money + n) }),
  damage: (n) => set({ health: Math.max(0, get().health - n) }),
  heal: (n) => set({ health: Math.min(get().maxHealth, get().health + n) }),
  patch: (p) => set(p),
}));

/* ---------- bridge por-frame (sem re-render do React) ---------- */
export interface MiniMarker { x: number; z: number; color: string; shape: "dot" | "diamond" | "star" | "square" }
export const bridge: {
  minimap: HTMLCanvasElement | null;
  speedEl: HTMLElement | null;
  fpsEl: HTMLElement | null;
  player: { x: number; z: number; yaw: number };
  markers: MiniMarker[];
  game: any; // instância do Game (evita import circular)
} = {
  minimap: null,
  speedEl: null,
  fpsEl: null,
  player: { x: 0, z: 0, yaw: 0 },
  markers: [],
  game: null,
};

/* ---------- persistência simples ---------- */
export const SAVE_KEY = "novaAurora.save.v1";
export const SETTINGS_KEY = "novaAurora.settings.v1";

export function loadSettings(): Settings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? (JSON.parse(raw) as Settings) : null;
  } catch { return null; }
}
export function persistSettings(s: Settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* armazenamento indisponível */ }
}
export function hasSave(): boolean {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
}
