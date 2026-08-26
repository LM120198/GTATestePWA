/* Telas: título (sobre a cidade viva), pausa/config, diálogo, loja, game over e cartão de capítulo. */
import { useState } from "react";
import { useNova, bridge } from "../game/core/store";
import { DISTRICTS, GAME_META, JOB, MISSIONS } from "../game/content/bible";
import type { Quality, Weather } from "../game/content/bible";

const KEY_ART = "https://image.qwenlm.ai/generated-images/193dc544-079b-4bfe-97bf-f136430e0a83/_result.png";
const game = () => bridge.game as any;

/* ---------------- TÍTULO ---------------- */
export function TitleScreen({ onInstall, installAvailable }: { onInstall: () => void; installAvailable: boolean }) {
  const st = useNova((s) => s);
  return (
    <div className="absolute inset-0 z-40 overflow-hidden">
      <img src={KEY_ART} alt="" className="kenburns absolute inset-0 h-full w-full object-cover opacity-35" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
      <div className="absolute inset-0 bg-gradient-to-t from-[#081014] via-[#081014]/72 to-[#081014]/30" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#081014]/90 via-transparent to-[#081014]/40" />
      <div className="scanlines absolute inset-0 opacity-40" />

      {/* distritos no topo */}
      <div className="absolute left-5 top-5 flex max-w-[70%] flex-wrap gap-1.5">
        {DISTRICTS.slice(0, 8).map((d) => (
          <span key={d.id} className={`na-chip px-2.5 py-1 font-mono2 text-[9px] tracking-wider ${d.status === "live" ? "text-[#3ddbb4]" : "text-[#5f7a76]"}`}>
            {d.name.toUpperCase()}{d.status === "planned" ? " ·EM BREVE" : ""}
          </span>
        ))}
      </div>
      <div className="absolute right-5 top-5 na-chip px-3 py-1 font-mono2 text-[10px] text-[#8ba3a0]">{GAME_META.version}</div>

      {/* logo + menu (bloco esquerdo) */}
      <div className="absolute bottom-[8%] left-[5%] max-w-[560px]">
        <div className="fade-up">
          <div className="mb-1 font-mono2 text-[11px] tracking-[0.5em] text-[#3ddbb4]">CIDADE DE NOVA AURORA · CAP. 1</div>
          <h1 className="title-glow font-disp leading-[0.86] text-[#f2ede4]" style={{ fontSize: "clamp(64px, 11vw, 148px)" }}>
            NOVA<br />
            <span className="text-[#ffb454]">AURORA</span>
          </h1>
          <div className="mt-2 h-[3px] w-40 bg-[#ff5c3d]" />
          <p className="mt-3 max-w-[420px] text-sm leading-relaxed text-[#c7d6d2]">
            {GAME_META.tagline} Explore a Vila Aurora a pé ou de carro, faça entregas, recupere a Kombi do Seu Osvaldo
            e descubra o que o Gordo esconde no porto — sem virar estatística da Cabo Ferreira.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button className="na-btn px-9 py-3 text-2xl" onClick={() => game()?.newGame()}>NOVO JOGO</button>
          <button className="na-btn na-btn-ghost px-7 py-3 text-2xl" disabled={!st.saveExists} onClick={() => game()?.continueGame()}>
            CONTINUAR
          </button>
          {installAvailable && (
            <button className="na-btn na-btn-ghost px-5 py-3 text-lg" onClick={onInstall}>INSTALAR APP</button>
          )}
        </div>
        <div className="mt-4 font-mono2 text-[10px] text-[#5f7a76]">
          {st.saveExists ? "Save local detectado — seu progresso fica no navegador." : "Mundo aberto 3D · roda no navegador · instalável (PWA)"}
        </div>
      </div>

      {/* guia de controles (direita) */}
      <div className="absolute bottom-[8%] right-[4%] hidden w-[300px] md:block">
        <div className="na-panel-r fade-up p-5" style={{ animationDelay: "0.15s" }}>
          <div className="mb-3 font-disp text-lg tracking-[0.2em] text-[#ffb454]">CONTROLES</div>
          {[
            ["W A S D", "mover"], ["SHIFT", "correr"], ["ESPAÇO", "pular / freio"],
            ["MOUSE", "câmera (clique p/ travar)"], ["E", "interagir / entrar no carro"],
            ["CLIQUE", "atirar / soco"], ["R", "recarregar"], ["Q", "alternar arma"],
            ["F", "buzina"], ["F3", "debug"], ["ESC", "pausa"],
          ].map(([k2, v]) => (
            <div key={k2} className="mb-1.5 flex items-center justify-between gap-3 text-[12px] text-[#c7d6d2]">
              <span className="kbd">{k2}</span><span className="text-right text-[#8ba3a0]">{v}</span>
            </div>
          ))}
          <div className="mt-3 border-t border-[#1e3a42] pt-2 font-mono2 text-[9px] text-[#5f7a76]">
            NO CELULAR: joystick virtual + botões de ação
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- PAUSA ---------------- */
export function PauseScreen() {
  const st = useNova((s) => s);
  const s = st.settings;
  const set = (p: Partial<typeof s>) => game()?.setSettings({ ...s, ...p });
  const [saved, setSaved] = useState(false);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-end bg-[#081014]/70 backdrop-blur-[3px]">
      <div className="na-panel-r fade-up mr-[4%] w-[380px] max-w-[92vw] p-7">
        <div className="font-mono2 text-[10px] tracking-[0.4em] text-[#3ddbb4]">JOGO PAUSADO</div>
        <div className="mt-1 font-disp text-5xl text-[#f2ede4]">NOVA AURORA</div>
        <div className="mt-1 font-mono2 text-[10px] text-[#8ba3a0]">Dia {st.day} · {st.clock} · {st.district}</div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button className="na-btn px-6 py-2.5 text-xl" onClick={() => { useNova.getState().setScreen("playing"); if (!matchMedia("(pointer: coarse)").matches) setTimeout(() => game()?.lockPointer?.(), 60); }}>
            CONTINUAR
          </button>
          <button className="na-btn na-btn-ghost px-6 py-2 text-lg" onClick={() => { game()?.save(); setSaved(true); setTimeout(() => setSaved(false), 1600); }}>
            {saved ? "SALVO ✓" : "SALVAR JOGO"}
          </button>
          <button className="na-btn na-btn-ghost px-6 py-2 text-lg" onClick={() => game()?.quitToTitle()}>VOLTAR AO TÍTULO</button>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <div className="mb-1.5 font-mono2 text-[10px] tracking-widest text-[#8ba3a0]">QUALIDADE GRÁFICA</div>
            <div className="flex gap-1.5">
              {(["low", "med", "high"] as Quality[]).map((q) => (
                <button key={q} onClick={() => set({ quality: q })}
                  className={`na-chip flex-1 px-2 py-1.5 font-disp text-sm tracking-widest ${s.quality === q ? "text-[#ffb454] !shadow-[inset_0_0_0_1px_#ffb454]" : "text-[#8ba3a0]"}`}>
                  {q === "low" ? "BAIXA" : q === "med" ? "MÉDIA" : "ALTA"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex justify-between font-mono2 text-[10px] tracking-widest text-[#8ba3a0]">
              <span>SENSIBILIDADE</span><span className="text-[#ffb454]">{s.sensitivity.toFixed(1)}</span>
            </div>
            <input type="range" min={0.3} max={2.5} step={0.1} value={s.sensitivity} onChange={(e) => set({ sensitivity: +e.target.value })} className="w-full" />
          </div>
          <div>
            <div className="mb-1.5 flex justify-between font-mono2 text-[10px] tracking-widest text-[#8ba3a0]">
              <span>VOLUME</span><span className="text-[#ffb454]">{Math.round(s.volume * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => set({ volume: +e.target.value })} className="w-full" />
          </div>
          <div>
            <div className="mb-1.5 font-mono2 text-[10px] tracking-widest text-[#8ba3a0]">CLIMA</div>
            <select className="na-select w-full" value={s.weather} onChange={(e) => set({ weather: e.target.value as "auto" | Weather })}>
              <option value="auto">Automático (ciclo da cidade)</option>
              <option value="clear">Limpo</option>
              <option value="clouds">Nublado</option>
              <option value="rain">Chuva</option>
            </select>
          </div>
        </div>

        <div className="mt-5 border-t border-[#1e3a42] pt-3 font-mono2 text-[9px] leading-4 text-[#5f7a76]">
          F3 alterna o painel de debug · progresso salvo em IndexedDB/localStorage · PWA instalável
        </div>
      </div>
    </div>
  );
}

/* ---------------- DIÁLOGO ---------------- */
export function DialogBox() {
  const st = useNova((s) => s);
  const d = st.dialog;
  if (!d) return null;
  return (
    <div className="absolute bottom-[6%] left-1/2 z-40 w-[640px] max-w-[94vw] -translate-x-1/2">
      <div className="na-panel fade-up p-5">
        <div className="mb-2 flex items-center gap-3">
          <div className="h-2.5 w-2.5 rotate-45 bg-[#ffb454]" />
          <span className="font-disp text-lg tracking-[0.2em] text-[#ffb454]">{d.title.toUpperCase()}</span>
        </div>
        <div className="space-y-2">
          {d.lines.map((l, i) => (
            <p key={i} className="text-[14px] leading-relaxed text-[#dce9e5]">
              <span className={`font-disp text-[15px] tracking-wider ${l.speaker === "Cauã" ? "text-[#3ddbb4]" : "text-[#ff8a5c]"}`}>{l.speaker}: </span>
              {l.text}
            </p>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {d.choices.map((c, i) => (
            <button key={i} className={`na-btn px-5 py-2 text-lg ${i === 0 ? "" : "na-btn-ghost"}`} onClick={() => game()?.dialogChoice(c.action)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- LOJA ---------------- */
export function ShopPanel() {
  const st = useNova((s) => s);
  const sh = st.shop;
  if (!sh) return null;
  return (
    <div className="absolute bottom-[6%] left-1/2 z-40 w-[560px] max-w-[94vw] -translate-x-1/2">
      <div className="na-panel fade-up p-5">
        <div className="mb-1 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#ffb454"><path d="M4 7h16l-1.5 13h-13L4 7zm4 0V5a4 4 0 0 1 8 0v2" stroke="#ffb454" strokeWidth="1.6" fill="none" /></svg>
            <span className="font-disp text-lg tracking-[0.2em] text-[#ffb454]">{sh.title.toUpperCase()}</span>
          </div>
          <span className="font-disp text-2xl text-[#e9f2ef]">R$ {st.money.toLocaleString("pt-BR")}</span>
        </div>
        <div className="mb-3 font-mono2 text-[10px] text-[#5f7a76]">Economia local — os preços valem em toda Nova Aurora.</div>
        <div className="space-y-2">
          {sh.items.map((it) => (
            <div key={it.id} className="na-chip flex items-center justify-between gap-4 px-4 py-2.5">
              <div>
                <div className="text-[14px] font-bold text-[#e9f2ef]">{it.name}</div>
                <div className="text-[11px] text-[#8ba3a0]">{it.desc}</div>
              </div>
              <button className="na-btn shrink-0 px-4 py-1.5 text-lg" disabled={st.money < it.price} onClick={() => game()?.buy(it.id)}>
                R$ {it.price}
              </button>
            </div>
          ))}
        </div>
        <button className="na-btn na-btn-ghost mt-4 px-5 py-1.5 text-lg" onClick={() => useNova.getState().patch({ shop: null })}>FECHAR</button>
      </div>
    </div>
  );
}

/* ---------------- GAME OVER ---------------- */
export function GameOverScreen() {
  const st = useNova((s) => s);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#1a0806]/78">
      <div className="na-panel fade-up w-[440px] max-w-[92vw] p-7 text-center">
        <div className="font-disp text-6xl tracking-wide text-[#ff5c3d]">VOCÊ APAGOU</div>
        <p className="mt-3 text-sm text-[#d7c4bd]">{st.gameOverInfo}</p>
        <button className="na-btn na-btn-coral mx-auto mt-5 px-8 py-2.5 text-xl" onClick={() => game()?.respawn()}>
          ACORDAR NO HOSPITAL
        </button>
      </div>
    </div>
  );
}

/* ---------------- CARTÃO DE CAPÍTULO ---------------- */
export function ChapterCard() {
  const st = useNova((s) => s);
  if (!st.chapterDone || st.chapter1DoneSeen || st.dialog) return null;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#081014]/80">
      <div className="na-panel fade-up w-[520px] max-w-[92vw] p-8 text-center">
        <div className="font-mono2 text-[10px] tracking-[0.5em] text-[#3ddbb4]">FIM DO</div>
        <div className="font-disp text-6xl leading-none text-[#ffb454]">CAPÍTULO 1</div>
        <div className="mx-auto mt-2 h-[3px] w-24 bg-[#ff5c3d]" />
        <p className="mt-4 text-sm leading-relaxed text-[#c7d6d2]">
          O Gordo caiu, a Kombi voltou, e a Vila Aurora dorme em paz — pelo menos até a próxima maré.
          A cidade de Nova Aurora é enorme: 13 distritos esperam além da serra e do mar.
        </p>
        <div className="mt-4 flex justify-center gap-5 font-mono2 text-[11px] text-[#8ba3a0]">
          <span>{MISSIONS.length} missões</span><span>{JOB.name}</span><span>R$ {st.money.toLocaleString("pt-BR")}</span><span>rep. {st.reputation}</span>
        </div>
        <button className="na-btn mx-auto mt-6 px-8 py-2.5 text-xl" onClick={() => useNova.getState().patch({ chapter1DoneSeen: true })}>
          CONTINUAR EXPLORANDO
        </button>
      </div>
    </div>
  );
}
