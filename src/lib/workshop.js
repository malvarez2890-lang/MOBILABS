import { PartList } from './parts.js';
import { SHEETS } from './materials.js';
import { carcass } from './carcass.js';
import { cm } from './util.js';

/**
 * Muebles de taller: mural de herramientas (en altura), estantería de taller y banco de trabajo.
 * Pensados para hacerse en MDF / terciado o con madera de pino cepillado.
 * Medidas en mm: x = ancho, y = alto, z = fondo (z = 0 atrás, contra la muralla).
 */

const CLEAT = 90; // alto del listón francés

/** Sube el mueble a su altura de instalación y dibuja la muralla detrás (solo de referencia: no se corta ni se mide). */
function hangOnWall(p, liftMm) {
  for (const part of p.parts) { part.min[1] += liftMm; part.center[1] += liftMm; }
  for (const f of p.fixtures) f.min[1] += liftMm;
  const r = p.result();
  const [x0, , z0] = r.bbox.min;
  const [x1, y1] = r.bbox.max;
  r.fixtures.push({ id: 'wall', kind: 'wall', noBbox: true, min: [x0 - 300, 0, z0 - 30], size: [x1 - x0 + 600, y1 + 250, 30] });
  return r;
}

/** Listones franceses horizontales sobre un tablero (cara frontal en z = zFront). Devuelve cuántos se pusieron. */
function frenchCleats(p, { x0, w, y0, h, zFront, sep, cleatMat, boardMat }) {
  let n = 0;
  for (let y = y0 + h - 60 - CLEAT; y >= y0 + 40; y -= sep) {
    if (cleatMat === 'pino') p.L('Listón francés', 'pino19x90', 'x', w, x0, y, zFront);
    else p.B('Listón francés', boardMat, x0, y, zFront, w, CLEAT);
    n++;
  }
  return n;
}

const cleatTips = (p, n, cleatMat) => {
  p.tip(`Listón francés: corta cada listón a lo largo con la sierra inclinada a 45° (${cleatMat === 'pino' ? 'una tabla de pino 1×4" da' : 'cada tira de tablero da'} dos). La mitad con el bisel hacia arriba y hacia el tablero se atornilla; la otra mitad va en la parte de atrás de cada soporte y se cuelga encima.`);
  p.tip(`Con ${n} listones puedes colgar y mover soportes cuando quieras: para serrucho (dos tarugos y una ranura), martillos (una tabla con agujeros), destornilladores (tabla con perforaciones de 8–12 mm), alicates y una repisita para tarros. Hazlos con los retazos de la plancha.`);
};

