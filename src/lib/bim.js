import { materialOf } from './materials.js';
import { SITE_URL } from './print.js';

/**
 * Exportación BIM: el mueble como sólidos simples (cajas y cilindros) con su sistema de ejes,
 * para escribir un IFC (Revit, ArchiCAD…) o un script que crea una familia nativa de Revit.
 * Ejes de salida (mm): X = ancho, Y = profundidad (el frente mira hacia −Y), Z = alto. Origen: centro de la planta, en el piso.
 */
const FIX = {
  handle: ['Metal (tirador)', '#aeb3ba'],
  metalLeg: ['Acero negro', '#2f3237'],
  vise: ['Acero pintado (prensa)', '#3d5a73'],
  caster: ['Rueda', '#3a3d42'],
  productLeg: ['Madera (pata lista)', '#b98a55'],
  cushion: ['Tela (cojín)', '#3b3f45'],
};

// Apariencia en Revit: palabras para buscar un material de la biblioteca de Autodesk (inglés y español)
const LOOKS = {
  roble: ['Roble', '#c49a6c', ['oak', 'roble']],
  nogal: ['Nogal', '#6b4a32', ['walnut', 'nogal']],
  pino: ['Pino', '#e2c08b', ['pine', 'pino']],
  terciado: ['Terciado', '#dcb67c', ['plywood', 'contrachapado', 'birch', 'abedul']],
  acanalado: ['Roble acanalado', '#b8916a', ['oak', 'roble']],
  blanco: ['Blanco mate', '#f2f2f0', ['white', 'blanco']],
  negro: ['Negro mate', '#2a2a2a', ['black', 'negro']],
  cemento: ['Cemento', '#9b9ea1', ['concrete', 'hormig']],
  marmol: ['Mármol', '#f1f1ef', ['marble', 'm\u00e1rmol', 'marmol']],
};
const keysFor = (mat) => {
  const m = mat.toLowerCase();
  if (m.includes('melamina')) return ['maple', 'arce', 'birch', 'abedul', 'oak', 'roble'];
  if (m.includes('mdf')) return ['mdf', 'medium density', 'particle', 'aglomerado', 'maple', 'arce'];
  if (m.includes('terciado')) return ['plywood', 'contrachapado', 'birch', 'abedul'];
  if (m.includes('pino')) return ['pine', 'pino'];
  if (m.includes('pata lista') || m.includes('madera')) return ['beech', 'haya', 'oak', 'roble'];
  if (m.includes('acero') || m.includes('metal')) return m.includes('negro') ? ['black', 'negro', 'steel', 'acero'] : ['stainless', 'inoxidable', 'satin', 'steel', 'acero'];
  if (m.includes('rueda')) return ['rubber', 'caucho', 'plastic', 'pl\u00e1stico'];
  return [];
};
/** Subcategoría de Revit según la pieza. */
const groupOf = (name, kind, fx) => {
  if (fx === 'cushion') return 'Cojines';
  if (fx) return fx === 'handle' || fx === 'vise' ? 'Herrajes' : fx === 'metalLeg' && kind === 'tube' ? 'Estructura metálica' : 'Patas';
  if (/^Pata/.test(name)) return 'Patas';
  if (/^Puerta|^Frente de cajón/.test(name)) return 'Frentes';
  if (/de cajón$/.test(name)) return 'Cajones';
  if (/^Trasera|^Panel trasero|^Travesaño trasero/.test(name)) return 'Trasera';
  if (kind === 'linear' && !/^Tapa/.test(name)) return 'Marco de madera';
  return 'Cuerpo';
};

