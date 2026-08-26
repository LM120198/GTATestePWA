/* HUD — minimapa vivo, recursos, procurado, objetivo, prompts e toasts. */
import { useEffect, useRef, useState } from "react";
import { useNova, bridge } from "../game/core/store";
import { paintCityMap } from "../game/engine/city";
import { LAYOUT, POI } from "../game/content/bible";

const MAP_W = 360; // canvas do minimapa (2x para nitidez)
const SCALE = MAP_W / (LAYOUT.SIZE + 44);
const OY = (MAP_W - LAYOUT.SIZE * SCALE) / 2;
const wx = (x: number) => (x + LAYOUT.HALF) * SCALE;
const wz = (z: number) => (z + LAYOUT.HALF) * SCALE + OY;

function makeBase(): HTMLCanvasElement {
  const base = document.createElement("canvas");
  base.width = base.height = MAP_W;
  const g = base.getContext("2d")!;
  g.fillStyle = "#0e3a46";
  g.fillRect(0, 0, MAP_W, MAP_W);
  const temp = document.createElement("canvas");
  temp.width = temp.height = Math.round(LAYOUT.SIZE * SCALE);
  paintCityMap(temp.getContext("2d")!, temp.width);
  g.drawImage(temp, 0, OY);
  // praia + mar
  g.fillStyle = "#c9b183";
  g.fillRect(wx(LAYOUT.HALF), OY, wx(LAYOUT.WATER_X) - wx(LAYOUT.HALF), LAYOUT.SIZE * SCALE);
  // POIs estáticos
  const poi = (x: number, z: number, c: string, s = 5) => {
    g.fillStyle = c;
    g.fillRect(wx(x) - s / 2, wz(z) - s / 2, s, s);
  };
  poi(POI.pastel.x, POI.pastel.z, "#ff5c3d", 6);
  poi(POI.posto.x, POI.posto.z, "#7a9e7e", 5);
  poi(POI.quiosque.x, POI.quiosque.z, "#3ddbb4", 5);
  poi(POI.delegacia.x, POI.delegacia.z, "#5f88a5", 6);
  poi(POI.hospital.x, POI.hospital.z, "#e9f2ef", 6);
  poi(POI.relogio.x, POI.relogio.z, "#ffcf5c", 5);
  poi(POI.pier.x, POI.pier.z, "#a3703c", 6);
  // vinheta
  const v = g.createRadialGradient(MAP_W / 2, MAP_W / 2, MAP_W * 0.35, MAP_W / 2, MAP_W / 2, MAP_W * 0.72);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(4,10,12,0.75)");
  g.fillStyle = v;
  g.fillRect(0, 0, MAP_W, MAP_W);
  return base;
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    bridge.minimap = cv;
    const base = makeBase();
    const g = cv.getContext("2d")!;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      g.drawImage(base, 0, 0);
      // marcadores dinâmicos
      for (const m of bridge.markers) {
        const x = wx(m.x), y = wz(m.z);
        g.fillStyle = m.color;
        if (m.shape === "diamond") {
          g.save();
          g.translate(x, y);
          g.rotate(Math.PI / 4);
          g.fillRect(-4, -4, 8, 8);
          g.restore();
          g.globalAlpha = 0.35;
          g.beginPath(); g.arc(x, y, 10 + Math.sin(performance.now() * 0.006) * 2.5, 0, Math.PI * 2);
          g.strokeStyle = m.color; g.lineWidth = 2; g.stroke();
          g.globalAlpha = 1;
        } else if (m.shape === "star") {
          g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
          g.strokeStyle = m.color; g.lineWidth = 1.5;
          g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.stroke();
        } else {
          g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
        }
      }
      // jogador
      const p = bridge.player;
      const x = wx(p.x), y = wz(p.z);
      g.save();
      g.translate(x, y);
      g.rotate(-p.yaw + Math.PI);
      g.fillStyle = "#e9f2ef";
      g.strokeStyle = "rgba(8,16,20,0.8)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -8); g.lineTo(6, 7); g.lineTo(0, 3.5); g.lineTo(-6, 7);
      g.closePath();
      g.fill(); g.stroke();
      g.restore();
    };
    draw();
    return () => { cancelAnimationFrame(raf); bridge.minimap = null; };
  }, []);
  return <canvas ref={ref} width={MAP_W} height={MAP_W} className="h-full w-full" />;
}

