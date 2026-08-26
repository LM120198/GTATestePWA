/* Controles mobile: joystick virtual (esquerda), câmera por arrasto (direita) e botões de ação. */
import { useRef } from "react";
import { bridge } from "../game/core/store";

const game = () => bridge.game as any;

export default function TouchControls() {
  const joyRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const joyId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const onJoyStart = (e: React.PointerEvent) => {
    joyId.current = e.pointerId;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    onJoyMove(e);
  };
  const onJoyMove = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current || !joyRef.current) return;
    const r = joyRef.current.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    game()?.setTouchMove(dx, -dy);
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
  };
  const onJoyEnd = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current) return;
    joyId.current = null;
    game()?.setTouchMove(0, 0);
    if (knobRef.current) knobRef.current.style.transform = "translate(0,0)";
  };

  const onLookStart = (e: React.PointerEvent) => {
    if (lookId.current !== null) return;
    lookId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };
  const onLookMove = (e: React.PointerEvent) => {
    if (e.pointerId !== lookId.current) return;
    game()?.addLook(e.clientX - lookLast.current.x, e.clientY - lookLast.current.y);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };
  const onLookEnd = (e: React.PointerEvent) => { if (e.pointerId === lookId.current) lookId.current = null; };

  return (
    <div className="absolute inset-0 z-30">
      {/* zona de câmera (metade direita) */}
      <div
        className="absolute right-0 top-0 h-full w-1/2 touch-none"
        onPointerDown={onLookStart} onPointerMove={onLookMove} onPointerUp={onLookEnd} onPointerCancel={onLookEnd}
      />
      {/* joystick */}
      <div
        ref={joyRef}
        className="absolute bottom-8 left-7 h-[132px] w-[132px] touch-none rounded-full border-2 border-[#ffb454]/30 bg-[#0a181d]/50"
        onPointerDown={onJoyStart} onPointerMove={onJoyMove} onPointerUp={onJoyEnd} onPointerCancel={onJoyEnd}
      >
        <div ref={knobRef} className="absolute left-1/2 top-1/2 -ml-7 -mt-7 h-14 w-14 rounded-full border border-[#ffb454]/60 bg-[#ffb454]/25 transition-transform duration-75" />
      </div>
      {/* botões */}
      <div className="absolute bottom-9 right-7 flex flex-col items-end gap-3">
        <div className="flex gap-3">
          <button className="touch-btn h-14 w-14 text-xl" onPointerDown={() => game()?.setTouchFire(true)} onPointerUp={() => game()?.setTouchFire(false)} onPointerCancel={() => game()?.setTouchFire(false)}>
            ✶
          </button>
          <button className="touch-btn h-16 w-16 text-2xl" onPointerDown={() => game()?.touchInteract()}>E</button>
        </div>
        <div className="flex gap-3">
          <button className="touch-btn h-11 w-11 text-base" onPointerDown={() => game()?.touchReload()}>R</button>
          <button className="touch-btn h-12 w-14 text-base" onPointerDown={() => game()?.touchJump()}>PULO</button>
        </div>
      </div>
    </div>
  );
}
