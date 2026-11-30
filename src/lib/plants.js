import { PartList } from './parts.js';
import { cm } from './util.js';

/**
 * Estantes para plantas, todo en pino cepillado: escalera con bandejas, repisero clásico de listones y
 * divisor de ambientes con jardineras a distintas alturas.
 * Medidas en mm: x = ancho, y = alto, z = fondo (z = 0 atrás).
 */
const P = 41; // pilar de pino 2×2"
const SLAT = 90; // tabla 1×4"
const T = 19; // espesor de tablas 1×

/**
 * Bandeja entre dos pilares: dos travesaños laterales (por dentro de los pilares), tablillas encima con 8 mm entre sí
 * para que escurra el agua, y un borde adelante y atrás para que no se caigan los maceteros.
 * x0/x1: caras interiores de los pilares; ys: cara de abajo de las tablillas; z0/z1: fondo útil.
 */
function tray(p, { x0, x1, ys, z0, z1, rim = 'pino19x42', railZ0 = z0, railZ1 = z1, name = 'Bandeja' }) {
  const rimW = rim === 'pino19x90' ? 90 : 42;
  p.L('Travesaño de bandeja', 'pino19x42', 'z', railZ1 - railZ0, x0, ys - 42, railZ0, 'x');
  p.L('Travesaño de bandeja', 'pino19x42', 'z', railZ1 - railZ0, x1 - T, ys - 42, railZ0, 'x');
  const sz0 = z0 + T + 2;
  const sz1 = z1 - T - 2;
  const k = Math.max(1, Math.floor((sz1 - sz0 + 8) / (SLAT + 8)));
  const gap = k > 1 ? (sz1 - sz0 - k * SLAT) / (k - 1) : 0;
  for (let i = 0; i < k; i++) p.L(`Tablilla de ${name.toLowerCase()}`, 'pino19x90', 'x', x1 - x0, x0, ys, sz0 + i * (SLAT + gap), 'y');
  p.L(`Borde de ${name.toLowerCase()}`, rim, 'x', x1 - x0, x0, ys, z0);
  p.L(`Borde de ${name.toLowerCase()}`, rim, 'x', x1 - x0, x0, ys, z1 - T);
  return { slats: k, rimW };
}

/** Cuántos niveles caben en `range` con al menos 14 cm entre uno y otro (si se pidieron más, se ajusta solo y se avisa). */
function fitLevels(p, want, range, H, what) {
  const n = Math.max(2, Math.min(want, Math.floor(range / 140) + 1));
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
  // amarras traseras entre los dos costados (arriba y abajo)
  p.L('Amarra trasera', 'pino19x90', 'x', W - 2 * P, P, H - 90, 0);
  p.L('Amarra trasera', 'pino19x90', 'x', W - 2 * P, P, 40, 0);
  const yLo = 40 + 90 + 42 + 40; // sobre la amarra de abajo
  const yHi = H - 90 - 42 - 60; // bajo la amarra de arriba (con el borde)
  const n = fitLevels(p, v.niveles || 4, yHi - yLo, H, 'bandejas');
  let screws = 0;
  for (let i = 0; i < n; i++) {
    const ys = yLo + ((yHi - yLo) * i) / (n - 1);
    const zf = front(ys) - wz - 4; // por detrás del pilar inclinado
    const r = tray(p, { x0: P, x1: W - P, ys, z0: T + 2, z1: zf, railZ0: 0 });
    screws += r.slats * 4 + 8;
  }
  p.tip(`Pilares delanteros inclinados ${Math.round((a * 180) / Math.PI)}°: córtalos en ángulo arriba y abajo para que apoyen planos. Cada bandeja es más angosta que la de abajo (de ${cm(D)} a ${cm(Dt)} cm de fondo), así la luz llega a todas las plantas.`);
  p.tip('Las tablillas van con 8 mm de separación: el agua escurre y no se pudre la madera.');
  return screws;
}

// ---------------------------------------------------------------- REPISERO CLÁSICO (4 pilares, repisas de tablillas)
function clasico(p, v) {
  const W = v.ancho * 10;
  const H = v.alto * 10;
  const D = v.fondo * 10;
  for (const x of [0, W - P]) for (const z of [0, D - P]) p.L('Pilar', 'pino41', 'y', H, x, 0, z);
  const yLo = 80 + 42;
  const yHi = H - 42; // el borde de la repisa de arriba queda a ras de los pilares
  const n = fitLevels(p, v.niveles || 5, yHi - yLo, H, 'repisas');
  let screws = 0;
  for (let i = 0; i < n; i++) {
    const ys = yLo + ((yHi - yLo) * i) / (n - 1);
    const r = tray(p, { x0: P, x1: W - P, ys, z0: 0, z1: D, rim: 'pino19x42' });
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
  // amarras arriba y abajo en cada columna (adelante y atrás)
  for (let c = 0; c < cols; c++) {
    const x = xs[c] + P;
    for (const z of [0, D - T]) {
      p.L('Amarra', 'pino19x42', 'x', bay, x, H - 42, z);
      p.L('Amarra', 'pino19x42', 'x', bay, x, 60, z);
    }
  }
  const boxH = 90; // borde de la jardinera
  const yLo = 60 + 42 + 42 + 30;
  const yHi = H - 42 - boxH - 40;
  const want = Math.max(1, v.jardineras || 4);
  const fit = Math.max(1, Math.floor((yHi - yLo) / (boxH + 42 + 30) + 0.5)); // cuántas caben sin tocarse (con el desfase entre columnas)
  const per = Math.min(want, fit);
  if (per < want) p.tip(`Con ${cm(H)} cm de alto caben ${per} jardinera${per > 1 ? 's' : ''} por columna sin que se tapen: se ajustó sola.`);
  const step = per > 1 ? (yHi - yLo) / (per - 0.5) : 0;
  let screws = 0;
  let boxes = 0;
  for (let c = 0; c < cols; c++) {
    const off = c % 2 ? step / 2 : 0; // a distintas alturas en columnas vecinas
    for (let k = 0; k < per; k++) {
      const ys = per > 1 ? yLo + off + k * step : (yLo + yHi) / 2;
      if (ys > yHi + 0.5) continue;
      const r = tray(p, { x0: xs[c] + P, x1: xs[c + 1], ys, z0: 0, z1: D, rim: 'pino19x90', name: 'Jardinera' });
      screws += r.slats * 4 + 8;
      boxes++;
    }
  }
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