const rotM = (rot) => {
  const [a, b, c] = rot;
  const Rx = [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
  const Ry = [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]];
  const Rz = [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  return mul(mul(Rx, Ry), Rz);
};
const r4 = (v) => Math.round(v * 1e4) / 1e4;

/** Lista de sólidos: { name, letter, mat, color, k: 'box'|'cyl', o, x, z, dx, dy, r, h } (o = centro de la base; z = dirección de extrusión). */
export function solidsOf(model, letterOf = new Map(), looks = new Map()) {
  const { min, max } = model.bbox;
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const P = (v) => [r4(v[0] - cx), r4(cz - v[2]), r4(v[1])]; // punto modelo → salida
  const M = (v) => [r4(v[0]), r4(-v[2]), r4(v[1])]; // dirección modelo → salida
  const out = [];
  const add = (o, name, mat, color, round, letter = '', group = 'Cuerpo') => {
    const R = o.rot ? rotM(o.rot) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const col = (j) => [R[0][j], R[1][j], R[2][j]];
    const ex = col(0);
    const ey = col(1);
    const [sx, sy, sz] = o.size;
    const c = o.min.map((m, i) => m + o.size[i] / 2);
    const base = c.map((v, i) => v - (ey[i] * sy) / 2);
    const s = { name, letter, mat, color, group, keys: keysFor(mat), o: P(base), x: M(ex), z: M(ey), h: r4(sy) };
    if (round) Object.assign(s, { k: 'cyl', r: r4(sx / 2) });
    else Object.assign(s, { k: 'box', dx: r4(sx), dy: r4(sz) });
    out.push(s);
  };
  model.parts.forEach((p0) => {
    let p = p0;
    if (p0.skew) { // pata con cortes horizontales: se exporta como el listón girado equivalente
      const [, h, span] = p0.size;
      const dz = span - p0.skew.wz;
      const a = Math.atan(dz / h) * (p0.skew.dir > 0 ? -1 : 1);
      const L = Math.hypot(h, dz);
      const c = p0.min.map((m, i) => m + p0.size[i] / 2);
      p = { ...p0, min: [c[0] - p0.size[0] / 2, c[1] - L / 2, c[2] - 47.5], size: [p0.size[0], L, 95], rot: [a, 0, 0] };
    }
    const m = materialOf(p.mat);
    const lk = looks.get(p.id);
    const tex = lk && LOOKS[lk.texture];
    // con color o textura elegidos en la app, la pieza lleva un material propio ("Melamina 18 mm - Roble")
    const matName = tex ? `${m.name} - ${tex[0]}` : lk && lk.color ? `${m.name} - ${lk.color}` : m.name;
    const color = (lk && lk.color) || (tex && tex[1]) || m.color;
    add(p, p.name, matName, color, p.shape === 'disc' || p.shape === 'round' || p.shape === 'taperRound', letterOf.get(p.id) || '', groupOf(p.name, p.kind));
    if (tex) out[out.length - 1].keys = tex[2];
  });
  model.fixtures.filter((f) => f.kind !== 'wall').forEach((f) => {
    const [name, color] = FIX[f.kind] || ['Herraje', '#8f979f'];
    add(f, f.kind === 'handle' ? 'Tirador' : f.kind === 'caster' ? 'Rueda' : f.kind === 'cushion' ? 'Cojín' : f.kind === 'vise' ? 'Prensa de banco' : 'Pata', name, color, f.kind === 'productLeg' && f.shape !== 'taperBox', '', groupOf('', f.tube ? 'tube' : '', f.kind));
  });
  return out;
}

// ---------------------------------------------------------------- IFC 2x3 (texto STEP)
const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function guid() {
  const b = new Uint8Array(16);
  (globalThis.crypto || { getRandomValues: (a) => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  let s = '';
  for (let i = 0; i < 22; i++) { s = B64[Number(n & 63n)] + s; n >>= 6n; }
  return s;
}
const str = (t) => `'${String(t).replace(/'/g, "''").replace(/\\/g, '\\\\').replace(/[^\x20-\x7e]/g, (c) => `\\X2\\${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}\\X0\\`)}'`;
const num = (v) => { const s = String(r4(v)); return /[.eE]/.test(s) ? s : `${s}.`; };
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export function toIfc(model, info) {
  const L = [];
  let id = 0;
  const e = (txt) => { id++; L.push(`#${id}=${txt};`); return `#${id}`; };
  const pt = (p) => e(`IFCCARTESIANPOINT((${p.map(num).join(',')}))`);
  const dir = (d) => e(`IFCDIRECTION((${d.map(num).join(',')}))`);
  const now = Math.floor(Date.now() / 1000);

  const person = e(`IFCPERSON($,$,${str('MOBILABs')},$,$,$,$,$)`);
  const org = e(`IFCORGANIZATION($,${str('MOBILABs')},${str(SITE_URL)},$,$)`);
  const po = e(`IFCPERSONANDORGANIZATION(${person},${org},$)`);
  const appl = e(`IFCAPPLICATION(${org},'1.0',${str('MOBILABs')},'MOBILABS')`);
  const oh = e(`IFCOWNERHISTORY(${po},${appl},$,.ADDED.,$,$,$,${now})`);
  const units = [
    e('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), e('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'),
    e('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'), e('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)'),
  ];
  const ua = e(`IFCUNITASSIGNMENT((${units.join(',')}))`);
  const origin = pt([0, 0, 0]);
  const dz = dir([0, 0, 1]);
  const dx = dir([1, 0, 0]);
  const wcs = e(`IFCAXIS2PLACEMENT3D(${origin},${dz},${dx})`);
  const ctx = e(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${wcs},$)`);
  const project = e(`IFCPROJECT('${guid()}',${oh},${str('MOBILABs')},${str(info.title)},$,$,$,(${ctx}),${ua})`);
  const lpSite = e(`IFCLOCALPLACEMENT($,${wcs})`);
  const site = e(`IFCSITE('${guid()}',${oh},${str('Sitio')},$,$,${lpSite},$,$,.ELEMENT.,$,$,$,$,$)`);
  const lpB = e(`IFCLOCALPLACEMENT(${lpSite},${wcs})`);
  const bld = e(`IFCBUILDING('${guid()}',${oh},${str('Edificio')},$,$,${lpB},$,$,.ELEMENT.,$,$,$)`);
  const lpS = e(`IFCLOCALPLACEMENT(${lpB},${wcs})`);
  const storey = e(`IFCBUILDINGSTOREY('${guid()}',${oh},${str('Nivel 1')},$,$,${lpS},$,$,.ELEMENT.,0.)`);
  e(`IFCRELAGGREGATES('${guid()}',${oh},$,$,${project},(${site}))`);
  e(`IFCRELAGGREGATES('${guid()}',${oh},$,$,${site},(${bld}))`);
  e(`IFCRELAGGREGATES('${guid()}',${oh},$,$,${bld},(${storey}))`);

  // estilos (un color por material)
  const styles = new Map();
  const styleOf = (mat, color) => {
    if (!styles.has(mat)) {
      const [r, g, b] = hex2rgb(color);
      const c = e(`IFCCOLOURRGB($,${num(r)},${num(g)},${num(b)})`);
      const rend = e(`IFCSURFACESTYLERENDERING(${c},0.,$,$,$,$,$,$,.NOTDEFINED.)`);
      const ss = e(`IFCSURFACESTYLE(${str(mat)},.BOTH.,(${rend}))`);
      styles.set(mat, e(`IFCPRESENTATIONSTYLEASSIGNMENT((${ss}))`));
    }
    return styles.get(mat);
  };
  const p2 = e(`IFCAXIS2PLACEMENT2D(${e('IFCCARTESIANPOINT((0.,0.))')},$)`);
  const solids = info.solids.map((s) => {
    const prof = s.k === 'box'
      ? e(`IFCRECTANGLEPROFILEDEF(.AREA.,${str(s.name)},${p2},${num(Math.max(s.dx, 0.1))},${num(Math.max(s.dy, 0.1))})`)
      : e(`IFCCIRCLEPROFILEDEF(.AREA.,${str(s.name)},${p2},${num(Math.max(s.r, 0.1))})`);
    const pos = e(`IFCAXIS2PLACEMENT3D(${pt(s.o)},${dir(s.z)},${dir(s.x)})`);
    const so = e(`IFCEXTRUDEDAREASOLID(${prof},${pos},${dz},${num(Math.max(s.h, 0.1))})`);
    e(`IFCSTYLEDITEM(${so},(${styleOf(s.mat, s.color)}),$)`);
    return so;
  });
  const rep = e(`IFCSHAPEREPRESENTATION(${ctx},'Body','SweptSolid',(${solids.join(',')}))`);
  const pds = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
  const lpE = e(`IFCLOCALPLACEMENT(${lpS},${wcs})`);
  const el = e(`IFCFURNISHINGELEMENT('${guid()}',${oh},${str(info.title)},${str(info.desc)},${str(info.typeName)},${lpE},${pds},$)`);
  e(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid()}',${oh},$,$,(${el}),${storey})`);

  // propiedades
  const prop = (n, v) => e(`IFCPROPERTYSINGLEVALUE(${str(n)},$,${v},$)`);
  const props = [
    prop('Tipo de mueble', `IFCLABEL(${str(info.typeName)})`),
    prop('Ancho', `IFCPOSITIVELENGTHMEASURE(${num(info.dims[0])})`),
    prop('Alto', `IFCPOSITIVELENGTHMEASURE(${num(info.dims[1])})`),
    prop('Fondo', `IFCPOSITIVELENGTHMEASURE(${num(info.dims[2])})`),
    prop('Material principal', `IFCLABEL(${str(info.mainMat)})`),
    prop('Piezas cortadas', `IFCINTEGER(${model.parts.length})`),
    prop('Costo aproximado (CLP)', `IFCREAL(${num(info.cost)})`),
    prop('Despiece', `IFCTEXT(${str(info.cutText)})`),
    prop('Generado con', `IFCLABEL(${str(SITE_URL)})`),
  ];
  const pset = e(`IFCPROPERTYSET('${guid()}',${oh},${str('MOBILABs')},$,(${props.join(',')}))`);
  e(`IFCRELDEFINESBYPROPERTIES('${guid()}',${oh},$,$,(${el}),${pset})`);
  const mats = [...new Set(info.solids.map((s) => s.mat))].map((m) => e(`IFCMATERIAL(${str(m)})`));
  const ml = e(`IFCMATERIALLIST((${mats.join(',')}))`);
  e(`IFCRELASSOCIATESMATERIAL('${guid()}',${oh},$,$,(${el}),${ml})`);

  const stamp = new Date().toISOString().slice(0, 19);
  return [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');",
    `FILE_NAME(${str(`${info.fileBase}.ifc`)},'${stamp}',(${str('MOBILABs')}),(${str('MOBILABs')}),'MOBILABs','MOBILABs','');`,
    "FILE_SCHEMA(('IFC2X3'));",
    'ENDSEC;',
    'DATA;',
    ...L,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------- familia de Revit (script Python para pyRevit / RevitPythonShell / Dynamo)
export function toRevitPy(model, info) {
  const materials = {};
  info.solids.forEach((s) => { materials[s.mat] = { c: s.color, k: s.keys || [] }; });
  const data = {
    name: info.fileBase, title: info.title, typeName: info.typeName, dims: info.dims, cost: info.cost,
    mainMat: info.mainMat, cutText: info.cutText, site: SITE_URL, materials,
    solids: info.solids.map((s) => ({ n: s.letter ? `${s.letter} ${s.name}` : s.name, m: s.mat, g: s.group, k: s.k, o: s.o, x: s.x, z: s.z, h: s.h, dx: s.dx, dy: s.dy, r: s.r })),
  };
  // JSON solo en ASCII (los acentos van como \\uXXXX) para que funcione igual en IronPython y CPython
  const json = JSON.stringify(data).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).replace(/'''/g, "\\u0027\\u0027\\u0027");
  return `# -*- coding: utf-8 -*-
# =====================================================================================
#  MOBILABs -> familia de Revit (.rfa)        ${SITE_URL}
#  Mueble: ${info.title.replace(/[^\x20-\x7e]/g, '?')}
#
#  Cómo usarlo (Revit 2019 o superior):
#   * pyRevit o RevitPythonShell: ejecuta este archivo con un proyecto abierto.
#   * Dynamo: crea un nodo "Python Script", pega TODO este texto y ejecuta.
#  Crea una familia nueva de Mobiliario (plantilla métrica de tu Revit), con cada pieza como
#  extrusión sólida, su material (con apariencia de madera/metal de la biblioteca de Autodesk)
#  y su subcategoría (Cuerpo, Frentes, Cajones, Trasera, Patas, Marco de madera, Herrajes),
#  la guarda en Documentos\\MOBILABs\\<nombre>.rfa y la carga en el proyecto abierto.
# =====================================================================================
import clr, os, glob, json, math
clr.AddReference('RevitAPI')
from Autodesk.Revit.DB import *

DATA = json.loads(r'''${json}''')

try:
    uiapp = __revit__                       # pyRevit / RevitPythonShell
    DYNAMO = False
except NameError:                           # Dynamo
    clr.AddReference('RevitServices')
    from RevitServices.Persistence import DocumentManager
    from RevitServices.Transactions import TransactionManager
    uiapp = DocumentManager.Instance.CurrentUIApplication
    DYNAMO = True
    TransactionManager.Instance.ForceCloseTransaction()
app = uiapp.Application
doc = uiapp.ActiveUIDocument.Document if uiapp.ActiveUIDocument else None
MM = 1.0 / 304.8                            # mm -> pies (unidad interna de Revit)

def find_template():
    roots = []
    try:
        roots.append(app.FamilyTemplatePath)
    except Exception:
        pass
    roots += glob.glob(r'C:\\ProgramData\\Autodesk\\RVT *\\Family Templates\\*')
    files = []
    for r in roots:
        if r and os.path.isdir(r):
            files += glob.glob(os.path.join(r, '*.rft')) + glob.glob(os.path.join(r, '*', '*.rft'))
    low = [(f, os.path.basename(f).lower()) for f in files]
    for keys in (('furniture', 'mobiliario', 'mobilier', 'mobili'), ('generic model', 'modelo gen', 'mod\\xe8le g')):
        hits = [f for f, n in low if any(k in n for k in keys)]
        metric = [f for f in hits if 'metric' in f.lower() or 'm\\xe9tric' in f.lower() or 'metri' in f.lower()]
        if metric or hits:
            return (metric or hits)[0]
    return files[0] if files else None

def v(p):
    return XYZ(p[0] * MM, p[1] * MM, p[2] * MM)

def add_param(fm, name, value, length):
    fp = None
    try:                                     # Revit 2022+
        spec = SpecTypeId.Length if length else SpecTypeId.String.Text
        fp = fm.AddParameter(name, GroupTypeId.Data, spec, False)
    except Exception:
        try:
            fp = fm.AddParameter(name, BuiltInParameterGroup.PG_DATA, ParameterType.Length if length else ParameterType.Text, False)
        except Exception:
            return
    try:
        fm.Set(fp, value * MM if length else value)
    except Exception:
        pass

tpl = find_template()
if not tpl:
    raise Exception('No encontré plantillas de familia (.rft). Revisa Opciones > Ubicaciones de archivo en Revit.')

fam = app.NewFamilyDocument(tpl)
t = Transaction(fam, 'MOBILABs')
t.Start()
# --- biblioteca de apariencias de Autodesk (madera, metal…), si está instalada ---
LIB = []
try:
    for a in app.GetAssets(AssetType.Appearance):
        LIB.append((a, (a.Name or '').lower()))
except Exception:
    pass
def find_asset(keys):
    for k in keys:
        for a, n in LIB:
            if k in n:
                return a
    return None

mats = {}
with_look = 0
for name, info in DATA['materials'].items():
    mid = Material.Create(fam, name)
    m = fam.GetElement(mid)
    h = info['c'].lstrip('#')
    m.Color = Color(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    try:
        m.MaterialClass = 'Madera' if any(w in name.lower() for w in ('melamina', 'mdf', 'terciado', 'pino', 'madera')) else 'Metal' if ('acero' in name.lower() or 'metal' in name.lower()) else 'Otros'
    except Exception:
        pass
    asset = find_asset(info.get('k', []))
    if asset is not None:
        try:
            ae = AppearanceAssetElement.Create(fam, 'MOBILABs ' + name, asset)
            m.AppearanceAssetId = ae.Id
            m.UseRenderAppearanceForShading = False
            with_look += 1
        except Exception as ex:
            print('Sin apariencia para {0}: {1}'.format(name, ex))
    mats[name] = mid

# --- subcategorías (Cuerpo, Frentes, Cajones, Trasera, Patas, Marco de madera, Herrajes…) ---
cat = fam.OwnerFamily.FamilyCategory
subs = {}
def subcat(name):
    if name in subs:
        return subs[name]
    sc = None
    for c in cat.SubCategories:
        if c.Name == name:
            sc = c
    if sc is None:
        try:
            sc = fam.Settings.Categories.NewSubcategory(cat, name)
        except Exception:
            sc = None
    subs[name] = sc
    return sc
made = 0
for s in DATA['solids']:
    try:
        o = v(s['o'])
        xd = XYZ(*s['x']).Normalize()
        zd = XYZ(*s['z']).Normalize()
        yd = zd.CrossProduct(xd).Normalize()
        plane = Plane.CreateByOriginAndBasis(o, xd, yd)
        sp = SketchPlane.Create(fam, plane)
        loop = CurveArray()
        if s['k'] == 'box':
            hx = s['dx'] * MM / 2.0
            hy = s['dy'] * MM / 2.0
            pts = [o.Add(xd.Multiply(a)).Add(yd.Multiply(b)) for a, b in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]
            for i in range(4):
                loop.Append(Line.CreateBound(pts[i], pts[(i + 1) % 4]))
        else:
            r = s['r'] * MM
            loop.Append(Arc.Create(plane, r, 0.0, math.pi))
            loop.Append(Arc.Create(plane, r, math.pi, 2.0 * math.pi))
        prof = CurveArrArray()
        prof.Append(loop)
        ext = fam.FamilyCreate.NewExtrusion(True, prof, sp, s['h'] * MM)
        p = ext.get_Parameter(BuiltInParameter.MATERIAL_ID_PARAM)
        if p and not p.IsReadOnly:
            p.Set(mats[s['m']])
        sc = subcat(s.get('g') or 'Cuerpo')
        if sc is not None:
            ext.Subcategory = sc
            if sc.Material is None:
                try:
                    sc.Material = fam.GetElement(mats[s['m']])
                except Exception:
                    pass
        made += 1
    except Exception as ex:
        print('No se pudo crear la pieza {0}: {1}'.format(s['n'], ex))
fm = fam.FamilyManager
if fm.CurrentType is None:
    fm.NewType(DATA['typeName'])
add_param(fm, 'MOBILABs Ancho', DATA['dims'][0], True)
add_param(fm, 'MOBILABs Alto', DATA['dims'][1], True)
add_param(fm, 'MOBILABs Fondo', DATA['dims'][2], True)
add_param(fm, 'MOBILABs Material', DATA['mainMat'], False)
add_param(fm, 'MOBILABs Costo aprox CLP', str(int(round(DATA['cost']))), False)
add_param(fm, 'MOBILABs Despiece', DATA['cutText'], False)
add_param(fm, 'MOBILABs Sitio', DATA['site'], False)
t.Commit()

folder = os.path.join(os.environ.get('USERPROFILE', os.path.expanduser('~')), 'Documents', 'MOBILABs')
if not os.path.isdir(folder):
    os.makedirs(folder)
path = os.path.join(folder, DATA['name'] + '.rfa')
opts = SaveAsOptions()
opts.OverwriteExistingFile = True
fam.SaveAs(path, opts)
loaded = False
if doc is not None and not doc.IsFamilyDocument:
    try:
        fam.LoadFamily(doc)
        loaded = True
    except Exception as ex:
        print('La familia quedó guardada, pero no se pudo cargar en el proyecto: {0}'.format(ex))
fam.Close(False)
msg = u'Familia creada con {0} piezas en {1} subcategor\u00edas ({2} materiales con apariencia de la biblioteca): {3}{4}'.format(made, len([k for k in subs if subs[k] is not None]), with_look, path, u' (cargada en el proyecto)' if loaded else u'')
print(msg)
if DYNAMO:
    OUT = msg
`;
}

// ---------------------------------------------------------------- Collada (.dae) → SketchUp, Blender, Rhino, 3ds Max…
const xml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const idOf = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';

/** Triángulos (caras hacia afuera) de un sólido en coordenadas de salida (mm, Z hacia arriba). */
function meshOf(s) {
  const X = s.x;
  const Z = s.z;
  const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]]; // Y = Z × X (igual que en el IFC)
  const at = (lx, ly, lz) => [0, 1, 2].map((i) => s.o[i] + lx * X[i] + ly * Y[i] + lz * Z[i]);
  const verts = [];
  const tris = [];
  const centre = at(0, 0, s.h / 2);
  const quad = (pts) => { // 3 o 4 puntos, se ordenan para que la cara mire hacia afuera
    const a = pts[0], b = pts[1], c = pts[2];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = pts.reduce((q, p) => [q[0] + p[0] / pts.length, q[1] + p[1] / pts.length, q[2] + p[2] / pts.length], [0, 0, 0]);
    const out = (m[0] - centre[0]) * n[0] + (m[1] - centre[1]) * n[1] + (m[2] - centre[2]) * n[2];
    const p = out >= 0 ? pts : [...pts].reverse();
    const base = verts.length / 3;
    p.forEach((q) => verts.push(r4(q[0]), r4(q[1]), r4(q[2])));
    tris.push(base, base + 1, base + 2);
    if (p.length === 4) tris.push(base, base + 2, base + 3);
  };
  if (s.k === 'cyl') {
    const N = 28;
    const ring = (z) => Array.from({ length: N }, (_, i) => at(s.r * Math.cos((2 * Math.PI * i) / N), s.r * Math.sin((2 * Math.PI * i) / N), z));
    const lo = ring(0), hi = ring(s.h);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; quad([lo[i], lo[j], hi[j], hi[i]]); }
    const fan = (r, z) => { const c = at(0, 0, z); for (let i = 0; i < N; i++) quad([c, r[i], r[(i + 1) % N]]); };
    fan(lo, 0); fan(hi, s.h);
  } else {
    const hx = s.dx / 2, hy = s.dy / 2, h = s.h;
    const P = (a, b, c) => at(a * hx, b * hy, c * h);
    quad([P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0)]); // abajo
    quad([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)]); // arriba
    quad([P(-1, -1, 0), P(1, -1, 0), P(1, -1, 1), P(-1, -1, 1)]);
    quad([P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)]);
    quad([P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1)]);
    quad([P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)]);
  }
  return { verts, tris };
}

/**
 * Archivo Collada 1.4.1 (.dae) del mueble: cada pieza es un nodo con el nombre de su letra del despiece
 * (A Lateral, B Base…), agrupadas por tipo, con su material y color. Unidades: milímetros; eje vertical Z.
 * SketchUp lo importa con Archivo → Importar (formato "COLLADA").
 */
export function toCollada(model, info) {
  const solids = info.solids;
  const mats = [...new Set(solids.map((s) => s.mat))];
  const matId = new Map(mats.map((m, i) => [m, `mat${i}_${idOf(m)}`]));
  const colour = new Map(solids.map((s) => [s.mat, hex2rgb(/^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#c8a571')]));
  const geoms = solids.map((s, i) => {
    const m = meshOf(s);
    const id = `geo${i}`;
    return `<geometry id="${id}" name="${xml(s.name)}"><mesh>
<source id="${id}-pos"><float_array id="${id}-pos-a" count="${m.verts.length}">${m.verts.join(' ')}</float_array><technique_common><accessor source="#${id}-pos-a" count="${m.verts.length / 3}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>
<vertices id="${id}-v"><input semantic="POSITION" source="#${id}-pos"/></vertices>
<triangles material="m" count="${m.tris.length / 3}"><input semantic="VERTEX" source="#${id}-v" offset="0"/><p>${m.tris.join(' ')}</p></triangles>
</mesh></geometry>`;
  });
  const effects = mats.map((m) => { const c = colour.get(m); return `<effect id="${matId.get(m)}-fx"><profile_COMMON><technique sid="common"><lambert><diffuse><color>${c.map((x) => r4(x)).join(' ')} 1</color></diffuse></lambert></technique></profile_COMMON></effect>`; });
  const materials = mats.map((m) => `<material id="${matId.get(m)}" name="${xml(m)}"><instance_effect url="#${matId.get(m)}-fx"/></material>`);
  const groups = new Map();
  solids.forEach((s, i) => { if (!groups.has(s.group)) groups.set(s.group, []); groups.get(s.group).push(i); });
  const nodes = [...groups.entries()].map(([g, idx]) => `<node id="g_${idOf(g)}" name="${xml(g)}" type="NODE">${idx.map((i) => {
    const s = solids[i];
    const nm = s.letter ? `${s.letter} ${s.name}` : s.name;
    return `<node id="n${i}" name="${xml(nm)}" type="NODE"><instance_geometry url="#geo${i}"><bind_material><technique_common><instance_material symbol="m" target="#${matId.get(s.mat)}"/></technique_common></bind_material></instance_geometry></node>`;
  }).join('')}</node>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><contributor><authoring_tool>MOBILABs ${xml(SITE_URL)}</authoring_tool></contributor><created>${new Date().toISOString()}</created><modified>${new Date().toISOString()}</modified><title>${xml(info.title)}</title><unit name="millimeter" meter="0.001"/><up_axis>Z_UP</up_axis></asset>
<library_effects>${effects.join('')}</library_effects>
<library_materials>${materials.join('')}</library_materials>
<library_geometries>${geoms.join('')}</library_geometries>
<library_visual_scenes><visual_scene id="Scene" name="${xml(info.typeName)}">${nodes.join('')}</visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#Scene"/></scene>
</COLLADA>
`;
}
