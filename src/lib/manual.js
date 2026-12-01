import { cm } from './util.js';

/**
 * Manual de armado generado a partir de las piezas reales del mueble.
 * Las piezas se nombran con su letra del despiece (A, B, C…) para ubicarlas en la lista de cortes.
 */
export function buildManual(model, plans, shop) {
  const groups = plans.groups;
  const names = new Set(model.parts.map((p) => p.name));
  const has = (...ns) => ns.some((n) => names.has(n));
  const hasRe = (re) => [...names].some((n) => re.test(n));
  const fx = (kind) => model.fixtures.filter((f) => f.kind === kind).length;
  const hw = (re) => shop.hardware.find((h) => re.test(h.name));
  const qty = (n) => groups.filter((g) => g.name === n).reduce((a, g) => a + g.qty, 0);
  /** "Lateral (A)" o "Repisa (D, E)" */
  const ref = (...ns) => {
    const gs = groups.filter((g) => ns.includes(g.name) || ns.some((n) => n instanceof RegExp && n.test(g.name)));
    if (!gs.length) return ns.filter((n) => typeof n === 'string').join(' / ').toLowerCase() || 'pieza';
    const first = gs[0].name;
    return `${first.toLowerCase()} (${gs.map((g) => g.label).join(', ')})`;
  };
  const refAll = (re) => {
    const gs = groups.filter((g) => re.test(g.name));
    return gs.length ? `(${gs.map((g) => g.label).join(', ')})` : '';
  };

  const carcass = has('Lateral') && has('Base inferior', 'Tapa superior');
  const deskPanels = !carcass && has('Lateral') && has('Tapa');
  const frameTable = has('Faldón largo', 'Faldón corto');
  const chair = has('Asiento');
  const productLegs = fx('productLeg') > 0;
  const steel = model.fixtures.some((f) => f.kind === 'metalLeg' && f.tube);
  const metalLegs = model.fixtures.some((f) => f.kind === 'metalLeg' && !f.tube);
  const casters = fx('caster') > 0;
  const woodLegs = hasRe(/^Pata/);
  const doors = has('Puerta');
  const drawers = has('Frente de cajón');
  const back = has('Trasera');
  const rails = has('Travesaño trasero');
  const panelBack = has('Panel trasero');
  const shelves = has('Repisa');
  const dividers = has('Divisor', 'Divisor central');
  const zocalo = has('Zócalo');
  const hasTop = hasRe(/^Tapa/);
  const handles = fx('handle') > 0;
  const platform = has('Plataforma del tocadiscos');
  const antiTip = !!hw(/anti-vuelco/i);

  // ---- imágenes de cada paso: se arma el mueble por etapas (las piezas nuevas se resaltan) ----
  const idsByName = new Map();
  model.parts.forEach((q) => { if (!idsByName.has(q.name)) idsByName.set(q.name, []); idsByName.get(q.name).push(q.id); });
  const labelOfId = new Map();
  groups.forEach((g) => g.ids.forEach((id) => labelOfId.set(id, g.label)));
  const used = new Set();
  let fxMode = 'none';
  const nameTest = (sel) => (sel instanceof RegExp ? (nm) => sel.test(nm) : (nm) => nm === sel);
  /** Paso con imagen: specs = [nombre|regex, cantidad?]; fx = 'legs' | 'all' (elementos comprados visibles desde este paso). */
  const st = (text, specs = [], fx) => {
    const hl = [];
    for (const spec of specs) {
      const [sel, n = Infinity] = Array.isArray(spec) ? spec : [spec];
      const ok = nameTest(sel);
      for (const [nm, ids] of idsByName) if (ok(nm)) ids.filter((id) => !used.has(id)).slice(0, n).forEach((id) => { used.add(id); hl.push(id); });
    }
    if (fx) fxMode = fx;
    if (!hl.length && !fx) return { t: text };
    return { t: text, stage: { show: [...used], hl, fx: fxMode, labels: hl.map((id) => [id, labelOfId.get(id)]).filter((x) => x[1]) } };
  };
  /** Como st(), pero eligiendo las piezas con una función (p. ej. solo las del lado de adelante). */
  const stBy = (text, pred, fx) => {
    const hl = model.parts.filter((q) => pred(q) && !used.has(q.id)).map((q) => q.id);
    hl.forEach((id) => used.add(id));
    if (fx) fxMode = fx;
    if (!hl.length && !fx) return { t: text };
    return { t: text, stage: { show: [...used], hl, fx: fxMode, labels: hl.map((id) => [id, labelOfId.get(id)]).filter((x) => x[1]) } };
  };
  const zMid = (model.bbox.min[2] + model.bbox.max[2]) / 2;
  const xMid = (model.bbox.min[0] + model.bbox.max[0]) / 2;
  const isFront = (q) => q.center[2] > zMid;
  const isLeft = (q) => q.center[0] < xMid;
  const nm = (re) => (q) => re.test(q.name);
  const confirmat = !!hw(/confirmat/i);
  const hasLinear = model.parts.some((q) => q.kind === 'linear');
  const shelfPine = has('Travesaño largo') && has('Parante');
  const ladder = has('Pilar delantero inclinado');
  const plantDivider = has('Pilar') && has('Amarra') && hasRe(/^Tablilla de jardinera/);
  const plantClassic = has('Pilar') && !plantDivider && hasRe(/^Tablilla de/);
  const workbench = has('Travesaño bajo lateral');
  const cart = has('Lateral') && has('Base') && has('Trasera') && has('Frente') && !has('Base inferior');
  const benchBack = has('Pata delantera') && has('Tablón de asiento');
  const benchX = has('Pata en X');
  const benchBoard = has('Costado') && has('Tapa') && has('Faldón') && !has('Respaldo');
  const sofaBeams = has('Poste delantero');
  const sofaBoard = has('Costado') && has('Respaldo');
  const tableSlats = has('Listón de tapa');
  const muralPanel = has('Tablero de herramientas');
  const drawerTable = has('Lateral de cajones') && !carcass;
  const S = []; // secciones
  const add = (title, steps) => {
    const list = steps.filter(Boolean).map((x) => (typeof x === 'string' ? { t: x } : x));
    if (list.length) S.push({ title, steps: list });
  };

  // ---- 1. antes de empezar ----
  const tools = [confirmat ? 'taladro/atornillador con brocas de 5, 7 y 8 mm' : 'taladro/atornillador con brocas de 3 y 4 mm (piloto) y una de avellanado', 'escuadra y huincha de medir', 'lápiz', 'martillo de goma', 'paño y cola fría para madera'];
  if (doors) tools.push('broca sierra copa de 35 mm (bisagras)');
  if (drawers) tools.push('nivel de burbuja');
  else tools.push('nivel de burbuja');
  if (shop.edging.length) tools.push('plancha doméstica (tapacanto termoadhesivo) y cuchillo');
  if (hasLinear) tools.push('serrucho o ingletera para cortar los listones, y lija');
  add('Antes de empezar', [
    `Despeja un espacio de unos 2 × 2 m y protege el piso con cartón o una manta. Trabaja sobre una superficie plana.`,
    `Herramientas: ${tools.join(', ')}.`,
    `Revisa las piezas contra el Despiece (${model.parts.length} piezas, ${groups.length} medidas distintas) y marca cada una con su letra con un lápiz suave por el lado que quedará oculto.`,
    confirmat ? `Revisa la lista de compras: confirmat, tarugos y herrajes deben estar completos antes de partir. Mide el espesor real del tablero: puede variar ±0,5 mm.` : `Revisa la lista de compras: tornillos, escuadras y cola deben estar completos antes de partir.${model.parts.some((q) => q.kind === 'sheet') ? ' Mide el espesor real del tablero: puede variar ±0,5 mm.' : ''}`,
    model.notes.some((n) => n.level === 'warn') ? `Lee las advertencias del diseño en la pestaña Piezas antes de armar: ${model.notes.filter((n) => n.level === 'warn').map((n) => n.text).join(' ')}` : null,
  ]);

  // ---- 2. preparar piezas ----
  const prep = [];
  if (shop.edging.length) {
    prep.push(`Pega el tapacanto en los cantos marcados del Despiece (columna “Canto”): apoya la tira, pásale la plancha tibia, presiona con un taco y recorta el sobrante con cuchillo; lija suave el borde. Hazlo antes de armar: después no se puede.`);
  }
  if (woodLegs || frameTable || hasLinear || has('Listón del marco de repisa')) {
    prep.push(`Lija la madera de pino con grano 120 y luego 180, sigue la dirección de la veta, y redondea las aristas. Aplica sellador y barniz antes de armar las partes que quedarán ocultas (después es más difícil).`);
  }
  if (model.veneer) {
    prep.push(`Enchapa el MDF con la chapa de ${model.veneer.name.toLowerCase()} antes de armar: corta la chapa unos 2 cm más grande que la pieza, aplica una capa fina de cola fría con esponja o brocha de pelo fino en el MDF y en la chapa, y déjala secar hasta que no manche al tacto (15–20 min).`);
    prep.push(`Pon la chapa sobre la pieza y pasa la plancha caliente (sin vapor, temperatura media) de centro a bordes: el calor reactiva la cola y la pega. Recorta el sobrante con cuchillo cartonero, pega el tapacanto de chapa en los cantos de la misma forma, lija suave con grano 180–240 a favor de la veta y aplica barniz o aceite.`);
  }
  if (hasLinear && !confirmat) prep.push(`Corta los listones al largo del Despiece (columna “Largo”): marca con escuadra, serrucha por fuera de la línea y lija el corte hasta la marca. Todas las piezas con la misma letra deben quedar iguales; compáralas apoyándolas una contra otra.`);
  if (model.outdoor) prep.push(`Terraza: dale protector con filtro UV (o barniz marino) a todas las piezas, también por las caras y cantos que quedarán ocultos, antes de armar. Una mano antes y otra al terminar.`);
  if (hasLinear && !confirmat) prep.push(`Taladra agujeros piloto de 3–4 mm en cada unión (a 15 mm del extremo, nunca más cerca) y avellana ligeramente: así el pino no se abre al atornillar.`);
  if (confirmat) prep.push(`Marca y taladra los agujeros de confirmat: 5 mm en el canto de la pieza (a 50 mm del borde y luego cada ~250 mm) y 7 mm pasante en la cara de la pieza que se une. Haz primero una prueba en un retazo.`);
  if (doors) {
    const nh = hw(/^bisagra/i)?.qty;
    prep.push(`Puertas: abre el taladro de cazoleta de 35 mm a 12 mm del borde de la puerta (profundidad 12 mm; ¡no la atraviese!), con ${nh ? `${nh} bisagras en total` : '2–3 bisagras por puerta'}: a 10 cm de cada extremo${doors ? ' y centrada si lleva tres' : ''}.`);
  }
  if (handles) prep.push(`Taladra los tiradores en las puertas/frentes siguiendo las medidas del modelo 3D (distancia al borde y altura indicadas en Propiedades). Marca con huincha y confirma con un trozo de cinta de enmascarar antes de taladrar.`);
  add('Preparación de las piezas', prep);

  // ---- 3. armado ----
  const asm = [];
  if (model.parts.length >= 4) {
    asm.push({
      t: 'Antes de armar, ubica todas las piezas con la vista explosionada: cada letra es una pieza del despiece y “×n” indica cuántas hay iguales. Así sabes dónde va cada una.',
      stage: { show: model.parts.map((q) => q.id), hl: [], fx: 'none', labels: model.parts.map((q) => [q.id, labelOfId.get(q.id)]).filter((x) => x[1]), explode: 1.5 },
    });
  }
  if (carcass) {
    const lat = ref('Lateral');
    asm.push(st(`Pon un ${lat.split(' (')[0].toLowerCase()} ${lat.slice(lat.indexOf('('))} acostado sobre el cartón, con la cara bonita hacia abajo.`, [['Lateral', 1]]));
    asm.push(st(`Une la ${ref('Base inferior')} al lateral: encola los tarugos, encaja y atornilla los confirmat. Escuadra con la escuadra antes de apretar del todo.`, ['Base inferior']));
    if (shelves || dividers) {
      asm.push(st(`Monta ${[shelves ? `las ${ref('Repisa')} (${qty('Repisa')})` : null, dividers ? `los ${ref('Divisor', 'Divisor central')}` : null].filter(Boolean).join(' y ')} respetando las alturas del modelo 3D: marca la posición con una huincha en ambos laterales y comprueba cada nivel con la escuadra.`, ['Repisa', 'Divisor', 'Divisor central']));
    }
    if (platform) asm.push(st(`Coloca la ${ref('Plataforma del tocadiscos')}: debe quedar nivelada y apoyada en el divisor y el lateral.`, ['Plataforma del tocadiscos']));
    asm.push(st(`Pon el segundo lateral encima, encaja todas las uniones y aprieta los confirmat en cruz, sin forzar el aglomerado. Limpia la cola que salga con un paño húmedo.`, [['Lateral']]));
    if (hasTop) asm.push(st(`Fija la ${ref('Tapa superior', 'Tapa')} por arriba con tarugos y confirmat. Que sobresalga parejo en todos los lados.`, ['Tapa superior', 'Tapa']));
    if (back) {
      asm.push(st(`Antes de fijar la trasera, mide las dos diagonales del mueble: deben ser iguales (±1 mm). Si no, empuja en diagonal hasta que coincidan. Luego clava o atornilla la ${ref('Trasera')} cada ~15 cm: así el mueble queda escuadrado y rígido.`, ['Trasera']));
    } else if (rails) {
      asm.push(st(`Atornilla los ${ref('Travesaño trasero')} arriba y abajo. Mide las diagonales: deben ser iguales para que el mueble quede escuadrado.`, ['Travesaño trasero']));
    }
    if (zocalo) asm.push(st(`Fija el ${ref('Zócalo')} retranqueado en el frente y atrás, con tornillos 4×40 mm y escuadras si es necesario. Instala los niveladores.`, ['Zócalo'], 'legs'));
  } else if (shelfPine) {
    const T = refAll(/^Travesaño largo$/); const P = refAll(/^Parante$/); const L = refAll(/^Travesaño lateral$/);
    asm.push(stBy(`Marcos de adelante y de atrás (los dos iguales): apoya los travesaños largos ${T} de ese lado sobre el piso, uno por nivel, y marca en cada parante ${P} la altura de los niveles del plano. Pon los parantes de pie, por DETRÁS de los travesaños largos (los travesaños quedan por fuera, a la vista), alinea cada travesaño con su marca y atorníllalo a cada parante: 2 tornillos por unión, con cola. Que los travesaños corran de punta a punta: ellos son los que dan la rigidez.`, (q) => isFront(q) && /^(Parante|Travesaño largo)$/.test(q.name)));
    asm.push(stBy(`Haz lo mismo con el marco de atrás. Revisa que los dos marcos queden idénticos: mide la distancia entre parantes y la altura de cada nivel con la huincha.`, (q) => !isFront(q) && /^(Parante|Travesaño largo)$/.test(q.name)));
    asm.push(stBy(`Une los dos marcos con los travesaños laterales ${L} de las puntas, uno por nivel, por FUERA de los parantes de los extremos. Atorníllalos a los dos marcos y al parante. Ponlo de pie entre dos personas.`, nm(/^Travesaño lateral$/)));
    asm.push(`Escuadra la estantería: mide las dos diagonales de cada costado y de la fachada; deben dar lo mismo (±2 mm). Si no, empuja en diagonal antes de apretar los tornillos del todo.`);
    if (shelves) asm.push(stBy(`Apoya las repisas ${refAll(/^Repisa$/)} sobre los travesaños largos, una por tramo y por nivel, y atorníllalas desde arriba a los travesaños (3 tornillos por lado). Quedan encima y no entran entre los parantes: así los travesaños las sostienen en todo su largo.`, nm(/^Repisa$/)));
  } else if (ladder) {
    const R = refAll(/^Travesaño de bandeja$/); const PD = refAll(/^Pilar delantero inclinado$/);
    asm.push(`Antes de cortar: los pilares delanteros ${PD} se cortan en ángulo arriba y abajo (el plano indica el ángulo) para que el de arriba apoye plano en la pared y el de abajo, plano en el piso. Haz el primero, y úsalo de plantilla para el otro.`);
    asm.push(stBy(`Arma cada costado (son iguales): apoya el pilar trasero ${refAll(/^Pilar trasero$/)} y el delantero inclinado ${PD} sobre el piso, y marca la altura de cada bandeja. Los travesaños de bandeja ${R} van POR DENTRO de los dos pilares, desde el de atrás hasta la cara delantera del inclinado: corta la punta delantera en el mismo ángulo del pilar. Atorníllalos a los dos pilares, 2 tornillos por lado, con cola: cada bandeja amarra el costado y lo hace rígido.`, (q) => isLeft(q) && /^(Pilar trasero|Pilar delantero inclinado|Travesaño de bandeja)$/.test(q.name)));
    asm.push(stBy(`Haz el segundo costado igual y compáralos uno sobre otro: tienen que coincidir.`, (q) => !isLeft(q) && /^(Pilar trasero|Pilar delantero inclinado|Travesaño de bandeja)$/.test(q.name)));
    asm.push(stBy(`Une los dos costados con las amarras traseras ${refAll(/^Amarra trasera$/)}: van de lado a lado, por DETRÁS de los pilares traseros, y se atornillan a cada uno. Una arriba y otra abajo; con ellas el mueble no se abre ni se tuerce.`, nm(/^Amarra trasera$/)));
    asm.push(`Mide las diagonales del frente: deben ser iguales. Pon el mueble de pie y revisa que no cojee; los dos pilares delanteros tienen que apoyar a la vez.`);
    asm.push(stBy(`Pon las tablillas de cada bandeja ${refAll(/^Tablilla/)} sobre los travesaños, con unos 8 mm entre una y otra, todas parejas (usa un taco de 8 mm de separador y reparte lo que sobre): el agua escurre y la madera no se pudre. Atorníllalas de a 2 tornillos por apoyo.`, nm(/^Tablilla/)));
    asm.push(stBy(`Fija los bordes ${refAll(/^Borde/)} adelante y atrás de cada bandeja, atornillados a los travesaños: evitan que los maceteros se resbalen.`, nm(/^Borde/)));
  } else if (plantDivider) {
    const PL = refAll(/^Pilar$/); const AM = refAll(/^Amarra$/);
    asm.push(stBy(`Fila de adelante: acuesta los pilares ${PL} de adelante con la separación del plano (el ancho de cada columna), y atornilla las amarras ${AM} de arriba y de abajo POR DENTRO, de punta a punta, a cada pilar (2 tornillos por unión, con cola). Si la amarra es de dos tramos, empálmalos justo sobre un pilar.`, (q) => isFront(q) && /^(Pilar|Amarra)$/.test(q.name)));
    asm.push(stBy(`Haz la fila de atrás igual, y compara las dos: la distancia entre pilares y la altura de las amarras deben coincidir.`, (q) => !isFront(q) && /^(Pilar|Amarra)$/.test(q.name)));
    asm.push(stBy(`Une las dos filas con los travesaños ${refAll(/^Travesaño de bandeja$/)} de las jardineras, de abajo hacia arriba: marca cada altura en los pilares (están a distinta altura en columnas vecinas, mira el modelo 3D). Cada jardinera lleva dos travesaños, uno en cada pilar lateral, atornillados por dentro de la fila de adelante y de la de atrás.`, nm(/^Travesaño de bandeja$/)));
    asm.push(`Pon el divisor de pie (entre dos personas) y mide las diagonales de cada columna: deben ser iguales. Escuádralo antes de poner las tablillas.`);
    asm.push(stBy(`Coloca las tablillas ${refAll(/^Tablilla/)} de cada jardinera con unos 8 mm entre una y otra, todas parejas, para que escurra el agua, y atorníllalas a los travesaños.`, nm(/^Tablilla/)));
    asm.push(stBy(`Fija los bordes de las jardineras ${refAll(/^Borde/)}, adelante y atrás, POR DENTRO de la línea de pilares: se apoyan sobre los travesaños de la jardinera y se atornillan a ellos.`, nm(/^Borde/)));
  } else if (plantClassic) {
    asm.push(stBy(`Arma cada costado (son iguales): une el pilar de adelante con el de atrás por medio de los travesaños ${refAll(/^Travesaño de bandeja$/)}, que van POR DENTRO de los dos pilares, a las alturas del plano. Atorníllalos a los dos pilares (2 tornillos por lado, con cola).`, (q) => isLeft(q) && /^(Pilar|Travesaño de bandeja)$/.test(q.name)));
    asm.push(stBy(`Haz el segundo costado igual y compara los dos: las alturas de las repisas deben coincidir.`, (q) => !isLeft(q) && /^(Pilar|Travesaño de bandeja)$/.test(q.name)));
    asm.push(stBy(`Une los dos costados poniendo las tablillas de las repisas ${refAll(/^Tablilla/)}, con unos 8 mm entre una y otra, todas parejas, atornilladas a los travesaños. Con las repisas puestas, mide las diagonales: deben ser iguales.`, nm(/^Tablilla/)));
    asm.push(stBy(`Fija los bordes ${refAll(/^Borde/)} adelante y atrás de cada repisa, por dentro de los pilares, apoyados sobre los travesaños: evitan que los maceteros se resbalen.`, nm(/^Borde/)));
  } else if (cart) {
    asm.push(stBy(`Laterales ${refAll(/^Lateral$/)}: traza en cada uno el asa (óvalo de 14 × 3,2 cm a 5,5 cm del borde de arriba) y las esquinas redondeadas de arriba (radio ~6 cm; una lata de pintura sirve de plantilla). Calado: un agujero de 20 mm en cada extremo del óvalo y une con la caladora. Lija los cantos hasta que no pinchen. Los dos son iguales.`, nm(/^Lateral$/)));
    asm.push(stBy(`Base ${refAll(/^Base$/)}: pon un lateral acostado sobre el cartón (cara de afuera hacia abajo) y encaja la base en su borde de abajo, a ras del canto. Tarugos con cola y confirmat; después pon el otro lateral encima.`, nm(/^(Base)$/)));
    asm.push(stBy(`Trasera ${refAll(/^Trasera$/)}: va entre los laterales, apoyada sobre la base y a ras de atrás. Fíjala con tarugos, cola y confirmat. Mide las diagonales: deben ser iguales para que el carro no quede torcido.`, nm(/^Trasera$/)));
    asm.push(stBy(`Frente ${refAll(/^Frente$/)}: va entre los laterales, adelante, dejando abajo la abertura del plano (la medida entre la base y el borde de abajo del frente). Márcala en ambos laterales con la huincha y escuadra antes de fijarlo, y fíjalo con tarugos y confirmat.`, nm(/^Frente$/)));
    asm.push(st(`Ruedas: atornilla las placas de las 4 ruedas bajo la base, a 8 mm de los bordes, con tornillos 5×30 y piloto (las placas llegan hasta los laterales). Las dos de adelante llevan freno. Dale vuelta al carro con cuidado entre dos personas.`, [], 'all'));
    asm.push(`Prueba: empújalo con una carga de discos. Si una rueda queda en el aire, calza la placa con una golilla. Aplica una mano de barniz o aceite a los cantos calados.`);
  } else if (workbench) {
    const noCub = has('Tablón de cubierta') ? 'Tablón de cubierta' : 'Cubierta';
    asm.push(stBy(`Costado de la izquierda: apoya dos patas ${refAll(/^Pata$/)} sobre el piso, una junto a la otra, y marca en ambas la altura del faldón (justo bajo la cubierta) y la del travesaño bajo (~14 cm del piso). Une cada par con el faldón lateral ${refAll(/^Faldón lateral$/)} arriba y el travesaño bajo lateral ${refAll(/^Travesaño bajo lateral$/)} abajo: van por dentro de las patas, con cola y 2 tornillos 6×120 por unión (con piloto).`, (q) => isLeft(q) && /^(Pata|Faldón lateral|Travesaño bajo lateral)$/.test(q.name) && q.center[2] < model.bbox.max[2] * 2));
    asm.push(stBy(`Haz el costado de la derecha igual al primero y compáralos uno sobre otro: las marcas y las alturas deben coincidir.`, (q) => !isLeft(q) && /^(Pata|Faldón lateral|Travesaño bajo lateral)$/.test(q.name)));
    asm.push(stBy(`Une los dos costados con los faldones largos ${refAll(/^Faldón$/)} (adelante y atrás, arriba) y los travesaños bajos largos ${refAll(/^Travesaño bajo$/)} (adelante y atrás, abajo). Pon el banco de pie entre dos personas, atornilla cada unión con cola y 2 tornillos 6×120.`, nm(/^(Faldón|Travesaño bajo)$/)));
    asm.push(`Escuadra la estructura: mide las dos diagonales por arriba (deben dar lo mismo, ±2 mm) y apoya el nivel en los faldones. Corrige antes de poner la cubierta: después ya no se puede mover.`);
    if (has('Repisa inferior')) asm.push(stBy(`Apoya la repisa inferior ${refAll(/^Repisa inferior$/)} sobre los travesaños bajos y atorníllala desde arriba (4 tornillos por lado). Es donde cargas lo pesado: ayuda a que el banco no camine.`, nm(/^Repisa inferior$/)));
    if (has('Cubierta inferior')) {
      asm.push(stBy(`Cubierta, primera capa ${refAll(/^Cubierta inferior$/)}: dala vuelta sobre el cartón, apoya el banco encima centrado (con ~5 cm de vuelo en todo el contorno para poder poner sargentos) y atorníllala desde los faldones hacia arriba.`, nm(/^Cubierta inferior$/)));
      asm.push(stBy(`Segunda capa ${refAll(/^Cubierta$/)}: pasa cola fría pareja sobre la primera, pon la segunda encima haciendo coincidir los cantos y atorníllalas desde abajo (tornillos 4×50, sin atravesar la cara de trabajo). Ponle peso encima o sargentos hasta que seque.`, nm(/^Cubierta$/)));
    } else {
      asm.push(stBy(`Tablones de la cubierta ${refAll(/^Tablón de cubierta$/)}: ponlos sobre los faldones, centrados y con ~5 cm de vuelo, parejos entre sí (unos 5 mm de separación). Atorníllalos a los faldones de adelante, de atrás y de los lados, 2 tornillos por apoyo. Lija los desniveles al terminar.`, nm(/^Tablón de cubierta$/)));
    }
    if (has('Panel de herramientas')) {
      asm.push(stBy(`Panel de herramientas: atornilla los dos parantes ${refAll(/^Parante del panel$/)} por detrás de las patas traseras (6×120, con cola) y luego el tablero ${refAll(/^Panel de herramientas$/)} a los parantes.`, nm(/^(Parante del panel|Panel de herramientas)$/)));
      asm.push(stBy(`Listones franceses ${refAll(/^Listón francés$/)}: cortados a 45° (bisel hacia arriba y hacia el tablero), atornillados al panel cada ~25 cm y con la separación del modelo. Los soportes de las herramientas se cuelgan de ellos.`, nm(/^Listón francés$/)));
    }
    if (fx('vise')) asm.push(st(`Prensa de banco: ubícala en la esquina marcada, con las mordazas sobresaliendo ~7 cm del borde para poder agarrar piezas largas. Márcala con lápiz, haz los agujeros de los pernos coche (10×120) atravesando la cubierta y apriétala con tuercas y golillas por debajo.`, [], 'all'));
    asm.push(`Instala los niveladores bajo cada pata y regúlalos hasta que el banco quede firme y a nivel: el piso de un taller casi nunca es plano.`);
  } else if (benchBack) {
    asm.push(stBy(`Costados: une cada pata delantera ${refAll(/^Pata delantera$/)} con su pata trasera ${refAll(/^Pata trasera$/)} (la trasera sube más, es la del respaldo) por medio del faldón lateral ${refAll(/^Faldón lateral$/)} arriba y el travesaño lateral ${refAll(/^Travesaño lateral$/)} abajo. Cola y 2 tornillos 5×80 por unión, con piloto. Haz los dos costados iguales.`, nm(/^(Pata delantera|Pata trasera|Faldón lateral|Travesaño lateral)$/)));
    asm.push(stBy(`Une los dos costados con los faldones ${refAll(/^Faldón$/)} de adelante y de atrás, bajo la línea del asiento. Mide las diagonales: deben ser iguales para que no se tuerza.`, nm(/^Faldón$/)));
    asm.push(stBy(`Pon los tablones del asiento ${refAll(/^Tablón de asiento$/)} sobre los faldones, parejos y con unos 10 mm entre ellos para que escurra el agua, con ~4 cm de vuelo a los lados. Atorníllalos de a 2 tornillos por apoyo.`, nm(/^Tablón de asiento$/)));
    asm.push(stBy(`Respaldo: atornilla las tablas ${refAll(/^Tabla de respaldo$/)} a las patas traseras, una sobre otra con el espacio del modelo, con tornillos 4×50.`, nm(/^Tabla de respaldo$/)));
  } else if (benchX) {
    asm.push(`Antes de armar: las patas en X ${refAll(/^Pata en X$/)} se cortan en ángulo arriba y abajo (el plano indica el ángulo) para que apoyen planas en el piso y bajo los tablones. Corta una, comprueba que apoya bien y úsala de plantilla para las otras tres.`);
    asm.push(stBy(`Cada X: pon una pata por fuera del travesaño de la tapa ${refAll(/^Travesaño de tapa$/)} y la otra por dentro. En el cruce, intercala el taco separador ${refAll(/^Taco separador$/)} entre las dos patas y atraviesa todo con un perno coche 8×140 con tuerca y golilla. Repite en el otro extremo.`, nm(/^(Pata en X|Taco separador)$/)));
    asm.push(stBy(`Une cada X al travesaño de la tapa: perno coche arriba (atraviesa pata y travesaño) y un tornillo 6×120 por pata. Revisa que las dos X queden paralelas y a la misma distancia.`, nm(/^Travesaño de tapa$/)));
    asm.push(stBy(`Une las dos X con el travesaño bajo ${refAll(/^Travesaño bajo$/)}: va a ras de los tacos, atornillado a las patas interiores. Sin él, la banca se ladea.`, nm(/^Travesaño bajo$/)));
    asm.push(stBy(`Tablones del asiento ${refAll(/^Tablón de asiento$/)}: sobre los travesaños de tapa, con unos 10 mm entre sí y vuelo parejo a los lados; 2 tornillos 5×80 por apoyo.`, nm(/^Tablón de asiento$/)));
  } else if (benchBoard) {
    asm.push(stBy(`Costados ${refAll(/^Costado$/)}: marca la muesca en V de abajo (en el plano), córtala con la caladora y lija el borde. Los dos costados son iguales.`, nm(/^Costado$/)));
    asm.push(stBy(`Une los dos costados con los faldones ${refAll(/^Faldón$/)} adelante y atrás, bajo la tapa: tarugos con cola y tornillos 4×40 por el costado. Verifica la escuadra con las diagonales.`, nm(/^Faldón$/)));
    asm.push(stBy(`Primera capa de la tapa ${refAll(/^Tapa$/)}: apóyala sobre los costados y faldones y atorníllala desde abajo, centrada.`, (q) => q.name === 'Tapa' && q.min[1] === Math.min(...model.parts.filter((x) => x.name === 'Tapa').map((x) => x.min[1]))));
    asm.push(stBy(`Segunda capa: pega con cola fría toda la cara, ponla encima haciendo coincidir los cantos y atorníllala desde abajo. Déjala con peso hasta que seque.`, nm(/^Tapa$/)));
  } else if (sofaBeams) {
    asm.push(stBy(`Costados: une cada poste delantero ${refAll(/^Poste delantero$/)} con su poste trasero ${refAll(/^Poste trasero$/)} por medio del brazo ${refAll(/^Brazo$/)} arriba y de los listones de costado ${refAll(/^Listón de costado$/)} entre ambos (uno por nivel, parejos). Cola y 2 tornillos 5×80 por unión, con piloto. Hazlos iguales.`, nm(/^(Poste delantero|Poste trasero|Brazo|Listón de costado)$/)));
    asm.push(stBy(`Une los dos costados con los travesaños del asiento ${refAll(/^Travesaño del asiento$/)}: van por dentro, a la altura del asiento, atornillados a los postes. Mide las diagonales para escuadrar.`, nm(/^Travesaño del asiento$/)));
    asm.push(stBy(`Asiento: pon los listones ${refAll(/^Listón de asiento$/)} sobre los travesaños, con ~10 mm entre ellos, y atorníllalos (2 tornillos por apoyo).`, nm(/^Listón de asiento$/)));
    asm.push(stBy(`Respaldo: atornilla los listones ${refAll(/^Listón de respaldo$/)} a los postes traseros, uno sobre otro con el espacio del modelo.`, nm(/^Listón de respaldo$/)));
    if (fx('cushion')) asm.push(st(`Pon los cojines de asiento y de respaldo (se mandan a hacer a la medida del plano, en tela para exterior). Los de respaldo se apoyan contra los listones, sin fijarlos.`, [], 'all'));
  } else if (sofaBoard) {
    asm.push(stBy(`Costados ${refAll(/^Costado$/)}: son los dos laterales con la forma del brazo. Lija los cantos y revisa que sean iguales.`, nm(/^Costado$/)));
    asm.push(stBy(`Une la base del asiento ${refAll(/^Base del asiento$/)} entre los costados con tarugos, cola y tornillos (4×50 cada ~15 cm). Verifica la escuadra con las diagonales.`, nm(/^Base del asiento$/)));
    asm.push(stBy(`Pon el frente ${refAll(/^Frente$/)} y el apoyo central ${refAll(/^Apoyo central$/)}: dan rigidez y evitan que la base se hunda en el medio.`, nm(/^(Frente|Apoyo central)$/)));
    asm.push(stBy(`Fija el respaldo ${refAll(/^Respaldo$/)} a los costados y a la base por atrás, con cola y tornillos cada ~15 cm.`, nm(/^Respaldo$/)));
    if (fx('cushion')) asm.push(st(`Pon los cojines (se mandan a hacer a la medida del plano). Se apoyan sobre la base y contra el respaldo, sin fijarlos.`, [], 'all'));
  } else if (tableSlats) {
    asm.push(stBy(`Costados: une dos patas ${refAll(/^Pata$/)} con el faldón lateral ${refAll(/^Faldón lateral$/)} arriba, por dentro, con cola y 2 tornillos 5×80 por unión (con piloto). Haz los dos costados iguales.`, (q) => /^(Pata|Faldón lateral)$/.test(q.name)));
    asm.push(stBy(`Une los costados con los faldones ${refAll(/^Faldón$/)} de adelante y atrás. Mide las diagonales: deben ser iguales.`, nm(/^Faldón$/)));
    if (has('Travesaño de repisa')) asm.push(stBy(`Repisa baja: atornilla los travesaños ${refAll(/^Travesaño de repisa$/)} a las patas, adelante y atrás, y apoya encima los listones ${refAll(/^Listón de repisa$/)} con unos 10 mm entre ellos.`, nm(/^(Travesaño de repisa|Listón de repisa)$/)));
    asm.push(stBy(`Tapa de listones ${refAll(/^Listón de tapa$/)}: ponlos sobre los faldones, parejos y con unos 8 mm de separación (usa un taco de 8 mm). Atorníllalos con 2 tornillos 4×40 por apoyo. Estilo pallet: lija bien los cantos.`, nm(/^Listón de tapa$/)));
  } else if (muralPanel) {
    asm.push(stBy(`Pon el tablero ${refAll(/^Tablero de herramientas$/)} acostado sobre el piso, con la cara de adelante hacia arriba. Marca con huincha y lápiz la línea de cada listón francés, con la separación del plano, y comprueba con la escuadra que queden paralelas.`, nm(/^Tablero de herramientas$/)));
    asm.push(`Corta los listones franceses ${refAll(/^Listón francés$/)} a lo largo con la sierra inclinada a 45°: así cada tira da dos mitades, una para el tablero (bisel hacia arriba y hacia el tablero) y otra para el soporte que se cuelga encima.`);
    asm.push(stBy(`Atornilla y pega los listones al tablero, siguiendo las marcas: bisel hacia arriba y hacia el tablero, un tornillo 4×35 cada ~25 cm. Revisa con un soporte de prueba que encaje justo.`, nm(/^Listón francés$/)));
    asm.push(`Instalación en la muralla: marca en la pared el borde de abajo a la altura indicada, nivela con el nivel de burbuja y ubica pilares o tabiques con un detector. Haz los agujeros, pon los tarugos y atornilla el tablero por los costados y al centro, sin forzarlo.`);
  } else if (chair) {
    asm.push(st(`Arma los dos costados: une cada ${ref('Pata delantera')} con su ${ref('Pata trasera')} mediante los ${ref('Travesaño lateral')} y el ${ref('Faldón lateral')}, con tarugos encolados. Verifica la escuadra con la escuadra de carpintero.`, [/^Pata/, 'Travesaño lateral', 'Faldón lateral']));
    asm.push(st(`Une los dos costados con el ${ref('Faldón')} y el ${ref('Travesaño inferior')}. Mide las diagonales: deben ser iguales.`, ['Faldón', 'Travesaño inferior']));
    asm.push(st(`Atornilla el ${ref('Asiento')} sobre los faldones desde abajo, centrado, y fija la ${ref('Tabla de respaldo')} a las patas traseras a la altura del plano.`, ['Asiento', 'Tabla de respaldo']));
    asm.push(`Comprueba que no cojea: las cuatro patas deben apoyar a la vez; si no, rebaja la más larga con lija.`);
  } else if (deskPanels) {
    asm.push(st(`Si el escritorio lleva cajonera: arma primero su caja (${ref('Lateral')}, ${ref('Base de cajonera')} y ${ref('Trasera de cajonera')}) con confirmat y verifica la escuadra con las diagonales.`, ['Lateral', 'Base de cajonera', 'Trasera de cajonera']));
    asm.push(st(`Coloca los ${ref('Lateral')} de pie, a la separación del plano, y une el ${ref('Panel trasero')} entre ellos si el diseño lo lleva.`, ['Lateral', 'Panel trasero']));
    asm.push(st(`Pon la ${ref('Tapa')} con la cara bonita hacia abajo, apoya encima el conjunto de laterales y fíjalo con confirmat/escuadras desde adentro; la tapa debe sobresalir parejo por los costados.`, [/^Tapa/]));
    asm.push(`Da vuelta el escritorio entre dos personas (o apoyado en un lateral) y verifica que quede a plomo.`);
  } else if (drawerTable) {
    asm.push(stBy(`Cajonera (estructura de los cajones): une los laterales ${refAll(/^Lateral de cajones$/)}, la trasera ${refAll(/^Trasera de cajones$/)}, el travesaño frontal ${refAll(/^Travesaño frontal$/)} y el trasero ${refAll(/^Travesaño trasero de cajones$/)}${has('Divisor de cajones') ? `, y el divisor ${refAll(/^Divisor de cajones$/)}` : ''}. Verifica la escuadra con las diagonales antes de apretar.`, nm(/^(Lateral de cajones|Trasera de cajones|Travesaño frontal|Travesaño trasero de cajones|Divisor de cajones)$/)));
    asm.push(stBy(`Patas ${refAll(/^Pata$/)}: fíjalas a los costados y a las esquinas de la estructura con tarugos, cola y tornillos. Revisa que queden a plomo.`, nm(/^Pata$/)));
    if (has('Listón del marco de repisa')) asm.push(stBy(`Repisa baja: atornilla el marco ${refAll(/^Listón del marco de repisa$/)} a las patas y apoya encima los listones ${refAll(/^Listón de repisa$/)} con unos 8 mm entre ellos.`, nm(/^(Listón del marco de repisa|Listón de repisa)$/)));
    asm.push(stBy(`Tapa ${refAll(/^Tapa$/)}: dala vuelta con la cara bonita hacia abajo, apoya encima la estructura centrada y fíjala desde adentro con escuadras y tornillos 4×16 (sin atravesarla).`, nm(/^Tapa$/)));
  } else if (frameTable) {
    asm.push(st(`Arma los dos marcos laterales: une cada ${ref(/^Faldón (corto|lateral)$/)} a dos patas con tarugos encolados y tornillo 4×50 mm; verifica que queden en escuadra.`, [/^Pata/, /^Faldón (corto|lateral)$/]));
    asm.push(st(`Une los marcos con los ${ref(/^Faldón (largo)$/)} formando la estructura; si hay ${ref('Travesaño central')}, agrégalos ahora. Mide las diagonales para comprobar que está en escuadra.`, [/^Faldón largo$/, 'Travesaño central']));
    if (has('Listón del marco de repisa')) asm.push(st(`Fija el marco de la repisa inferior (${ref('Listón del marco de repisa')}) en los topes cuadrados de las patas y atornilla la ${ref('Repisa inferior')} desde abajo al marco.`, [/^Listón del marco/, 'Repisa inferior']));
    if (has('Panel trasero')) asm.push(st(`Atornilla el ${ref('Panel trasero')} a los faldones traseros por dentro.`, ['Panel trasero']));
    asm.push(st(`Da vuelta la tapa (${ref('Tapa').replace(/^Tapa/, 'tapa')}) con la cara bonita hacia abajo sobre el cartón, apoya la estructura encima centrada y fíjala con las escuadras metálicas y tornillos 4×16 mm.`, [/^Tapa/]));
  } else if (productLegs) {
    asm.push(`Antes de montar las patas, lija la tapa y dale las manos de barniz o aceite por las dos caras: con las patas puestas es mucho más difícil. Déjala secar.`);
    asm.push(st(`Pon la ${ref('Tapa')} con la cara bonita hacia abajo sobre una manta.`, [/^Tapa/]));
    asm.push(st(`Marca la posición de las patas: respeta el retranqueo del plano (cota en la planta). Atornilla las ${hw(/^placa de montaje/i)?.qty || 4} placas de montaje bajo la tapa, con tornillos 4×16 mm sin atravesarla.`, [/^Tapa/]));
    asm.push(st(`Enrosca cada pata cónica en su placa (traen un tornillo o inserto roscado). Apriétalas a mano y gira hasta que no hagan juego; si se sueltan, agrega un poco de cola o fijador.`, [], 'legs'));
    asm.push(`Da vuelta el mueble entre dos personas, sin arrastrarlo, y apóyalo sobre el piso. Comprueba que no cojea: las cuatro patas deben apoyar a la vez. Si una queda corta, regúlala con un nivelador o un fieltro bajo la pata.`);
    asm.push(`Empuja suavemente por un costado y por una esquina: no debe oscilar. Si se mueve, aprieta las placas de montaje o agrega una pata o placa intermedia.`);
  } else if (steel) {
    asm.push(`Marco de acero: lo normal es mandarlo a hacer a un taller con las cotas del plano (Planos → vistas). Pide tubo cuadrado según la ficha técnica, soldado a escuadra, con las patas al largo indicado y ya pintado (negro mate) para no hacerlo tú.`);
    asm.push(st(`Revisa el marco al recibirlo: apóyalo sobre una superficie plana, comprueba que no cojea (las cuatro patas apoyan a la vez) y mide las diagonales: deben ser iguales. Si hay una pata más corta, no la fuerces: devuélvelo al taller.`, [], 'legs'));
    asm.push(`Pasa los rieles superiores por los agujeros de fijación del marco: comprueba que están a la distancia de las escuadras o tornillos que vas a usar. Si no vienen, taladra el acero con broca para metal de 5 mm, con aceite de corte.`);
    asm.push(st(`Da vuelta la tapa con la cara bonita hacia abajo, apoya el marco encima y fíjalo con las placas y tornillos 4×16 mm desde los rieles superiores.`, [/^Tapa/]));
  } else if (metalLegs || woodLegs) {
    asm.push(`Une las partes principales según el modelo 3D (revisa cada letra del Despiece) con tarugos, cola y tornillos.`);
  } else {
    asm.push(`Une las piezas según el modelo 3D con tarugos, cola y tornillos; verifica la escuadra con las diagonales.`);
  }
    add('Armado de la estructura', asm);

  // ---- 4. base / patas ----
  const baseSteps = [];
  if (carcass && !zocalo) {
    if (productLegs) baseSteps.push(st(`Atornilla las ${hw(/^placa de montaje/i)?.qty || 4} placas de montaje bajo la base inferior (a ~25 mm de los bordes) y enrosca las patas cónicas. Son un producto listo de altura fija: no se cortan ni se ajustan.`, [], 'legs'));
    else if (woodLegs || metalLegs) baseSteps.push(st(`Ubica las patas a ~25 mm de los bordes de la base y atornilla con 2 tornillos 5×50 mm cada una, más una escuadra de refuerzo.${model.fixtures.some((f) => f.rot) ? ' En patas inclinadas, respeta el ángulo del plano.' : ''}`, [], 'legs'));
    if (casters) baseSteps.push(`Atornilla las placas de las ruedas con tornillos 5×30 mm. Pon las dos ruedas con freno delante.`);
  }
  add('Base y patas', baseSteps);

  // ---- 5. cajones ----
  if (drawers) {
    const nSl = hw(/^corredera/i)?.qty || 0;
    // detalle ampliado de UN cajón, con sus piezas separadas y rotuladas
    const f0 = model.parts.find((q) => q.name === 'Frente de cajón');
    const unit = f0 ? model.parts.filter((q) => /de cajón$/.test(q.name) && q.center[1] >= f0.min[1] - 5 && q.center[1] <= f0.min[1] + f0.size[1] + 5 && Math.abs(q.center[0] - (f0.min[0] + f0.size[0] / 2)) <= f0.size[0] / 2 + 40).map((q) => q.id) : [];
    const unitStage = unit.length ? { show: unit, hl: [], fx: 'none', labels: unit.map((id) => [id, labelOfId.get(id)]).filter((x) => x[1]), explode: 1.8, frame: 'subset' } : undefined;
    add('Cajones', [
      { t: `Arma cada cajón: une los costados de cajón ${refAll(/^Costado de cajón/)}, el trasero ${refAll(/^Trasero de cajón/)} y el frente ${refAll(/^Frente de cajón/)} con confirmat, y desliza el fondo ${refAll(/^Fondo de cajón/)} en la caja antes de cerrar (o fíjalo por debajo). Verifica la escuadra.`, stage: unitStage },
      st(`Coloca los cajones armados en el mueble: cada letra con “×n” indica cuántos hay iguales. Más abajo se fijan las correderas.`, [/^Costado de cajón/, /^Trasero de cajón/, /^Frente de cajón/, /^Fondo de cajón/], 'all'),
      `Atornilla las correderas telescópicas (${nSl ? `${nSl} pares` : 'una por lado'}) al costado de cada cajón y al interior del mueble, a la misma altura en ambos lados, usando un tope o plantilla del mismo alto.`,
      `Instala el frente: apóyalo con cinta doble faz, comprueba holguras de 2–3 mm, y atornilla desde dentro con tornillos 4×30 mm.`,
    ]);
  }

  // ---- 6. puertas ----
  if (doors) {
    add('Puertas y tiradores', [
      st(`Fija las placas de bisagra al lateral/divisor a ~37 mm del borde frontal, alineadas con las cazoletas. Enclava la puerta, ajusta profundidad, altura y holgura con los tornillos de las bisagras (holgura pareja de ~3 mm).`, ['Puerta']),
      handles ? st(`Atornilla los tiradores en los agujeros marcados. Usa tornillos de largo adecuado al espesor de la puerta (tiradores de barra: 2 por puerta).`, [], 'all') : null,
    ]);
  } else if (handles) {
    add('Tiradores', [`Atornilla los tiradores en los agujeros marcados en los frentes.`]);
  }

  // ---- 7. cierre ----
  const fin = [
    { t: `Pon el mueble en su lugar, nivela con un nivel de burbuja y ajusta los niveladores o calza la pata más corta.${doors || drawers ? ' Revisa que ninguna puerta o cajón roce.' : ''}`, stage: { show: model.parts.map((q) => q.id), hl: [], fx: 'all', labels: [] } },
    antiTip ? `Fija el mueble a la muralla con el kit anti-vuelco (escuadra + tarugo): es alto y angosto, y es obligatorio si hay niños en casa.` : null,
    productLegs && has('Tapa') && !carcass ? `Prueba la estabilidad empujando suavemente por un costado: si oscila, aprieta las placas o refuerza con otra pata/placa intermedia.` : null,
    shop.edging.length ? `Limpia el polvo y los restos de cola con un paño húmedo. Las superficies de melamina se limpian con paño suave; evita solventes en los cantos.` : `Limpia el polvo y los restos de cola con un paño húmedo.${model.outdoor ? ' Revisa el protector una vez por temporada.' : ' Pasa un barniz al agua o aceite si va a quedar donde se riega o salpica.'}`,
    `Comprueba una vez más los tornillos tras la primera semana de uso y reapriétalos si hace falta.`,
  ];
  add('Terminación e instalación', fin);

  let n = 1;
  S.forEach((s) => { s.start = n; s.steps.forEach((q, i) => { q.id = `${s.title}#${i}`; }); n += s.steps.length; });
  return { sections: S, stepCount: n - 1 };
}
