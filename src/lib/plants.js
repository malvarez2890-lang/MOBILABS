import { PartList } from './parts.js';
import { cm } from './util.js';

/**
 * Estantes para plantas, todo en pino cepillado: escalera con bandejas, repisero clásico de listones y
 * divisor de ambientes con jardineras a distintas alturas.
 * Medidas en mm: x = ancho, y = alto, z = fondo (z = 0 atrás).
 */
const P = 41; // pilar de pino 2×2"
const RAIL = 65; // travesaño de bandeja 1×3"
const SLAT = 90; // tabla 1×4"
const T = 19; // espesor de tablas 1×

/**
 * Bandeja entre dos pilares: dos travesaños laterales (por dentro de los pilares), tablillas encima con 8 mm entre sí
 * para que escurra el agua, y un borde adelante y atrás para que no se caigan los maceteros.
 * x0/x1: caras interiores de los pilares; ys: cara de abajo de las tablillas; z0/z1: fondo útil.
 */
function tray(p, { x0, x1, ys, z0, z1, rim = 'pino19x42', railZ0 = z0, railZ1 = z1, name = 'Bandeja', inset = 0 }) {
  const rimW = rim === 'pino19x90' ? 90 : 42;
  // travesaños de 1×3": van por dentro de los pilares y llegan hasta el canto (cara exterior) de los de adelante y atrás
  p.L('Travesaño de bandeja', 'pino19x65', 'z', railZ1 - railZ0, x0, ys - RAIL, railZ0, 'x');
  p.L('Travesaño de bandeja', 'pino19x65', 'z', railZ1 - railZ0, x1 - T, ys - RAIL, railZ0, 'x');
  // inset: los bordes quedan por DENTRO de la línea de pilares (no a tope entre ellos); los travesaños sí llegan hasta los pilares
  const sz0 = z0 + inset + T + 2;
  const sz1 = z1 - inset - T - 2;
  // tablillas: se busca la combinación de 1×4" (90), 1×3" (65) y 1×2" (42) que cubra TODO el fondo con la separación
  // más cercana a 8 mm (entre 5 y 14), para que queden parejas y nunca sobre un hueco grande hasta los bordes
  const span = sz1 - sz0;
  const WID = [90, 65, 42];
  let best = null;
  const search = (gmin, gmax) => {
    for (let a = 0; a <= 14; a++) for (let b = 0; b <= 3; b++) for (let c = 0; c <= 3; c++) {
      const n = a + b + c;
      if (n < 1) continue;
      const used = a * 90 + b * 65 + c * 42;
      const gap = n > 1 ? (span - used) / (n - 1) : 0;
      if (n > 1 && (gap < gmin || gap > gmax)) continue;
      if (n === 1 && (span - used < -0.5 || span - used > gmax)) continue; // una sola tablilla: que cubra el fondo
      const score = Math.abs(gap - 8) + n * 0.01 + (b + c) * 0.4;
      if (!best || score < best.score) best = { n: [a, b, c], gap: n > 1 ? gap : 0, lead: n === 1 ? (span - used) / 2 : 0, score };
    }
  };
  search(5, 14);
  if (!best) search(3, 22);
  if (!best) { const a = Math.max(1, Math.floor((span + 8) / 98)); best = { n: [a, 0, 0], gap: a > 1 ? (span - a * 90) / (a - 1) : 0, lead: 0 }; }
  const widths = [42, 65, 90].flatMap((w) => Array(best.n[WID.indexOf(w)]).fill(w));
  let zc = sz0 + best.lead;
  const k = widths.length;
  widths.forEach((w) => {
    p.L(`Tablilla de ${name.toLowerCase()}`, w === 42 ? 'pino19x42' : w === 65 ? 'pino19x65' : 'pino19x90', 'x', x1 - x0, x0, ys, zc, 'y');
    zc += w + best.gap;
  });
  p.L(`Borde de ${name.toLowerCase()}`, rim, 'x', x1 - x0, x0, ys, z0 + inset);
  p.L(`Borde de ${name.toLowerCase()}`, rim, 'x', x1 - x0, x0, ys, z1 - inset - T);
  return { slats: k, rimW };
}

/** Cuántos niveles caben en `range` con al menos 14 cm entre uno y otro (si se pidieron más, se ajusta solo y se avisa). */
function fitLevels(p, want, range, H, what, pitch = 300) {
  // pitch: separación mínima entre un nivel y el siguiente; deja unos 20 cm libres para el macetero y la planta
  const n = Math.max(2, Math.min(want, Math.floor(range / pitch) + 1));
  if (n < want) p.tip(`Con ${cm(H)} cm de alto caben ${n} ${what} con espacio para los maceteros: se ajustó solo.`);
  return n;
}

