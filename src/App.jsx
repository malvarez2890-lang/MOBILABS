import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { FURNITURE, getType, defaultsFor, buildFurniture, normalizeValues } from './lib/types.js';
import { packAll } from './lib/packing.js';
import { buildShopping, shoppingText } from './lib/shopping.js';
import { materialOf, sectionLabel } from './lib/materials.js';
import { cm, fmt } from './lib/util.js';
import { Icon, NavIcon } from './components/Icons.jsx';
import logoUrl from './assets/logo.png';
import ParamsForm from './components/ParamsForm.jsx';
import Viewer3D from './components/Viewer3D.jsx';
import { CutList, SheetPlans, Shopping, labelColor, labelStroke } from './components/Lists.jsx';
import { Planos, Manual } from './components/Docs.jsx';
import { ViewManager } from './components/ViewWindows.jsx';
import Tour from './components/Tour.jsx';
import UiHost from './components/UiHost.jsx';
import { ask, notify } from './lib/ui.js';
import Home from './components/Home.jsx';
import { DonVirutaAssistant } from './components/DonViruta.jsx';
import { virutaEmit } from './lib/donViruta.js';
import { preloadPoses } from './lib/viruta.js';
import { promptInstall, installHelp, isInstalled } from './lib/install.js';
import ExportMenu from './components/ExportMenu.jsx';
import { AuthDialog, ResetDialog, DesignsDialog, AdminDialog, AccountButton, ProfileDialog, SaveDialog } from './components/Account.jsx';
import { api, getToken, setToken } from './lib/account.js';
import { buildDrawing, techSpec } from './lib/plans.js';
import { buildManual } from './lib/manual.js';
import { withFinish } from './lib/finishes.js';
import { solidsOf, toIfc, toRevitPy, toCollada } from './lib/bim.js';
import ContextMenu from './components/ContextMenu.jsx';
import PropsDialog from './components/PropsDialog.jsx';
import { partKeys, TEXTURES } from './lib/looks.js';
import { priceShop, pricesToCsv, pricesFromCsv } from './lib/pricing.js';

const STORE = 'mueblelab-v1';
const EMPTY_LOOK = { all: null, parts: {} }; // aspecto por defecto: sin color ni textura elegidos
// Teléfono en vertical, o en horizontal (pantalla baja): se usa navegación inferior por secciones
const PHONE_QUERY = '(max-width: 760px), (max-width: 950px) and (max-height: 520px) and (orientation: landscape)';
function useMedia(query) {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}
// En la página publicada no funcionan las descargas ni window.print(): se reemplazan por copiar al portapapeles.
const PUBLISHED = Boolean(import.meta.env.VITE_ARTIFACT);
const load = () => {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
};