// ---------------------------------------------------------------- MURAL DE HERRAMIENTAS (en altura)
export function buildMural(v) {
  const p = new PartList();
  const W = v.ancho * 10;
  const H = v.alto * 10;
  const mat = v.mat;
  const t = SHEETS[mat].t;
  const modelo = v.modelo || 'panel';
  const inst = Number(v.instalacion || 140);
  if (modelo === 'panel') {
    p.B('Tablero de herramientas', mat, 0, 0, 0, W, H);
    const n = frenchCleats(p, { x0: 20, w: W - 40, y0: 0, h: H, zFront: t, sep: (v.separacion || 15) * 10, cleatMat: v.liston, boardMat: mat });
    // listones de muro detrás del tablero no hacen falta: se atornilla directo, con separadores
    const fix = Math.max(6, 2 * Math.ceil(W / 600) + 2);
    p.hardware('Tarugo para muro 8 mm con tornillo 5×60 mm', fix, 'Tablero a la muralla (busca pilares si es tabique)');
    p.hardware(`Tornillo para madera 4×${v.liston === 'pino' ? 40 : 35} mm`, n * Math.max(3, Math.ceil(W / 250)), 'Listones al tablero, cada ~25 cm (con cola)');
    cleatTips(p, n, v.liston);
    p.tip(`Instálalo con el borde de abajo a ~${inst} cm del piso: las herramientas que más usas quedan entre la cintura y los ojos.`);
    if (W > 1200) p.tip('Tablero de más de 1,2 m: atorníllalo también al centro para que no se pandee con el peso.');
    return hangOnWall(p, inst * 10);
  }
  // repisas murales o gabinete con puertas: cuerpo de cajón colgado
  const D = v.fondo * 10;
  const n = Math.max(1, v.niveles || 2);
  const door = modelo === 'gabinete';
  const r = carcass(p, {
    mat, W, D, H,
    rows: Array.from({ length: n }, () => ({ cols: 1, door })),
    base: 'none', back: door ? 'hdf' : 'rails', loadFactor: 0.8, handle: door ? v._handle : undefined,
  });
  p.hardware('Tarugo para muro 8 mm con tornillo 5×60 mm', 4 + 2 * Math.ceil(W / 800), door ? 'Por el travesaño de colgar (o por la base y la tapa) a la muralla' : 'Por los travesaños traseros a la muralla');
  if (door) {
    p.L('Travesaño de colgar', 'pino19x90', 'x', W - 2 * t, t, H - t - CLEAT, -19);
    p.tip('El travesaño de colgar va detrás, bajo la tapa: se atornilla a la muralla y el gabinete se cuelga de él (también puedes usar un listón francés).');
  }
  p.tip(`Cada nivel queda con ~${cm(r.rows[0].h)} cm de alto libre. Instálalo a ~${inst} cm del piso${door ? '' : '; deja lo pesado abajo'}.`);
  if (D > 300) p.tip('Más de 30 cm de fondo en altura: te vas a golpear la cabeza. Lo normal en un taller es 20–30 cm.');
  return hangOnWall(p, inst * 10);
}

