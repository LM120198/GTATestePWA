/* Texturas procedurais (canvas) — estágio PLACEHOLDER→PROTÓTIPO do pipeline.
   Nenhum arquivo binário externo: tudo gerado em runtime. */
import * as THREE from "three";

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!];
}

/** Fachada de prédio: parede clara + grade de janelas. */
export function facadeMapTexture(): THREE.Texture {
  const [c, g] = canvas(256);
  g.fillStyle = "#b7b1a2";
  g.fillRect(0, 0, 256, 256);
  // ruído sutil
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 6, 2 + Math.random() * 4);
  }
  const cols = 4, rows = 5, mw = 256 / cols, mh = 256 / rows;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      g.fillStyle = "#31404a";
      g.fillRect(i * mw + 14, j * mh + 12, mw - 28, mh - 26);
      g.fillStyle = "rgba(255,255,255,0.16)";
      g.fillRect(i * mw + 14, j * mh + 12, mw - 28, 5);
    }
  g.fillStyle = "#6d675c";
  g.fillRect(0, 246, 256, 10); // faixa térrea
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Máscara emissiva: só algumas janelas acesas (uso noturno). */
export function facadeEmissiveTexture(): THREE.Texture {
  const [c, g] = canvas(256);
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 256);
  const cols = 4, rows = 5, mw = 256 / cols, mh = 256 / rows;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      if (Math.random() < 0.42) {
        g.fillStyle = Math.random() < 0.75 ? "#ffd9a0" : "#cfe8ff";
        g.globalAlpha = 0.65 + Math.random() * 0.35;
        g.fillRect(i * mw + 16, j * mh + 14, mw - 32, mh - 30);
        g.globalAlpha = 1;
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Água: estrias horizontais claras. */
export function waterTexture(): THREE.Texture {
  const [c, g] = canvas(256);
  g.fillStyle = "#0e3a46";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(190,235,235,${0.04 + Math.random() * 0.08})`;
    const y = Math.random() * 256;
    g.fillRect(0, y, 256, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

/** Areia com ruído. */
export function sandTexture(): THREE.Texture {
  const [c, g] = canvas(256);
  g.fillStyle = "#d9c493";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(140,110,60,${Math.random() * 0.14})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 24);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sprite radial (glow de poste / clarão de disparo). */
export function glowTexture(inner = "#fff3d0", outer = "rgba(255,180,84,0)"): THREE.Texture {
  const [c, g] = canvas(128);
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Marcador "!" flutuante de NPC. */
export function bangTexture(color: string): THREE.Texture {
  const [c, g] = canvas(128);
  g.font = "900 96px 'Archivo', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "rgba(0,0,0,0.55)";
  g.beginPath();
  g.roundRect(24, 8, 80, 112, 14);
  g.fill();
  g.fillStyle = color;
  g.fillText("!", 64, 70);
  return new THREE.CanvasTexture(c);
}

/** Relógio da torre. */
export function clockFaceTexture(): THREE.Texture {
  const [c, g] = canvas(128);
  g.fillStyle = "#f2e9d8";
  g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#3a2f24"; g.lineWidth = 5;
  g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#3a2f24";
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    g.beginPath();
    g.arc(64 + Math.sin(a) * 48, 64 - Math.cos(a) * 48, 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Lousa de cardápio (interior do Pastel). */
export function menuBoardTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1d2b26";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#8a5a2e"; g.lineWidth = 10; g.strokeRect(5, 5, 502, 246);
  g.fillStyle = "#ffd9a0";
  g.font = "700 40px 'Bebas Neue', 'Archivo', sans-serif";
  g.textAlign = "center";
  g.fillText("PASTEL DA MARLENE", 256, 52);
  g.font = "600 26px 'Archivo', sans-serif";
  g.fillStyle = "#f2e9d8";
  const items = [["Pastel de feira", "R$ 8"], ["Café coado", "R$ 5"], ["Refri gelado", "R$ 6"], ["Lanche da Bia", "R$ 10"]];
  items.forEach(([n, p], i) => {
    g.textAlign = "left"; g.fillText(n, 40, 100 + i * 36);
    g.textAlign = "right"; g.fillText(p, 472, 100 + i * 36);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Listras de toldo (loja). */
export function awningTexture(a: string, b: string): THREE.Texture {
  const [c, g] = canvas(128);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? a : b;
    g.fillRect(i * 16, 0, 16, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Placa simples com texto. */
export function signTexture(text: string, bg: string, fg: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fg;
  g.font = "700 58px 'Bebas Neue', 'Archivo', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
