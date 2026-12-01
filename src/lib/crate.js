import { PartList } from './parts.js';
import { SHEETS } from './materials.js';
import { legSpec, placeLeg, legHardware } from './legs.js';
import { cm } from './util.js';

/**
 * Carro para vinilos: dos laterales altos con asa calada y esquinas redondeadas, base, trasera alta y un frente más bajo
 * que deja una abertura abajo (para discos sueltos, un parlante, etc.). Con 4 ruedas giratorias.
 * Medidas en mm: x = ancho, y = alto, z = fondo (z = 0 atrás, el frente en z máximo).
 */
export function buildCarro(v) {
  const p = new PartList();
  const mat = v.mat;
  const t = SHEETS[mat].t;
  const W = v.ancho * 10; // ancho interior (entre laterales)
  const D = v.fondo * 10;
  const wheel = legSpec('ruedas', v.ruedaTam || 'fino');
  const hC = wheel.h; // alto de la rueda con su placa
  const Hs = Math.max(v.alto * 10 - hC, 300); // alto de los laterales sobre la rueda
  const base = hC + t; // cara de arriba de la base
  // frente: más bajo que los laterales, con una abertura entre la base y él
  const gap = Math.min(v.abertura * 10, Hs - t - 120);
  const frenteH = Math.max(80, Math.min(v.altoFrente * 10, Hs - t - gap - 70));
  const backH = Hs - t - 30; // la trasera llega casi hasta arriba
  const round = Math.min(60, Hs / 6);

  for (const [k, x] of [[0, 0], [1, W + t]]) {
    const s = p.V('Lateral', mat, x, hC, 0, Hs, D, 'fbtu');
    if (s) {
      s.shape = 'crateSide';
      s.round = round;
      if (v.asas !== false) s.slot = { w: Math.min(140, D * 0.45), h: 32, top: 55 }; // calado del asa: 14 × 3,2 cm, a 5,5 cm del borde de arriba
    }
  }
  p.H('Base', mat, t, hC, 0, W, D, 'f');
  p.B('Trasera', mat, t, base, 0, W, backH, 't');
  p.B('Frente', mat, t, base + gap, D - t, W, frenteH, 'tulr');
  // uniones: base y paneles a los laterales
  p.joint(D, 2);
  p.joint(Hs, 2);
  p.joint(W, 1);
  // ruedas: bajo la base, en las cuatro esquinas (las dos de adelante con freno)
  const s = wheel.s;
  for (const x of [0, W + 2 * t - s]) for (const z of [8, D - s - 8]) placeLeg(p, wheel, x, 0, z, hC);
  legHardware(p, wheel, 4, hC);

  const interior = (backH + t) / 10;
  const capacity = Math.floor((v.fondo - 2) * 2);
  p.tip(`Capacidad aproximada: ${capacity} LPs de pie, enfrentados al frente (2 por cm de fondo).`);
  if (v.ancho < 32) p.warn(`Con ${cm(W)} cm de ancho libre no entra una funda de LP (31,5 cm): usa 33 cm o más.`);
  else if (interior < 33) p.tip(`Los discos sobresalen de la trasera unos ${Math.max(0, Math.round(315 / 10 - interior))} cm: es normal, así se pueden hojear. Si quieres taparlos, sube el alto total.`);
  p.tip(`Frente de ${cm(frenteH)} cm de alto con una abertura de ${cm(gap)} cm abajo: ahí caben discos sueltos, un parlante o los 45 RPM.`);
  if (v.asas !== false) p.tip('Asas: marca el óvalo en cada lateral (14 × 3,2 cm), haz un agujero en cada extremo con broca de 20 mm y une con la caladora; lija el canto. Las esquinas de arriba se redondean con la caladora (radio ~6 cm) o se cortan con una lata de pintura de plantilla.');
  p.tip(`Total con ruedas: ${cm(Hs + hC)} cm de alto. Las ruedas dan altura: los laterales miden ${cm(Hs)} cm.`);
  return p.result();
}
