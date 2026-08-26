import { useEffect, useRef, useState } from "react";
import { useNova } from "./game/core/store";
import { Game } from "./game/engine/engine";
import HUD from "./ui/HUD";
import TouchControls from "./ui/TouchControls";
import { TitleScreen, PauseScreen, DialogBox, ShopPanel, GameOverScreen, ChapterCard } from "./ui/Screens";

export default function App() {
  const holder = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [installEvt, setInstallEvt] = useState<any>(null);
  const screen = useNova((s) => s.screen);
  const dialog = useNova((s) => s.dialog);
  const shop = useNova((s) => s.shop);
  const saveExists = useNova((s) => s.saveExists);

  useEffect(() => {
    if (!holder.current) return;
    let game: Game | null = null;
    try {
      game = new Game(holder.current);
    } catch (err) {
      console.error(err);
      setFailed("Seu navegador não suportou WebGL/WebGPU — o jogo precisa de aceleração 3D para rodar. Tente um navegador atualizado.");
    }
    const onBip = (e: Event) => { e.preventDefault(); setInstallEvt(e); useNova.getState().patch({ installAvailable: true }); };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      game?.dispose();
    };
  }, []);

  const doInstall = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice;
    setInstallEvt(null);
    useNova.getState().patch({ installAvailable: false });
  };

  const coarse = typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#081014]">
      <div ref={holder} className="absolute inset-0" />

      {failed ? (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#081014] p-8">
          <div className="na-panel max-w-[460px] p-8 text-center">
            <div className="font-disp text-4xl text-[#ff5c3d]">SEM WebGL</div>
            <p className="mt-3 text-sm text-[#c7d6d2]">{failed}</p>
          </div>
        </div>
      ) : (
        <>
          {screen === "playing" && <HUD />}
          {screen === "playing" && coarse && !dialog && !shop && <TouchControls />}
          {screen === "playing" && <DialogBox />}
          {screen === "playing" && <ShopPanel />}
          {screen === "playing" && <ChapterCard />}
          {screen === "title" && <TitleScreen onInstall={doInstall} installAvailable={!!installEvt} />}
          {screen === "paused" && <PauseScreen />}
          {screen === "gameover" && <GameOverScreen />}
        </>
      )}
    </div>
  );
}