// ---------------------------------------------------------------- ESTANTERÍA DE TALLER (de piso, reforzada)
export function buildEstanteTaller(v) {
  const p = new PartList();
  const W = v.ancho * 10;
  const H = v.alto * 10;
  const D = v.fondo * 10;
  const mat = v.mat;
  const t = SHEETS[mat].t;
  const n = Math.max(2, v.niveles || 4);
  if (v.estructura === 'tablero') {
    // más ancho que la plancha: se arma en módulos iguales, uno al lado del otro
    const nm = Math.ceil(W / 2400);
    const mw = W / nm;
    let r;
    for (let k = 0; k < nm; k++) {
      const i0 = p.parts.length;
      const notes0 = p.notes.length;
      r = carcass(p, {
        mat, W: mw, D, H,
        rows: Array.from({ length: n - 1 }, () => ({ cols: 1 })),
        base: 'zocalo', baseH: 80, back: v.trasera === 'hdf' ? 'hdf' : 'rails', loadFactor: 0.65,
      });
      if (k > 0) {
        p.notes.length = notes0; // los avisos ya salieron con el primer módulo
        for (const part of p.parts.slice(i0)) { part.min[0] += k * mw; part.center[0] += k * mw; }
      }
    }
    if (nm > 1) p.tip(`Mide más que una plancha: se arma en ${nm} módulos de ${cm(mw)} cm, unidos entre sí con tornillos por los costados.`);
    if (nm > 1) p.hardware('Tornillo para madera 4×30 mm', (nm - 1) * 6, 'Para unir los módulos por los costados');
    p.hardware('Kit anti-vuelco', nm * (mw > 1000 ? 2 : 1), 'A la muralla: cargada pesa mucho');
    p.tip(`Repisas a ~${cm(r.rows[0].h)} cm entre sí. Para cosas pesadas (tarros de pintura, cajas de herramientas) se agregaron divisores para que ninguna repisa quede de más de ${cm(SHEETS[mat].maxSpan * 0.65)} cm.`);
    return p.result();
  }
  // estructura de pino 2×4": parantes, travesaños en cada nivel y repisas de tablero apoyadas encima
  const P = 45; // parante: 45 en x, 95 en z
  const R = 95; // alto del travesaño
  const limit = SHEETS[mat].maxSpan * 1.05; // las repisas apoyan en travesaños por delante y por detrás
  const nb = Math.max(1, Math.ceil((W - 90 - P) / (limit + P)));
  const bay = (W - 90 - P * (nb + 1)) / nb;
  const cols = Array.from({ length: nb + 1 }, (_, k) => P + k * (bay + P)); // los parantes quedan por dentro: 45 mm de travesaño a cada lado
  const y0 = (v.altoPrimer ?? 10) * 10;
  const yTop = H - t - R;
  const levels = Array.from({ length: n }, (_, i) => (n === 1 ? yTop : y0 + ((yTop - y0) * i) / (n - 1)));
  for (const x of cols) {
    p.L('Parante', 'pino45x95', 'y', H, x, 0, 45, 'x');
    p.L('Parante', 'pino45x95', 'y', H, x, 0, D - 140, 'x');
  }
  for (const y of levels) {
    // travesaños largos por FUERA de los parantes, de punta a punta: atan todos los parantes y dan la rigidez
    p.L('Travesaño largo', 'pino45x95', 'x', W, 0, y, 0);
    p.L('Travesaño largo', 'pino45x95', 'x', W, 0, y, D - 45);
    // laterales: por fuera de los parantes de las puntas
    for (const x of [0, W - 45]) p.L('Travesaño lateral', 'pino45x95', 'z', D - 90, x, y, 45);
    for (let b = 0; b < nb; b++) p.H('Repisa', mat, cols[b] + P, y + R, 0, bay, D, 'f'); // apoyada sobre los travesaños largos
  }
  const joints = levels.length * (cols.length * 2 + 4);
  p.hardware('Tornillo para madera 6×100 mm', joints * 2, 'Travesaños al costado de los parantes, 2 por unión (con cola)');
  p.hardware('Tornillo para madera 4×30 mm', levels.length * nb * 6, 'Repisas a los travesaños largos');
  p.hardware('Kit anti-vuelco', nb + 1, 'Un parante de cada columna a la muralla');
  p.tip(`${nb} tramo${nb > 1 ? 's' : ''} de ${cm(bay)} cm: los travesaños de adelante y atrás son de una sola pieza de punta a punta y van por fuera de los parantes, atornillados a cada uno: así la estantería no se deforma. Las repisas se apoyan encima.`);
  p.tip('Pino cepillado 2×4": lija los cantos, y si el taller es húmedo dale una mano de sellador antes de armar.');
  return p.result();
}