function download(name, text, mime = 'text/csv;charset=utf-8', bom = true) {
  const url = URL.createObjectURL(new Blob([(bom ? '﻿' : '') + text], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const saved = useMemo(load, []);
  const [typeId, setTypeId] = useState(saved.typeId || 'librero');
  const [store, setStore] = useState(saved.values || {});
  const [settings, setSettings] = useState({ kerf: 3, rotate: false, ...(saved.settings || {}) });
  const [tab, setTab] = useState('piezas');
  const [explode, setExplode] = useState(0);
  const [hover, setHover] = useState(null);
  const [viewCmd, setViewCmd] = useState(null);
  const [copied, setCopied] = useState(false);
  const [selKeys, setSelKeys] = useState(() => new Set()); // piezas seleccionadas (claves estables)
  const [hiddenKeys, setHiddenKeys] = useState(() => new Set());
  const [prices, setPrices] = useState(saved.prices || {}); // precios unitarios editados por el usuario
  const [looksStore, setLooksStore] = useState(saved.looks || {}); // aspecto por mueble: { todo, piezas }
  const [menu, setMenu] = useState(null); // menú de clic derecho
  const [propsOpen, setPropsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const closeTour = () => { setTourOpen(false); try { localStorage.setItem('mobilabs-tour', '1'); } catch { /* sin almacenamiento */ } };
  // pantalla de inicio (se ve al entrar y al apretar el logo); el tutorial se ofrece la primera vez, después de elegir qué hacer
  const [home, setHome] = useState(true);
  const tourSeen = () => { try { return !!localStorage.getItem('mobilabs-tour'); } catch { return true; } };
  const [homeLeaving, setHomeLeaving] = useState(false);
  const leaveHome = () => {
    setHomeLeaving(true);
    setTimeout(() => { setHome(false); setHomeLeaving(false); }, 520);
    if (!tourSeen() && !/[?&]reset=/.test(location.search)) setTimeout(() => setTourOpen(true), 700);
  };
  useEffect(() => {
    const onEnter = (e) => { if (e.detail?.mode === 'account') setAccDlg('auth'); };
    window.addEventListener('mobilabs-enter', onEnter);
    if (window.__mobilabsEnter === 'account') setAccDlg('auth');
    return () => window.removeEventListener('mobilabs-enter', onEnter);
  }, []);
  const [slot3d, setSlot3d] = useState(null); // casilla de la vista 3D en el mosaico
  const [multi, setMulti] = useState(false); // selección múltiple con toques (pantallas táctiles)
  const [mview, setMview] = useState('diseno'); // en teléfono: 'diseno' | 'resultados'
  const isPhone = useMedia(PHONE_QUERY);
  const [scrollTo, setScrollTo] = useState(null);

  const type = getType(typeId);
  const values = useMemo(() => ({ ...defaultsFor(type), ...normalizeValues(store[type.id] || {}, type.id) }), [type, store]);

  // ---- cuentas y diseños en la nube ----
  const [user, setUser] = useState(null);
  const [accDlg, setAccDlg] = useState(null); // 'auth' | 'designs' | 'admin'
  const [cloud, setCloud] = useState(null); // diseño de la nube abierto: { id, name, typeId }
  const [saveStatus, setSaveStatus] = useState('');
  const lastSaved = useRef('');
  const typeNames = useMemo(() => Object.fromEntries(FURNITURE.map((f) => [f.id, f.name])), []);
  // enlace del correo de recuperación: ?reset=<token>
  const [resetToken, setResetToken] = useState(() => {
    try { const t = new URLSearchParams(location.search).get('reset'); return t && /^[a-f0-9]{64}$/i.test(t) ? t : null; } catch { return null; }
  });
  const clearResetParam = () => {
    setResetToken(null);
    try { const u = new URL(location.href); u.searchParams.delete('reset'); history.replaceState(history.state, '', u.toString()); } catch { /* sin historial */ }
  };
  useEffect(() => {
    if (!getToken()) return;
    api('/me').then((r) => setUser(r.user)).catch(() => {});
  }, []);
  const designData = () => ({
    values: store[typeId] || {},
    look: looksStore[typeId] || null,
    settings: { sheetChoice: settings.sheetChoice || {}, sheetCustom: settings.sheetCustom || {} },
  });
  const thumbNow = () => { try { return viewerApi.current?.snapshot(320, 220) || null; } catch { return null; } };
  const saveNewDesign = async (name) => {
    const data = designData();
    const r = await api('/designs', { method: 'POST', body: { name, typeId, data: { ...data, thumb: thumbNow() } } });
    lastSaved.current = JSON.stringify(data);
    setCloud({ id: r.id, name, typeId });
    setSaveStatus('Guardado ✓');
    virutaEmit('project_saved', { name });
  };
  const openDesign = async (id, asAdmin = false) => {
    try {
      const { design: d } = await api(asAdmin ? `/admin/designs/${id}` : `/designs/${id}`);
      setTypeId(d.typeId);
      setStore((s) => ({ ...s, [d.typeId]: d.data.values || {} }));
      setLooksStore((l) => { const n = { ...l }; if (d.data.look) n[d.typeId] = d.data.look; else delete n[d.typeId]; return n; });
      if (d.data.settings) setSettings((s) => ({ ...s, ...d.data.settings }));
      lastSaved.current = JSON.stringify({ values: d.data.values || {}, look: d.data.look || null, settings: { sheetChoice: d.data.settings?.sheetChoice || {}, sheetCustom: d.data.settings?.sheetCustom || {} } });
      setCloud(asAdmin ? null : { id: d.id, name: d.name, typeId: d.typeId });
      setSaveStatus(asAdmin ? '' : 'Abierto');
      setAccDlg(null);
      virutaEmit('project_loaded', { name: d.name });
    } catch (e) { notify('No se pudo abrir el diseño', e.message); }
  };
  // guardado automático del diseño abierto (unos segundos después de cada cambio)
  useEffect(() => {
    if (!user || !cloud || cloud.typeId !== typeId) return undefined;
    const data = designData();
    const txt = JSON.stringify(data);
    if (txt === lastSaved.current) return undefined;
    setSaveStatus('Sin guardar…');
    const id = setTimeout(async () => {
      try {
        setSaveStatus('Guardando…');
        await api(`/designs/${cloud.id}`, { method: 'PUT', body: { data: { ...data, thumb: thumbNow() }, typeId } });
        lastSaved.current = txt;
        setSaveStatus('Guardado ✓');
      } catch (e) { setSaveStatus('No se guardó'); }
    }, 2500);
    return () => clearTimeout(id);
  }, [user, cloud, typeId, store, looksStore, settings.sheetChoice, settings.sheetCustom]); // eslint-disable-line react-hooks/exhaustive-deps
  // botón Guardar: sin cuenta pide crearla; con un diseño abierto guarda al tiro; si no, pide un nombre
  const cloudHere = !!(user && cloud && cloud.typeId === typeId);
  const saveNow = async () => {
    if (!user) { setAccDlg('register'); return; }
    if (!cloudHere) { setAccDlg('save'); return; }
    try {
      setSaveStatus('Guardando…');
      const data = designData();
      await api(`/designs/${cloud.id}`, { method: 'PUT', body: { data: { ...data, thumb: thumbNow() }, typeId } });
      lastSaved.current = JSON.stringify(data);
      setSaveStatus('Guardado ✓');
      virutaEmit('project_saved', { name: cloud.name });
    } catch (e) { setSaveStatus('No se guardó'); notify('No se pudo guardar', e.message); }
  };
  const saveRef = useRef(saveNow);
  saveRef.current = saveNow;
  useEffect(() => { // Ctrl/Cmd + S
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const logout = async () => {
    try { await api('/logout', { method: 'POST' }); } catch { /* igual se cierra */ }
    setToken(''); setUser(null); setCloud(null); setSaveStatus('');
  };
  const deleteAccount = async () => {
    if (!(await ask({ title: 'Borrar mi cuenta', message: '¿Borrar tu cuenta y TODOS tus diseños guardados? No se puede deshacer.', ok: 'Borrar cuenta', danger: true }))) return;
    try { await api('/me', { method: 'DELETE' }); setToken(''); setUser(null); setCloud(null); setSaveStatus(''); } catch (e) { notify('No se pudo borrar la cuenta', e.message); }
  };

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify({ typeId, values: store, settings, looks: looksStore, prices })); } catch { /* sin almacenamiento */ }
  }, [typeId, store, settings, looksStore, prices]);

  const setValue = (key, val) => setStore((s) => ({ ...s, [type.id]: { ...defaultsFor(type), ...s[type.id], [key]: val } }));
  const applyPreset = (pr) => setStore((s) => ({ ...s, [type.id]: { ...defaultsFor(type), ...pr.values } }));
  const reset = () => setStore((s) => ({ ...s, [type.id]: defaultsFor(type) }));

  const model = useMemo(() => buildFurniture(type.id, values), [type, values]);
  const { keyOf, idOf } = useMemo(() => partKeys(model.parts), [model]);
  const lookCfg = useMemo(() => looksStore[typeId] || EMPTY_LOOK, [looksStore, typeId]);
  const effectiveLook = (k) => ({ ...(lookCfg.all || {}), ...(lookCfg.parts[k] || {}) });
  const looks = useMemo(() => {
    const m = new Map();
    for (const p of model.parts) {
      const v = effectiveLook(keyOf.get(p.id));
      if (v.color || v.texture) m.set(p.id, v);
      else if (model.veneer && /^mdf/.test(p.mat)) m.set(p.id, { texture: model.veneer.id }); // MDF enchapado: se ve con la veta de la chapa
    }
    return m;
  }, [model, keyOf, lookCfg]);
  // piezas con su terminación (color o textura de melamina): se cortan y se compran por tono
  const finishParts = useMemo(() => withFinish(model.parts, looks), [model, looks]);
  const plans = useMemo(() => packAll(finishParts, settings), [finishParts, settings]);
  const shop = useMemo(() => buildShopping({ ...model, parts: finishParts }, plans), [model, finishParts, plans]);
  const priced = useMemo(() => priceShop(shop, prices), [shop, prices]);
  const [stepImgs, setStepImgs] = useState({}); // imágenes del manual: paso → imagen
  const [isoImg, setIsoImg] = useState(null); // render isométrico (imagen) tomado del visor 3D
  const drawingBase = useMemo(() => buildDrawing(model), [model]);
  const drawing = useMemo(() => ({ ...drawingBase, isoImage: isoImg }), [drawingBase, isoImg]);
  const viewerApi = useRef(null);
  const manual = useMemo(() => buildManual(model, plans, shop), [model, plans, shop]);
  const [bw, bh, bd] = model.bbox.dims;

  // ---- piezas: claves estables, selección múltiple, ocultas y aspecto ----
  const allKeys = useMemo(() => model.parts.map((p) => keyOf.get(p.id)), [model, keyOf]);
  const visibleKeys = useMemo(() => allKeys.filter((k) => !hiddenKeys.has(k)), [allKeys, hiddenKeys]);
  const idsOf = (keys) => { const s = new Set(); keys.forEach((k) => { const id = idOf.get(k); if (id) s.add(id); }); return s; };
  const selIds = useMemo(() => idsOf(selKeys), [selKeys, idOf]);
  const hiddenIds = useMemo(() => idsOf(hiddenKeys), [hiddenKeys, idOf]);
  const idToGroup = useMemo(() => {
    const m = new Map();
    plans.groups.forEach((g) => g.ids.forEach((id) => m.set(id, g)));
    return m;
  }, [plans]);
  const selGroups = useMemo(() => plans.groups.filter((g) => g.ids.some((id) => selIds.has(id))), [plans, selIds]);
  const fullKeys = useMemo(() => new Set(selGroups.filter((g) => g.ids.every((id) => selIds.has(id))).map((g) => g.key)), [selGroups, selIds]);
  const partialKeys = useMemo(() => new Set(selGroups.filter((g) => !fullKeys.has(g.key)).map((g) => g.key)), [selGroups, fullKeys]);
  const oneGroup = selGroups.length === 1 && fullKeys.size === 1 ? selGroups[0] : null;
  const keysOfIds = (ids) => ids.map((id) => keyOf.get(id)).filter(Boolean);


  const targetKeys = selKeys.size ? [...selKeys] : null; // null = todo el mueble
  const currentLook = useMemo(() => {
    const ks = targetKeys || allKeys;
    const ls = ks.map(effectiveLook);
    const same = (f) => (ls.length && ls.every((l) => (l[f] || null) === (ls[0][f] || null)) ? ls[0][f] || null : undefined);
    const texture = same('texture');
    return {
      color: same('color') || undefined,
      texture: texture || undefined,
      textureName: texture === undefined ? 'varias' : TEXTURES.find((t) => t.id === (texture || 'liso'))?.name || 'Liso',
    };
  }, [selKeys, allKeys, lookCfg]);

  const applyLook = (patch, keys) => setLooksStore((ls) => {
    const cur = ls[typeId] || EMPTY_LOOK;
    if (!keys) { // todo el mueble: reemplaza también lo que se hubiera puesto pieza por pieza
      const parts = {};
      for (const [k, v] of Object.entries(cur.parts)) {
        const nv = { ...v };
        Object.keys(patch).forEach((f) => delete nv[f]);
        if (Object.keys(nv).length) parts[k] = nv;
      }
      return { ...ls, [typeId]: { all: { ...(cur.all || {}), ...patch }, parts } };
    }
    const parts = { ...cur.parts };
    keys.forEach((k) => { parts[k] = { ...(parts[k] || {}), ...patch }; });
    return { ...ls, [typeId]: { ...cur, parts } };
  });
  const resetLook = (keys) => setLooksStore((ls) => {
    const cur = ls[typeId] || EMPTY_LOOK;
    if (!keys) return { ...ls, [typeId]: EMPTY_LOOK };
    const parts = { ...cur.parts };
    keys.forEach((k) => delete parts[k]);
    return { ...ls, [typeId]: { ...cur, parts } };
  });

  // clic: selecciona la pieza y sus idénticas; Ctrl/Mayús + clic suma o quita; en el vacío, suelta
  const onPick = useCallback((id, { add } = {}) => {
    const g = id ? idToGroup.get(id) : null;
    if (!g) { if (!add) setSelKeys(new Set()); return; }
    const keys = keysOfIds(g.ids);
    setSelKeys((prev) => {
      if (!add) return new Set(keys);
      const n = new Set(prev);
      const all = keys.every((k) => prev.has(k));
      keys.forEach((k) => (all ? n.delete(k) : n.add(k)));
      return n;
    });
    if (!add) {
      if (!isPhone) setTab('piezas'); // en el teléfono no se cambia de sección: la tarjeta del visor ya muestra la pieza
      setScrollTo({ key: g.key, n: Date.now() });
    }
  }, [idToGroup, keyOf, isPhone]);
  const onBox = useCallback((ids, { add } = {}) => {
    const keys = keysOfIds(ids);
    setSelKeys((prev) => (add ? new Set([...prev, ...keys]) : new Set(keys)));
  }, [keyOf]);
  const onContext = useCallback(({ x, y, id }) => {
    const g = id ? idToGroup.get(id) : null;
    if (g) { // clic derecho sobre una pieza fuera de la selección: la selecciona primero
      const keys = keysOfIds(g.ids);
      setSelKeys((prev) => (keys.some((k) => prev.has(k)) ? prev : new Set(keys)));
    }
    setMenu({ x, y });
  }, [idToGroup, keyOf]);
  const closeMenu = useCallback(() => setMenu(null), []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setSelKeys(new Set()); setHelpOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
  };
  const menuActions = {
    properties: () => setPropsOpen(true),
    setLook: (patch) => applyLook(patch, targetKeys),
    resetLook: () => resetLook(targetKeys),
    selectIdentical: () => setSelKeys((prev) => { const n = new Set(prev); selGroups.forEach((g) => keysOfIds(g.ids).forEach((k) => n.add(k))); return n; }),
    invert: () => setSelKeys(new Set(visibleKeys.filter((k) => !selKeys.has(k)))),
    selectAll: () => setSelKeys(new Set(visibleKeys)),
    clearSel: () => setSelKeys(new Set()),
    isolate: () => setHiddenKeys(new Set(allKeys.filter((k) => !selKeys.has(k)))),
    hide: () => { setHiddenKeys((prev) => new Set([...prev, ...selKeys])); setSelKeys(new Set()); },
    showAll: () => setHiddenKeys(new Set()),
    view: (n) => setViewCmd({ name: n, t: Date.now() }),
    copyDims: () => copyText((selKeys.size ? selGroups : plans.groups)
      .map((g) => `${g.name} ×${g.qty} — ${g.kind === 'sheet' ? `${fmt(g.l)} × ${fmt(g.w)} × ${g.t} mm` : `${fmt(g.l)} mm`} (${materialOf(g.mat).short})`).join('\n')),
  };
  // imágenes del manual (una por etapa de armado), solo cuando se abre el manual
  useEffect(() => {
    if (tab !== 'manual') return undefined;
    const id = setTimeout(() => {
      const api = viewerApi.current;
      if (!api) return;
      const out = {};
      try {
        manual.sections.forEach((sec) => sec.steps.forEach((q) => {
          if (q.stage) out[q.id] = api.snapshot(720, 520, q.stage);
        }));
      } catch { /* sin WebGL: el manual queda sin imágenes */ }
      setStepImgs(out);
    }, 500);
    return () => clearTimeout(id);
  }, [tab, manual, looks]);

  // render isométrico para los planos: se toma del visor (con sus texturas) poco después de cada cambio
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const api = viewerApi.current;
        if (api) setIsoImg(api.snapshot(1400, Math.round(1400 / drawingBase.isoAspect)));
      } catch { /* sin WebGL: se usa el dibujo de líneas */ }
    }, 450);
    return () => clearTimeout(id);
  }, [model, looks, hiddenIds, drawingBase.isoAspect]);
  const propsParts = useMemo(() => (selIds.size ? model.parts.filter((p) => selIds.has(p.id)) : model.parts), [model, selIds]);
  const propsGroups = useMemo(() => (selIds.size ? selGroups : plans.groups), [selIds, selGroups, plans]);

  // ---- historial (Ctrl+Z / Ctrl+Y): medidas, aspecto, piezas ocultas y cambio de mueble ----
  const snapNow = () => ({ typeId, store, looks: looksStore, hidden: hiddenKeys });
  const hist = useRef(null);
  if (!hist.current) hist.current = { past: [], future: [], base: snapNow(), at: 0, restoring: false };
  const [hv, setHv] = useState({ u: 0, r: 0 });
  useEffect(() => {
    const h = hist.current;
    const now = snapNow();
    if (h.restoring) { h.restoring = false; h.base = now; return; } // el cambio vino de deshacer/rehacer
    const b = h.base;
    if (b.typeId === now.typeId && b.store === now.store && b.looks === now.looks && b.hidden === now.hidden) return;
    const t = Date.now();
    if (t - h.at > 600) { // cambio nuevo; los ajustes seguidos (arrastrar un deslizador) cuentan como uno solo
      h.past.push(b);
      if (h.past.length > 100) h.past.shift();
      h.future = [];
    }
    h.base = now;
    h.at = t;
    setHv({ u: h.past.length, r: h.future.length });
  }, [typeId, store, looksStore, hiddenKeys]);

  const restoreSnap = (S) => {
    const h = hist.current;
    if (S.typeId !== typeId || S.store !== store || S.looks !== looksStore || S.hidden !== hiddenKeys) h.restoring = true;
    h.base = S;
    h.at = 0; // lo siguiente que se haga empieza un paso nuevo
    setTypeId(S.typeId);
    setStore(S.store);
    setLooksStore(S.looks);
    setHiddenKeys(S.hidden);
    setHv({ u: h.past.length, r: h.future.length });
  };
  const undo = () => {
    const h = hist.current;
    if (!h.past.length) return;
    const S = h.past.pop();
    h.future.push(h.base);
    restoreSnap(S);
  };
  const redo = () => {
    const h = hist.current;
    if (!h.future.length) return;
    const S = h.future.pop();
    h.past.push(h.base);
    restoreSnap(S);
  };
  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  undoRef.current = undo;
  redoRef.current = redo;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      const t = e.target;
      const typing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
        || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type))); // ahí vale el deshacer del propio campo
      if (typing) return;
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoRef.current(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoRef.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const copy = useCallback(async () => {
    const text = shoppingText(type.name, model.bbox.dims, shop, priced);
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }, [type, model, shop, priced]);

  const buildRows = () => {
    const rows = [['Letra', 'Pieza', 'Material', 'Largo mm', 'Ancho mm', 'Espesor mm', 'Cantidad', 'Tapacanto total m']];
    plans.groups.forEach((g) => rows.push([
      g.label, g.name, materialOf(g.mat).name, g.l, g.w ?? '', g.t ?? '', g.qty, g.edgeMm ? (g.edgeMm / 1000).toFixed(2) : '',
    ]));
    rows.push([]);
    rows.push(['Compras', 'Detalle', 'Cantidad', 'Precio unitario CLP', 'Subtotal CLP']);
    priced.groups.forEach((g) => g.rows.forEach((r) => rows.push([g.title, `${r.label}${r.detail ? ` (${r.detail})` : ''}`, r.qty, r.unit ?? '', r.missing ? '' : Math.round(r.subtotal)])));
    rows.push(['Costo aproximado total', '', '', '', Math.round(priced.total)]);
    return rows;
  };

  // ---- exportación BIM: IFC y script de familia de Revit ----
  const bimInfo = () => {
    const letterOf = new Map();
    plans.groups.forEach((g) => g.ids.forEach((id) => letterOf.set(id, g.label)));
    const [w, h, d] = model.bbox.dims;
    const dimsTxt = `${Math.round(w / 10)}x${Math.round(h / 10)}x${Math.round(d / 10)}`;
    return {
      title: `${type.name} ${cm(w)} × ${cm(h)} × ${cm(d)} cm`,
      desc: type.desc || '',
      typeName: type.name,
      fileBase: `MOBILABs_${type.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_')}_${dimsTxt}`,
      dims: [w, h, d],
      mainMat: materialOf(values.mat)?.name || '',
      cost: priced.total,
      cutText: plans.groups.map((g) => `${g.label} ${g.name} ${Math.round(g.l)}${g.w ? `x${Math.round(g.w)}` : ''} mm x${g.qty}`).join('; '),
      solids: solidsOf(model, letterOf, looks),
    };
  };
  const exportIfc = () => { const i = bimInfo(); download(`${i.fileBase}.ifc`, toIfc(model, i), 'application/x-step', false); virutaEmit('project_exported', { what: 'archivo IFC' }); };
  const exportSkp = () => { const i = bimInfo(); download(`${i.fileBase}.dae`, toCollada(model, i), 'model/vnd.collada+xml;charset=utf-8', false); virutaEmit('project_exported', { what: 'modelo para SketchUp' }); };
  const exportRevit = () => { const i = bimInfo(); download(`${i.fileBase}_familia_revit.py`, toRevitPy(model, i), 'text/x-python;charset=utf-8', false); virutaEmit('project_exported', { what: 'familia para Revit' }); };

  const exportCsv = () => {
    const csv = buildRows().map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    download(`${type.id}-despiece.csv`, csv);
    virutaEmit('project_exported', { what: 'despiece en CSV' });
  };

  const setPrice = (key, val) => setPrices((p) => {
    const n = { ...p };
    if (val == null) delete n[key]; else n[key] = val;
    return n;
  });
  const importPrices = async (file) => {
    const parsed = pricesFromCsv(await file.text());
    setPrices((p) => ({ ...p, ...parsed }));
  };
  const [copiedCuts, setCopiedCuts] = useState(false);
  const copyCuts = async () => {
    const text = buildRows().map((r) => r.join('\t')).join('\n'); // pega directo en Excel / Sheets
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    setCopiedCuts(true);
    setTimeout(() => setCopiedCuts(false), 1800);
  };

  const notes = [
    ...(model.error ? [{ level: 'warn', text: `Error al generar el mueble: ${model.error}` }] : []),
    ...model.notes,
  ];
  const warns = notes.filter((n) => n.level === 'warn');
  const [dockEl, setDockEl] = useState(null);
  // enganche para generar las imágenes de los muebles del inicio (npm run renders)
  useEffect(() => { window.__mobilabsSnapshot = (w, h, o) => { try { return viewerApi.current?.snapshot(w, h, o) || null; } catch { return null; } }; }, []);
  // instalar como app: el navegador muestra su aviso; si no lo ofrece (iPhone, otros), se explica cómo hacerlo
  const installApp = async () => {
    const r = await promptInstall();
    if (r === 'accepted') notify('¡Listo!', 'MOBILABs se instaló. Búscala en tu pantalla de inicio o en tus aplicaciones.');
    else if (r === null) notify('Instalar MOBILABs como app', installHelp());
  };
  useEffect(() => { const id = setTimeout(preloadPoses, 1500); return () => clearTimeout(id); }, []); // poses de Don Viruta listas para el inicio
  const tips = notes.filter((n) => n.level === 'info');

  // Don Viruta: reacciona a las alertas reales del modelo (con pausa, para no saltar mientras se arrastra un control)
  const warnKey = warns.map((n) => n.text).join('|');
  const prevWarns = useRef(null);
  useEffect(() => {
    if (home) return undefined;
    const id = setTimeout(() => {
      const prev = prevWarns.current;
      const now = warnKey ? warnKey.split('|') : [];
      prevWarns.current = now;
      if (prev === null) return; // al entrar no se avisa: ya se ve en la lista
      const nuevas = now.filter((t) => !prev.includes(t));
      if (nuevas.length) virutaEmit('dimension_error', { text: nuevas[0] });
      else if (prev.length && !now.length) virutaEmit('dimension_ok');
    }, 900);
    return () => clearTimeout(id);
  }, [warnKey, home]);
  useEffect(() => { if (home) prevWarns.current = null; }, [home]);
  // secciones del navegador
  useEffect(() => {
    if (home) return;
    if (tab === 'cortes') virutaEmit('cutlist_generated', { sheets: plans.sheetPlans?.reduce((a, sp) => a + sp.sheets.length, 0) });
    else if (tab === 'compras') virutaEmit('shopping_opened');
    else if (tab === 'planos') virutaEmit('plans_opened');
  }, [tab, home]); // eslint-disable-line react-hooks/exhaustive-deps
  // cambio de material (no al cambiar de tipo de mueble)
  const matKey = `${typeId}|${values.mat}`;
  const prevMat = useRef(matKey);
  useEffect(() => {
    const [pt] = prevMat.current.split('|');
    if (pt === typeId && prevMat.current !== matKey && !home) virutaEmit('material_changed', { name: materialOf(values.mat)?.name });
    prevMat.current = matKey;
  }, [matKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app" data-mview={mview}>
      <header className="top">
        <button className="brand" onClick={() => setHome(true)} title="Ir al inicio"><img className="logo" src={logoUrl} alt="" width="36" height="36" /><span className="brand-text"><b>MOBILABs</b><small>diseña · cubica · compra · arma</small></span></button>
        {!home && (
          <div className="top-title" aria-live="polite">
            <b>{cloud && cloud.typeId === typeId ? cloud.name : type.name}</b>
            <span>{cm(bw)} <small>ancho</small> × {cm(bh)} <small>alto</small> × {cm(bd)} <small>fondo</small> cm</span>
          </div>
        )}
        <div className="top-actions">
          {PUBLISHED && (
            <button className="btn primary" onClick={copyCuts} title="Copia el despiece y las compras para pegar en Excel, Sheets o un mensaje">
              {copiedCuts ? '¡Copiado!' : <>Copiar<span className="long"> despiece</span></>}
            </button>
          )}
          {!PUBLISHED && <ExportMenu className="phone-only" onIfc={exportIfc} onRevit={exportRevit} onSkp={exportSkp} onCsv={exportCsv} onPricesCsv={() => download('precios-mobilabs.csv', pricesToCsv(priced))} onGoTab={(t) => { setHome(false); setTab(t); setMview('resultados'); }} />}
          {!home && (
            <button className={`btn save-btn ${cloudHere && saveStatus === 'Guardado ✓' ? 'ok' : ''}`} onClick={saveNow} title={user ? (cloudHere ? `Guardar «${cloud.name}» (Ctrl+S)` : 'Guardar este diseño en tu cuenta (Ctrl+S)') : 'Crea una cuenta para guardar tus diseños'}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></svg>
              <span>{cloudHere ? (saveStatus === 'Guardando…' ? 'Guardando…' : saveStatus === 'Sin guardar…' ? 'Guardar' : saveStatus === 'Guardado ✓' ? 'Guardado' : 'Guardar') : 'Guardar'}</span>
            </button>
          )}
          <AccountButton user={user} status="" onLogin={() => setAccDlg('auth')} onRegister={() => setAccDlg('register')} onDesigns={() => setAccDlg('designs')} onAdmin={() => setAccDlg('admin')} onLogout={logout} onDeleteAccount={deleteAccount} onTutorial={() => { setHome(false); setTourOpen(true); }} onHome={() => setHome(true)} onProfile={() => setAccDlg('profile')} onInstall={installApp} />
        </div>
      </header>

      {/* ---------------- panel izquierdo ---------------- */}
      <aside className="left">
        <h2 className="pane-title">¿Qué mueble quieres armar?</h2>
        <div className="types" role="tablist">
          {FURNITURE.map((f) => (
            <button key={f.id} role="tab" aria-selected={f.id === typeId} className={`type ${f.id === typeId ? 'on' : ''}`} onClick={() => { setTypeId(f.id); setHover(null); setSelKeys(new Set()); setHiddenKeys(new Set()); setMenu(null); }} title={f.desc}>
              <Icon id={f.id} />
              <span>{f.name}</span>
            </button>
          ))}
        </div>
        <p className="muted small type-desc">{type.desc}</p>

        <details className="presets-box" key={type.id}>
          <summary>Modelos predefinidos <span className="count">{type.presets.length}</span></summary>
          <div className="presets">
            {type.presets.map((pr) => (
              <button key={pr.name} className="preset-item" onClick={(e) => { applyPreset(pr); e.currentTarget.closest('details').open = false; }}>{pr.name}</button>
            ))}
          </div>
        </details>

        <ParamsForm type={type} values={values} onChange={setValue} />

        <details className="settings">
          <summary>Ajustes de corte</summary>
          <label className="field">
            <span className="field-label">Grosor del disco de sierra</span>
            <span className="numbox"><input type="number" min="0" max="6" step="0.5" value={settings.kerf} onChange={(e) => setSettings({ ...settings, kerf: Math.max(0, Number(e.target.value) || 0) })} /><em>mm</em></span>
          </label>
          <label className="field">
            <span className="field-label">Permitir girar piezas (ignora la veta)</span>
            <input type="checkbox" checked={settings.rotate} onChange={(e) => setSettings({ ...settings, rotate: e.target.checked })} />
          </label>
        </details>
        <button className="btn ghost small reset" onClick={reset}>Restablecer valores</button>
      </aside>

      {/* ---------------- visor ---------------- */}
      <main className="center">
        <ViewManager drawing={drawing} onSlot={setSlot3d} />
        <div className={`viewer ${slot3d ? 'in-tile' : ''}`} style={slot3d ? { left: slot3d.left, top: slot3d.top + 22, width: slot3d.width, height: slot3d.height - 22 } : undefined}>
          <Viewer3D apiRef={viewerApi} parts={model.parts} fixtures={model.fixtures} bbox={model.bbox} explode={explode} highlight={hover || (selIds.size ? selIds : null)} viewKey={typeId} viewCmd={viewCmd} looks={looks} hiddenIds={hiddenIds} multi={multi} onPick={onPick} onBox={onBox} onContext={onContext} />
          <div className="hud">
            <div className="dims">
              <b>{type.name}</b>
              <span>{cm(bw)} <small>ancho</small> × {cm(bh)} <small>alto</small> × {cm(bd)} <small>fondo</small> cm</span>
            </div>
            {oneGroup && (
              <div className="sel-card" role="status">
                <span className="chip" style={{ background: labelColor(oneGroup.label), borderColor: labelStroke(oneGroup.label) }}>{oneGroup.label}</span>
                <div className="sel-info">
                  <b>{oneGroup.name}</b>
                  <span>
                    {oneGroup.kind === 'sheet'
                      ? `${fmt(oneGroup.l)} × ${fmt(oneGroup.w)} × ${oneGroup.t} mm`
                      : `${fmt(oneGroup.l)} mm · ${sectionLabel(oneGroup.mat)}`}
                    {' · '}{oneGroup.qty} {oneGroup.qty === 1 ? 'pieza' : 'piezas'} · {materialOf(oneGroup.mat).short}
                  </span>
                </div>
                <button className="sel-x" onClick={() => setSelKeys(new Set())} aria-label="Quitar selección" title="Quitar selección (Esc)">✕</button>
              </div>
            )}
            {selIds.size > 0 && !oneGroup && (
              <div className="sel-card" role="status">
                <span className="chip multi-chip">{selIds.size}</span>
                <div className="sel-info">
                  <b>{selIds.size} piezas seleccionadas</b>
                  <span>{selGroups.slice(0, 4).map((g) => `${g.name} ×${g.ids.filter((id) => selIds.has(id)).length}`).join(' · ')}{selGroups.length > 4 ? ' …' : ''}</span>
                </div>
                <button className="sel-x" onClick={() => setSelKeys(new Set())} aria-label="Quitar selección" title="Quitar selección (Esc)">✕</button>
              </div>
            )}
            {hiddenKeys.size > 0 && (
              <button className="hidden-chip" onClick={() => setHiddenKeys(new Set())} title="Volver a mostrar las piezas ocultas">
                {hiddenKeys.size} {hiddenKeys.size === 1 ? 'pieza oculta' : 'piezas ocultas'} · Mostrar todo
              </button>
            )}
          </div>
          <div className="vtools">
            <button className="vbtn" disabled={!hv.u} onClick={undo} aria-label="Deshacer" title="Deshacer (Ctrl+Z)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true"><path d="M8 5 3 10l5 5" /><path d="M3 10h11a6 6 0 0 1 0 12h-3" /></svg>
            </button>
            <button className="vbtn" disabled={!hv.r} onClick={redo} aria-label="Rehacer" title="Rehacer (Ctrl+Y)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true" style={{ transform: 'scaleX(-1)' }}><path d="M8 5 3 10l5 5" /><path d="M3 10h11a6 6 0 0 1 0 12h-3" /></svg>
            </button>
            <button className={`vbtn multi-btn ${multi ? 'on' : ''}`} aria-pressed={multi} onClick={() => setMulti((m) => !m)} title="Selección múltiple: cada toque suma o quita piezas">Multi</button>
            <button className={`vbtn ${helpOpen ? 'on' : ''}`} aria-expanded={helpOpen} aria-label="Controles del visor" onClick={() => setHelpOpen((h) => !h)} title="Controles del visor">?</button>
            {helpOpen && (
              <div className="vhelp" role="dialog" aria-label="Controles del visor">
                <b>Controles del visor</b>
                <dl>
                  <dt>Clic izquierdo</dt><dd>Seleccionar. Ctrl o Mayús + clic: sumar o quitar</dd>
                  <dt>Arrastrar (izq.)</dt><dd>Rectángulo de selección: → piezas completas · ← las que toque</dd>
                  <dt>Rueda + arrastrar</dt><dd>Desplazar</dd>
                  <dt>Mayús + rueda + arrastrar</dt><dd>Girar el 3D (Mayús puede ir antes o después de la rueda, incluso a mitad del arrastre)</dd>
                  <dt>Girar la rueda</dt><dd>Acercar / alejar</dd>
                  <dt>Clic derecho</dt><dd>Menú: propiedades, color, textura, ocultar…</dd>
                  <dt>Esc</dt><dd>Quitar la selección</dd>
                  <dt>Ctrl + Z / Ctrl + Y</dt><dd>Deshacer / rehacer (medidas, color, textura, piezas ocultas)</dd>
                  <dt>Celular</dt><dd>1 dedo gira · 2 dedos desplazan y acercan · mantener presionado abre el menú · “Multi” suma piezas</dd>
                </dl>
              </div>
            )}
          </div>
          <div className="viewbar">
            <div className="seg" role="group" aria-label="Vista">
              {[['iso', 'Isométrica', 'Iso'], ['front', 'Frente', 'Frente'], ['side', 'Lado', 'Lado'], ['top', 'Arriba', 'Arriba']].map(([n, l, short]) => (
                <button key={n} title={l} onClick={() => setViewCmd({ name: n, t: Date.now() })}>{isPhone ? short : l}</button>
              ))}
            </div>
            <label className="explode" title="Vista explosionada: separa las piezas para ver cómo se arma">
              <svg className="explode-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 3v5M12 16v5M3 12h5M16 12h5" /></svg>
              <span>Vista explosionada</span>
              <input type="range" min="0" max="1" step="0.01" value={explode} onChange={(e) => setExplode(Number(e.target.value))} />
            </label>
          </div>
        </div>

        {menu && (
          <ContextMenu x={menu.x} y={menu.y} count={selIds.size} current={currentLook} hiddenCount={hiddenKeys.size} onClose={closeMenu} actions={menuActions} />
        )}
        {propsOpen && (
          <PropsDialog parts={propsParts} groups={propsGroups} scopeAll={!selIds.size} look={currentLook} textureName={currentLook.textureName} onClose={() => setPropsOpen(false)} />
        )}

        <div className="notices">
          {warns.map((n, i) => <div key={`w${i}`} className="notice warn">⚠ {n.text}</div>)}
          {/* las notas del mueble las dice Don Viruta, desde aquí (se puede arrastrar a otro lado) */}
          <div className="dv-dock" ref={setDockEl} />
        </div>
      </main>

      {/* ---------------- panel derecho ---------------- */}
      <aside className="right">
        <div className="tabs" role="tablist">
          {[['piezas', 'Piezas'], ['cortes', 'Cortes'], ['compras', 'Compras'], ['planos', 'Planos'], ['manual', 'Manual']].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
          ))}
          {!PUBLISHED && <ExportMenu className="in-tabs" onIfc={exportIfc} onRevit={exportRevit} onSkp={exportSkp} onCsv={exportCsv} onPricesCsv={() => download('precios-mobilabs.csv', pricesToCsv(priced))} onGoTab={setTab} />}
        </div>

        <div className="print-head">
          <h1>{type.name} · {cm(bw)} × {cm(bh)} × {cm(bd)} cm</h1>
          <p>
            {type.params.filter((p) => !p.visibleIf || p.visibleIf(values)).map((p) => {
              const v = values[p.key];
              const shown = p.type === 'sel' ? p.options.find((o) => o[0] === v)?.[1] : p.type === 'bool' ? (v ? 'sí' : 'no') : `${fmt(v)} ${p.unit}`;
              return `${p.label}: ${shown}`;
            }).join(' · ')}
          </p>
        </div>

        <div className={`tab-body ${tab === 'piezas' ? 'show' : ''}`}><CutList plans={plans} onHover={setHover} selectedKeys={fullKeys} partialKeys={partialKeys} onSelect={(g, add) => onPick(g.ids[0], { add })} scrollTo={scrollTo} /></div>
        <div className={`tab-body ${tab === 'cortes' ? 'show' : ''}`}><SheetPlans plans={plans} choice={settings.sheetChoice || {}} onChoice={(mat, c) => setSettings((s) => ({ ...s, sheetChoice: { ...(s.sheetChoice || {}), [mat]: c }, sheetCustom: { ...(s.sheetCustom || {}), [mat]: (s.sheetCustom || {})[mat] || { w: 122, l: 244 } } }))} custom={settings.sheetCustom || {}} onCustom={(mat, v) => setSettings((s) => ({ ...s, sheetCustom: { ...(s.sheetCustom || {}), [mat]: v } }))} /></div>
        <div className={`tab-body ${tab === 'planos' ? 'show' : ''}`}>{tab === 'planos' && <Planos drawing={drawing} spec={techSpec(model, plans, shop, type, values)} title={type.name} subtitle={`${cm(bw)} × ${cm(bh)} × ${cm(bd)} cm (ancho × alto × fondo)`} />}</div>
        <div className={`tab-body ${tab === 'manual' ? 'show' : ''}`}>{tab === 'manual' && <Manual manual={manual} title={type.name} images={stepImgs} groups={plans.groups} />}</div>
        <div className={`tab-body ${tab === 'compras' ? 'show' : ''}`}><Shopping title={type.name} shop={shop} priced={priced} onCopy={copy} copied={copied} onPrice={setPrice} onResetPrices={() => setPrices({})} onImportPrices={importPrices} onExportPrices={PUBLISHED ? null : () => download('precios-mobilabs.csv', pricesToCsv(priced))} /></div>
      </aside>

      {home && (
        <Home
          leaving={homeLeaving}
          user={user}
          local={{ typeId, thumb: isoImg, dims: `${cm(bw)} × ${cm(bh)} × ${cm(bd)} cm`, cloudName: cloud && cloud.typeId === typeId ? cloud.name : '', custom: !!store[typeId] && JSON.stringify(store[typeId]) !== JSON.stringify(defaultsFor(getType(typeId))) }}
          onContinueLocal={leaveHome}
          onOpenCloud={async (id) => { await openDesign(id); leaveHome(); }}
          onNew={async (id) => {
            const custom = store[id] && JSON.stringify(store[id]) !== JSON.stringify(defaultsFor(getType(id)));
            if (custom && !(cloud && cloud.typeId === id) && !(await ask({ title: 'Empezar uno nuevo', message: `Tienes un ${getType(id).name.toLowerCase()} sin guardar en este navegador. ¿Empezar uno nuevo y reemplazarlo?`, ok: 'Empezar nuevo', danger: true }))) return;
            setTypeId(id); setStore((s) => ({ ...s, [id]: defaultsFor(getType(id)) })); setLooksStore((l) => { const n = { ...l }; delete n[id]; return n; }); setCloud(null); leaveHome();
            virutaEmit('project_created', {});
          }}
          onPreset={(id, p) => { setTypeId(id); setStore((s) => ({ ...s, [id]: { ...defaultsFor(getType(id)), ...p.values } })); setCloud(null); leaveHome(); virutaEmit('project_created', { preset: p.name }); }}
          onIntent={(sg) => { virutaEmit('generation_started'); setTimeout(() => virutaEmit('generation_completed', { label: sg.label }), 700); setTypeId(sg.typeId); setStore((s) => ({ ...s, [sg.typeId]: { ...defaultsFor(getType(sg.typeId)), ...sg.values } })); setCloud(null); leaveHome(); }}
          onLogin={() => setAccDlg('auth')}
          onAllDesigns={() => setAccDlg('designs')}
          onInstall={isInstalled() ? null : installApp}
          onTutorial={() => { setHome(false); setTourOpen(true); }}
        />
      )}
      <DonVirutaAssistant
        hidden={home || tourOpen}
        dockEl={dockEl}
        warns={warns.map((n) => n.text)}
        notes={tips.map((n) => n.text)}
        onGoTab={(t) => { setTab(t); setMview('resultados'); }}
        onShowAlerts={() => { setMview('diseno'); setTimeout(() => { const el = document.querySelector('.notices .notice.warn'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }, 60); }}
        onTour={() => setTourOpen(true)}
      />
      {tourOpen && <Tour onClose={closeTour} />}
      <UiHost />
      {resetToken && <ResetDialog token={resetToken} onClose={clearResetParam} onDone={(u) => { setUser(u); clearResetParam(); setAccDlg('designs'); }} />}
      {(accDlg === 'auth' || accDlg === 'register') && <AuthDialog initial={accDlg === 'register' ? 'register' : 'login'} onClose={() => setAccDlg(null)} onDone={(u) => { setUser(u); setAccDlg(home ? null : 'designs'); }} />}
      {accDlg === 'save' && user && <SaveDialog suggested={`${type.name} ${cm(bw)} × ${cm(bh)} × ${cm(bd)}`} onClose={() => setAccDlg(null)} onSave={async (n) => { await saveNewDesign(n); setAccDlg(null); }} />}
      {accDlg === 'profile' && user && <ProfileDialog user={user} onClose={() => setAccDlg(null)} onSaved={(u) => { setUser(u); setAccDlg(null); }} />}
      {accDlg === 'designs' && user && <DesignsDialog onClose={() => setAccDlg(null)} onOpen={(id) => openDesign(id)} onSaveNew={saveNewDesign} currentId={cloud?.id} typeNames={typeNames} />}
      {accDlg === 'admin' && user?.isAdmin && <AdminDialog onClose={() => setAccDlg(null)} onOpenDesign={(id) => openDesign(id, true)} typeNames={typeNames} />}
      <nav className="mnav" aria-label="Secciones">
        {[['diseno', 'Diseño'], ['piezas', 'Piezas'], ['cortes', 'Cortes'], ['compras', 'Compras'], ['planos', 'Planos'], ['manual', 'Manual']].map(([id, label]) => {
          const active = id === 'diseno' ? mview === 'diseno' : mview === 'resultados' && tab === id;
          return (
            <button
              key={id}
              className={active ? 'on' : ''}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                if (id === 'diseno') setMview('diseno');
                else { setMview('resultados'); setTab(id); }
                window.scrollTo({ top: 0 });
              }}
            >
              <NavIcon id={id} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