const finish = (p, v, screws) => {
  p.hardware('Tornillo para madera 4×40 mm', screws, 'Tablillas, bordes y travesaños (con cola)');
  if (v.exterior) p.tip('Para terraza: dale protector con filtro UV antes de armar (también por las caras que no se ven) y repásalo cada temporada.');
  else p.tip('Para interior: un barniz al agua o aceite protege la madera del agua de riego. Pon platos bajo los maceteros.');
  const r = p.result();
  r.outdoor = !!v.exterior;
  return r;
};

// ---------------------------------------------------------------- ESCALERA (bandejas que se van angostando hacia arriba)
function escalera(p, v) {
  const W = v.ancho * 10;
  const H = v.alto * 10;
  const D = v.fondo * 10; // fondo abajo
  const Dt = Math.max(220, Math.min(D - 60, (v.fondoArriba || 22) * 10)); // fondo arriba (mínimo para una tablilla y sus bordes)
  const dz = D - Dt;
  const a = Math.atan(dz / H);
  const wz = P / Math.cos(a);
  const span = dz + wz;
  const L = H / Math.cos(a) + P * Math.tan(a);
  const front = (y) => D - dz * (y / H); // cara delantera del pilar inclinado a la altura y
  for (const x of [0, W - P]) {
    p.L('Pilar trasero', 'pino41', 'y', H, x, 0, 0);
    p._push({ name: 'Pilar delantero inclinado', mat: 'pino41', kind: 'linear', min: [x, 0, Dt - wz], size: [P, H, span], cut: { l: Math.round(L * 10) / 10 }, edges: [], skew: { wz, dir: -1 } });
  }
  // amarras traseras de lado a lado, por detrás de los pilares (atornilladas a los dos: no a tope)
  p.L('Amarra trasera', 'pino19x90', 'x', W, 0, H - 90, -T);
  p.L('Amarra trasera', 'pino19x90', 'x', W, 0, 40, -T);
  const yLo = 40 + 90 + RAIL + 40; // sobre la amarra de abajo
  const yHi = H - 90 - 42 - 60; // bajo la amarra de arriba (con el borde)
  const n = fitLevels(p, v.niveles || 4, yHi - yLo, H, 'bandejas', 260);
  let screws = 0;
  for (let i = 0; i < n; i++) {
    const ys = yLo + ((yHi - yLo) * i) / (n - 1);
    // el travesaño va por dentro de los dos pilares, del de atrás hasta la cara delantera del inclinado (se atornilla a ambos)
    const railEnd = front(ys - RAIL / 2); // hasta el canto del pilar inclinado (a media altura del travesaño)
    const zf = front(ys + 42) - 2; // el borde delantero no sobresale del pilar
    const r = tray(p, { x0: P, x1: W - P, ys, z0: 0, z1: zf, railZ0: 0, railZ1: railEnd });
    screws += r.slats * 4 + 8;
  }
  p.tip(`Pilares delanteros inclinados ${Math.round((a * 180) / Math.PI)}°: córtalos en ángulo arriba y abajo para que apoyen planos. Cada bandeja es más angosta que la de abajo (de ${cm(D)} a ${cm(Dt)} cm de fondo), así la luz llega a todas las plantas.`);
  p.tip('Los travesaños de cada bandeja van por dentro de los pilares, desde el de atrás hasta la cara delantera del inclinado: córtales la punta en el mismo ángulo y atorníllalos a los dos pilares (2 tornillos por lado). Así cada bandeja amarra el costado y el mueble queda rígido.');
  p.tip('Las tablillas van con unas 8 mm de separación (parejas entre 5 y 14 mm): el agua escurre y no se pudre la madera. Si el fondo no calza justo, se combinan tablillas de 1×4", 1×3" y 1×2" para que cubran todo el fondo y no queden huecos grandes.');
  return screws;
}

// ---------------------------------------------------------------- REPISERO CLÁSICO (4 pilares, repisas de tablillas)
function clasico(p, v) {
  const W = v.ancho * 10;
  const H = v.alto * 10;
  const D = v.fondo * 10;
  for (const x of [0, W - P]) for (const z of [0, D - P]) p.L('Pilar', 'pino41', 'y', H, x, 0, z);
  const yLo = 80 + RAIL;
  const yHi = H - 42; // el borde de la repisa de arriba queda a ras de los pilares
  const n = fitLevels(p, v.niveles || 5, yHi - yLo, H, 'repisas');
  let screws = 0;
  for (let i = 0; i < n; i++) {
    const ys = yLo + ((yHi - yLo) * i) / (n - 1);
    const r = tray(p, { x0: P, x1: W - P, ys, z0: 0, z1: D, rim: 'pino19x42', inset: P });
    screws += r.slats * 4 + 8;
  }
  if (W > 1000) p.tip('Repisas de más de 1 m: si van a llevar maceteros grandes, agrega un travesaño al centro bajo las tablillas.');
  p.tip('Fíjalo a la muralla con una escuadra arriba: con maceteros mojados pesa más de lo que parece.');
  p.hardware('Escuadra metálica 40 mm', 2, 'Arriba, a la muralla (anti-vuelco)');
  return screws;
}