// ---------------------------------------------------------------- BANCO DE TRABAJO
export function buildBancoTrabajo(v) {
  const p = new PartList();
  const W = v.ancho * 10;
  const D = v.fondo * 10;
  const H = v.alto * 10;
  const mat = v.mat;
  const t = SHEETS[mat].t;
  const tablones = v.cubierta === 'tablones';
  const topT = tablones ? 45 : 2 * t;
  const topY = H - topT;
  const L = 90; // patas de pino 4×4"
  const panel = !!v.panel;
  const zb = panel ? 45 : 0; // con panel, detrás de las patas van los parantes
  const ov = 50; // vuelo de la cubierta (para apretar con sargentos)
  const xl = ov;
  const xr = W - ov - L;
  const zf = D - ov - L;
  for (const x of [xl, xr]) for (const z of [zb, zf]) p.L('Pata', 'pino90x90', 'y', topY, x, 0, z);
  // faldones bajo la cubierta y travesaños bajos, en todo el contorno
  const frame = (y, name, nameLat) => {
    p.L(name, 'pino45x95', 'x', xr - xl - L, xl + L, y, zf + L - 45);
    p.L(name, 'pino45x95', 'x', xr - xl - L, xl + L, y, zb);
    for (const x of [xl, xr + L - 45]) p.L(nameLat, 'pino45x95', 'z', zf - zb - L, x, y, zb + L);
  };
  frame(topY - 95, 'Faldón', 'Faldón lateral');
  const yLow = 140;
  frame(yLow, 'Travesaño bajo', 'Travesaño bajo lateral');
  // cubierta
  if (tablones) {
    const span = D - zb;
    const k = Math.max(3, Math.floor(span / 95));
    const gap = k > 1 ? (span - k * 95) / (k - 1) : 0;
    for (let i = 0; i < k; i++) p.L('Tablón de cubierta', 'pino45x95', 'x', W, 0, topY, zb + i * (95 + gap), 'y');
  } else {
    p.H('Cubierta inferior', mat, 0, topY, zb, W, D - zb, 'frbl');
    p.H('Cubierta', mat, 0, topY + t, zb, W, D - zb, 'frbl');
  }
  if (v.repisa !== false) p.H('Repisa inferior', mat, xl + L, yLow + 95, zb, xr - xl - L, zf + L - zb, 'f');
  // panel de herramientas detrás, con listones franceses
  let cleats = 0;
  if (panel) {
    const Hp = (v.altoPanel || 60) * 10;
    for (const x of [xl, xr]) p.L('Parante del panel', 'pino45x95', 'y', H + Hp, x - 2.5, 0, 0);
    p.B('Panel de herramientas', mat, 0, H, zb, W, Hp);
    cleats = frenchCleats(p, { x0: 20, w: W - 40, y0: H, h: Hp, zFront: zb + t, sep: 150, cleatMat: v.liston, boardMat: mat });
    p.hardware('Tornillo para madera 6×120 mm', 4, 'Parantes del panel a las patas traseras');
    p.hardware('Tornillo para madera 4×40 mm', 8 + cleats * Math.max(3, Math.ceil(W / 250)), 'Panel a los parantes y listones al panel');
    cleatTips(p, cleats, v.liston);
  }
  p.hardware('Tornillo para madera 6×120 mm', 16, 'Faldones y travesaños a las patas, 2 por unión (con cola)');
  p.hardware(tablones ? 'Tornillo para madera 5×80 mm' : 'Tornillo para madera 4×50 mm', tablones ? Math.ceil(W / 400) * 2 * Math.floor((D - zb) / 95) : Math.ceil((W * D) / 60000) + 8, tablones ? 'Tablones a los faldones' : 'Cubierta a los faldones, desde abajo (la de arriba se pega y atornilla a la de abajo)');
  if (v.repisa !== false) p.hardware('Tornillo para madera 4×30 mm', 8, 'Repisa a los travesaños bajos');
  p.hardware('Nivelador regulable', 4, 'Bajo las patas: el piso de un taller nunca está plano');
  if (v.prensa) {
    const vw = 170; const vh = 130; const vd = 230;
    const vx = v.prensaLado === 'der' ? W - vw - 40 : 40;
    p.fixture({ kind: 'vise', noBbox: true, min: [vx, H, D - vd + 70], size: [vw, vh, vd] }); // sobre la cubierta; las mordazas sobresalen 7 cm del borde
    p.hardware('Prensa de banco para carpintero', 1, `En la esquina delantera ${v.prensaLado === 'der' ? 'derecha' : 'izquierda'}, con pernos a la cubierta`);
    p.hardware('Perno coche 10×120 mm con tuerca', 4, 'Para fijar la prensa');
  }
  p.tip(`Alto de trabajo: ${cm(H)} cm. Regla de taller: la cubierta a la altura de tus muñecas con los brazos estirados hacia abajo (~90 cm para alguien de 1,75 m).`);
  p.tip(tablones
    ? 'Cubierta de tablones de pino: cepíllala o lija los desniveles después de atornillar, para que quede plana. Puedes agregar más tablones encolados de canto si quieres una cubierta más gruesa.'
    : 'Cubierta doble: pega las dos capas con cola y tornillos desde abajo. Cuando la de arriba se gaste, se da vuelta o se cambia.');
  p.tip('Para que no camine al serruchar: carga la repisa de abajo con lo pesado o atorníllalo a la muralla.');
  if (W > 2000) p.tip('Banco de más de 2 m: pon un travesaño bajo extra al centro si vas a martillar fuerte.');
  return p.result();
}