function WantedStars({ n }: { n: number }) {
  return (
    <div className={`flex gap-1 ${n > 0 ? "blink" : ""}`}>
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} width="20" height="20" viewBox="0 0 24 24" className={i < n ? "text-[#ff4d4d]" : "text-[#2a3d42]"}>
          <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21l1.6-7L2 9.3l7.1-.7z" />
        </svg>
      ))}
    </div>
  );
}

export default function HUD() {
  const st = useNova((s) => s);
  const speedRef = useRef<HTMLSpanElement>(null);
  const fpsRef = useRef<HTMLDivElement>(null);
  const [dmg, setDmg] = useState(0);
  const prevHp = useRef(st.health);

  useEffect(() => {
    bridge.speedEl = speedRef.current;
    bridge.fpsEl = fpsRef.current;
  }, [st.showDebug, st.inVehicle]);
  useEffect(() => {
    if (st.health < prevHp.current) setDmg((d) => d + 1);
    prevHp.current = st.health;
  }, [st.health]);

  const hpPct = (st.health / st.maxHealth) * 100;
  const hpColor = hpPct > 55 ? "var(--na-mint)" : hpPct > 25 ? "var(--na-amber)" : "var(--na-red)";

  return (
    <div className="pointer-events-none absolute inset-0 font-body">
      {/* flash de dano */}
      {dmg > 0 && <div key={dmg} className="dmg-flash absolute inset-0 z-30" />}
      {/* vinheta de procurado */}
      {st.wanted > 0 && (
        <div className="pulse-soft absolute inset-0 z-10" style={{ boxShadow: "inset 0 0 90px rgba(255,60,40,0.35)" }} />
      )}

      {/* minimapa (topo esquerdo) */}
      <div className="absolute left-4 top-4 z-20 flex flex-col gap-2">
        <div className="na-panel relative h-[168px] w-[168px] p-1.5">
          <Minimap />
          <div className="absolute right-2 top-1 font-disp text-[10px] tracking-widest text-[#8ba3a0]">N</div>
        </div>
        <div className="na-chip flex items-center gap-2 px-3 py-1.5 font-mono2 text-[11px] text-[#c7d6d2]">
          <span className="text-[#ffb454]">{st.clock}</span>
          <span className="opacity-50">·</span>
          <span>DIA {st.day}</span>
          <span className="opacity-50">·</span>
          <span className="text-[#3ddbb4]">{st.weather === "rain" ? "CHUVA" : st.weather === "clouds" ? "NUBLADO" : "LIMPO"}</span>
        </div>
        <div className="na-chip px-3 py-1 font-disp text-sm tracking-[0.18em] text-[#e9f2ef]">{st.district.toUpperCase()}</div>
        {st.showDebug && (
          <div ref={fpsRef} className="na-chip max-w-[240px] px-2 py-1 font-mono2 text-[10px] leading-4 text-[#3ddbb4]" />
        )}
      </div>

      {/* topo direito: dinheiro / reputação / procurado */}
      <div className="absolute right-4 top-4 z-20 flex flex-col items-end gap-2">
        <div className="na-panel-r flex items-baseline gap-2 px-4 py-2">
          <span className="font-disp text-sm tracking-widest text-[#8ba3a0]">R$</span>
          <span key={st.money} className="pop font-disp text-3xl leading-none text-[#ffb454]">
            {st.money.toLocaleString("pt-BR")}
          </span>
        </div>
        <div className="na-chip flex items-center gap-2 px-3 py-1.5">
          <WantedStars n={st.wanted} />
          <span className="font-mono2 text-[10px] text-[#8ba3a0]">{st.wanted > 0 ? "PROCURADO" : "LIMPO"}</span>
        </div>
        <div className="na-chip w-[176px] px-3 py-1.5">
          <div className="mb-1 flex justify-between font-mono2 text-[9px] tracking-wider text-[#8ba3a0]">
            <span>REPUTAÇÃO</span><span>{st.reputation}</span>
          </div>
          <div className="h-1 w-full bg-[#13262c]">
            <div className="h-full bg-[#3ddbb4] transition-all duration-500" style={{ width: `${Math.min(100, st.reputation)}%` }} />
          </div>
        </div>
      </div>

      {/* objetivo (topo centro) */}
      {st.objectiveText && (
        <div className="absolute left-1/2 top-4 z-20 -translate-x-1/2">
          <div key={st.objectiveText} className="na-panel fade-up px-5 py-2 text-center">
            <div className="font-disp text-xs tracking-[0.25em] text-[#ff5c3d]">
              {(st.missionActive ? st.objectiveTitle : st.jobActive ? "TRABALHO" : "VILA AURORA")?.toUpperCase()}
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[#e9f2ef]">{st.objectiveText}</div>
            {st.jobActive && st.jobText && <div className="mt-0.5 font-mono2 text-[10px] text-[#3ddbb4]">{st.jobText}</div>}
          </div>
        </div>
      )}

      {/* vida (base esquerda) */}
      <div className="absolute bottom-4 left-4 z-20">
        <div className="na-panel w-[210px] px-4 py-2.5">
          <div className="mb-1 flex items-center justify-between">
            <svg width="14" height="14" viewBox="0 0 24 24" fill={hpColor}><path d="M12 21s-7.5-4.7-10-9.3C.5 8 2.5 4.5 6 4.5c2 0 3.4 1.1 4 2.3.6-1.2 2-2.3 4-2.3 3.5 0 5.5 3.5 4 7.2C19.5 16.3 12 21 12 21z" /></svg>
            <span className="font-mono2 text-[10px] text-[#8ba3a0]">{Math.round(st.health)}/{st.maxHealth}</span>
          </div>
          <div className="flex gap-[3px]">
            {Array.from({ length: 20 }).map((_, i) => (
              <div key={i} className="h-2.5 flex-1" style={{ background: i < Math.ceil(hpPct / 5) ? hpColor : "#13262c", transition: "background 0.25s" }} />
            ))}
          </div>
        </div>
      </div>

      {/* arma / velocímetro (base direita) */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2">
        {st.inVehicle ? (
          <div className="na-panel-r flex items-end gap-3 px-5 py-2.5">
            <div className="text-right">
              <div className="font-disp text-xs tracking-[0.2em] text-[#8ba3a0]">{st.vehicleName.toUpperCase()}</div>
              <div className="font-mono2 text-[9px] text-[#5f7a76]">WASD dirigir · Espaço freio · E sair</div>
            </div>
            <div className="text-right">
              <span ref={speedRef} className="font-disp text-5xl leading-none text-[#e9f2ef]">0</span>
              <span className="ml-1 font-disp text-sm text-[#8ba3a0]">km/h</span>
            </div>
          </div>
        ) : (
          <div className="na-panel-r flex items-center gap-4 px-5 py-2.5">
            <div className="text-right">
              <div className="font-disp text-lg leading-tight tracking-wide text-[#e9f2ef]">{st.weaponName.toUpperCase()}</div>
              <div className="font-mono2 text-[9px] text-[#5f7a76]">{st.hasGun ? "Q alternar · R recarregar" : "clique p/ soco"}</div>
            </div>
            {st.hasGun && (
              <div className="flex items-baseline gap-1">
                <span key={st.ammoMag} className={`pop font-disp text-4xl leading-none ${st.ammoMag === 0 ? "text-[#ff4d4d]" : "text-[#ffb454]"}`}>{st.ammoMag}</span>
                <span className="font-disp text-lg text-[#8ba3a0]">/ {st.ammoReserve}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* mira */}
      {!st.inVehicle && st.screen === "playing" && !st.dialog && !st.shop && (
        <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div className={`h-1.5 w-1.5 rounded-full ${st.weaponOut && st.hasGun ? "bg-[#ffb454]" : "bg-[#e9f2ef]/60"}`} />
          {st.hasGun && st.weaponOut && <div className="absolute -inset-2 rounded-full border border-[#ffb454]/30" />}
        </div>
      )}

      {/* prompt de interação */}
      {st.prompt && (
        <div className="absolute bottom-[18%] left-1/2 z-20 -translate-x-1/2">
          <div key={st.prompt} className="na-panel fade-up flex items-center gap-3 px-5 py-2.5">
            <span className="kbd !text-[13px] text-[#ffb454]">E</span>
            <span className="text-sm font-semibold tracking-wide text-[#e9f2ef]">{st.prompt}</span>
          </div>
        </div>
      )}

      {/* toasts */}
      <div className="absolute right-4 top-[38%] z-30 flex w-[300px] flex-col gap-2">
        {st.toasts.map((t) => (
          <div
            key={t.id}
            className="toast-in na-chip px-4 py-2 text-[13px] font-semibold leading-snug"
            style={{
              color: t.kind === "money" ? "#ffb454" : t.kind === "warn" ? "#ff8a70" : t.kind === "mission" ? "#3ddbb4" : "#d7e4e0",
              borderLeft: `3px solid ${t.kind === "money" ? "#ffb454" : t.kind === "warn" ? "#ff5c3d" : t.kind === "mission" ? "#3ddbb4" : "#8ba3a0"}`,
            }}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