// ---------------------------------------------------------------- DIVISOR CON JARDINERAS (columnas y cajones a distintas alturas)
function divisor(p, v) {
  const cols = Math.max(2, v.columnas || 3);
  const bay = v.anchoColumna * 10;
  const D = v.fondo * 10;
  const H = v.alto * 10;
  const W = cols * bay + (cols + 1) * P;
  const xs = Array.from({ length: cols + 1 }, (_, k) => k * (bay + P));
  for (const x of xs) {
    p.L('Pilar', 'pino41', 'y', H, x, 0, 0);
    p.L('Pilar', 'pino41', 'y', H, x, 0, D - P);
  }
  // amarras largas, por dentro de las dos filas de pilares, atornilladas a cada pilar (arriba y abajo).
  // Si el divisor es más largo que un listón (3,2 m), la amarra se empalma sobre un pilar del medio.
  const cuts = W <= 3150 ? [0, W] : [0, xs[Math.round(cols / 2)] + P / 2, W];
  for (let k = 0; k < cuts.length - 1; k++) {
    for (const z of [P, D - P - T]) {
      p.L('Amarra', 'pino19x90', 'x', cuts[k + 1] - cuts[k], cuts[k], H - 90, z);
      p.L('Amarra', 'pino19x90', 'x', cuts[k + 1] - cuts[k], cuts[k], 60, z);
    }
  }
  if (cuts.length > 2) p.tip(`Mide ${cm(W)} cm: las amarras se hacen de dos tramos que se empalman justo sobre un pilar del medio.`);
  const boxH = 42; // borde de la jardinera (1×2")
  const CLEAR = 200; // espacio libre mínimo sobre cada jardinera para el macetero y la planta
  const yLo = 60 + 90 + RAIL + 30;
  const yHi = H - 90 - boxH - CLEAR; // la última jardinera deja CLEAR libre bajo la amarra de arriba
  const want = Math.max(1, v.jardineras || 4);
  const fit = Math.max(1, Math.floor((yHi - yLo) / (boxH + RAIL + CLEAR) + 0.5)); // cuántas caben dejando CLEAR libre sobre cada una (con el desfase entre columnas)
  const per = Math.min(want, fit);
  if (per < want) p.tip(`Con ${cm(H)} cm de alto caben ${per} jardinera${per > 1 ? 's' : ''} por columna con espacio para las plantas (20 cm libres sobre cada una): se ajustó sola.`);
  const step = per > 1 ? (yHi - yLo) / (per - 0.5) : 0;
  let screws = 0;
  let boxes = 0;
  for (let c = 0; c < cols; c++) {
    const off = c % 2 ? step / 2 : 0; // a distintas alturas en columnas vecinas
    for (let k = 0; k < per; k++) {
      const ys = per > 1 ? yLo + off + k * step : (yLo + yHi) / 2;
      if (ys > yHi + 0.5) continue;
      const r = tray(p, { x0: xs[c] + P, x1: xs[c + 1], ys, z0: 0, z1: D, rim: 'pino19x42', name: 'Jardinera', inset: P });
      screws += r.slats * 4 + 8;
      boxes++;
    }
  }
  p.tip('Las amarras de arriba y abajo van de punta a punta por dentro de los pilares, atornilladas a cada uno: eso es lo que le da rigidez al divisor. Las jardineras también se atornillan a los pilares por sus travesaños.');
  p.tip(`${boxes} jardineras de ${cm(bay)} × ${cm(D)} cm, a distintas alturas: así las plantas colgantes no tapan a las de abajo.`);
  p.tip(`Divisor de ${cm(W)} × ${cm(H)} cm: fíjalo arriba al cielo o a una muralla, o atornilla una base ancha. Alto y angosto, con tierra mojada, no se sostiene solo.`);
  p.hardware('Escuadra metálica 40 mm', (cols + 1) * 2, 'Pilares al cielo o a la muralla');
  return screws;
}

export function buildPlantas(v) {
  const p = new PartList();
  const modelo = v.modelo || 'escalera';
  const screws = modelo === 'divisor' ? divisor(p, v) : modelo === 'clasico' ? clasico(p, v) : escalera(p, v);
  return finish(p, v, screws);
}
