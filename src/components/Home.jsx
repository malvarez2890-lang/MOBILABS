import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FURNITURE, buildFurniture } from '../lib/types.js';
import { interpret } from '../lib/intent.js';
import { api, fmtDate } from '../lib/account.js';
import { Icon } from './Icons.jsx';
import { homeMessage, randomTip } from '../lib/viruta.js';
import { DonVirutaWelcome } from './DonViruta.jsx';
import { GROUPS, ORDER } from '../lib/categories.js';
import { NOVEDADES } from '../lib/novedades.js';
import { ask } from '../lib/ui.js';

const EXAMPLES = ['mesa redonda para 6', 'rack de TV de 180 con puertas', 'escritorio con cajonera en MDF', 'estante de 1,2 m con ruedas', 'credenza para tocadiscos con patas cónicas'];

// imágenes 3D de cada mueble (se generan con `npm run renders`); si falta alguna, se usa el ícono
const RENDERS = Object.fromEntries(Object.entries(import.meta.glob('../assets/furniture/*.webp', { eager: true, import: 'default' })).map(([f, url]) => [f.split('/').pop().replace('.webp', ''), url]));

/** Imagen del mueble con proporción fija (no mueve la página al cargar). */
function FurnitureImg({ id, size = 44, className = '' }) {
  return (
    <span className={`fimg ${className}`}>
      {RENDERS[id] ? <img src={RENDERS[id]} alt="" loading="lazy" decoding="async" width="560" height="420" /> : <Icon id={id} size={size} />}
    </span>
  );
}

/** Ventana con los modelos de un mueble: el básico o uno de los modelos listos. */
function ModelsModal({ type, onClose, onNew, onPreset }) {
  const ref = useRef(null);
  const models = useMemo(() => type.presets.map((p) => {
    const m = buildFurniture(type.id, p.values);
    const d = m.bbox.dims.map((x) => Math.round(x / 10 * 10) / 10).map((x) => String(x).replace('.', ','));
    return { p, dims: m.error ? '' : `${d[0]} × ${d[1]} × ${d[2]} cm` };
  }), [type]);
  useEffect(() => {
    ref.current?.querySelector('.hm-def')?.focus({ preventScroll: true });
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="hm-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="hm" ref={ref} role="dialog" aria-modal="true" aria-label={type.name}>
        <button className="hm-x" onClick={onClose} aria-label="Cerrar">×</button>
        <FurnitureImg id={type.id} size={72} className="hm-img" />
        <div className="hm-body">
          <h3>{type.name}</h3>
          <p className="hm-desc">{type.desc}</p>
          <button className="hm-def" onClick={() => onNew(type.id)}><b>Empezar con el modelo básico</b><span>Lo ajustas a tu gusto con las medidas</span></button>
          <h4>Modelos listos ({type.presets.length})</h4>
          <ul className="hm-list">
            {models.map(({ p, dims }) => (
              <li key={p.name}><button onClick={() => onPreset(type.id, p)}><b>{p.name}</b>{dims && <small>{dims}</small>}</button></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Novedades de MOBILABs. */
function NewsModal({ onClose }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="hm-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="hm news" role="dialog" aria-modal="true" aria-label="Novedades">
        <button className="hm-x" onClick={onClose} aria-label="Cerrar">×</button>
        <div className="hm-body">
          <h3>Novedades</h3>
          {NOVEDADES.map((n) => (
            <section key={n.fecha}>
              <h4>{n.fecha}</h4>
              <ul className="news-list">{n.items.map((t) => <li key={t}>{t}</li>)}</ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Pantalla de inicio: buscador con Don Viruta, tus proyectos y los muebles agrupados con su imagen 3D. */
export default function Home({ leaving, user, local, onContinueLocal, onOpenCloud, onNew, onPreset, onIntent, onLogin, onAllDesigns, onInstall, onTutorial }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('todos');
  const [pick, setPick] = useState(null);
  const [news, setNews] = useState(false);
  const pickType = FURNITURE.find((f) => f.id === pick);
  const [designs, setDesigns] = useState(null);
  const sugg = useMemo(() => interpret(q), [q]);
  const loadDesigns = () => api('/designs').then((r) => setDesigns(r.designs)).catch(() => setDesigns([]));
  useEffect(() => {
    if (!user) { setDesigns(null); return; }
    loadDesigns();
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const typeName = (id) => FURNITURE.find((f) => f.id === id)?.name || id;
  const first = (user?.name || '').split(' ')[0];
  // Don Viruta: un mensaje por visita, según lo que hace el usuario. Aparece al tiro (sin esperar a la nube) y,
  // si había cuenta, se ajusta una sola vez cuando llegan sus diseños.
  const typeNames = useMemo(() => Object.fromEntries(FURNITURE.map((f) => [f.id, f.name])), []);
  const makeMsg = (ds) => homeMessage({ name: user?.name, user, local: local && { typeName: typeName(local.typeId), dims: local.dims, custom: local.custom }, designs: ds || [], typeNames });
  const [msg, setMsg] = useState(() => makeMsg([]));
  const refined = useRef(false);
  useEffect(() => {
    if (!user || designs === null || refined.current) return;
    refined.current = true;
    if (designs.length) setMsg(makeMsg(designs));
  }, [user, designs]); // eslint-disable-line react-hooks/exhaustive-deps

  // acciones sobre un diseño guardado
  const rename = async (d) => {
    const n = await ask({ title: 'Renombrar diseño', message: 'Escribe el nuevo nombre:', input: d.name, ok: 'Guardar' });
    if (!n) return;
    try { await api(`/designs/${d.id}`, { method: 'PUT', body: { name: n } }); loadDesigns(); } catch (e) { ask({ title: 'No se pudo renombrar', message: e.message, ok: 'Entendido', cancel: false }); }
  };
  const duplicate = async (d) => {
    try {
      const { design } = await api(`/designs/${d.id}`);
      await api('/designs', { method: 'POST', body: { name: `${d.name} (copia)`.slice(0, 120), typeId: design.typeId, data: design.data } });
      loadDesigns();
    } catch (e) { ask({ title: 'No se pudo duplicar', message: e.message, ok: 'Entendido', cancel: false }); }
  };
  const remove = async (d) => {
    if (!(await ask({ title: 'Borrar diseño', message: `¿Borrar «${d.name}»? No se puede deshacer.`, ok: 'Borrar', danger: true }))) return;
    try { await api(`/designs/${d.id}`, { method: 'DELETE' }); loadDesigns(); } catch (e) { ask({ title: 'No se pudo borrar', message: e.message, ok: 'Entendido', cancel: false }); }
  };

  const ids = group === 'todos' ? ORDER : GROUPS.find((g) => g.id === group)?.types || ORDER;
  const types = ids.map((id) => FURNITURE.find((f) => f.id === id)).filter(Boolean);
  const hasProjects = !!local || (user && designs && designs.length > 0);

  return (
    <div className={`home ${leaving ? 'leaving' : ''}`} role="region" aria-label="Inicio">
      <div className="home-in">
        <DonVirutaWelcome name={first} msg={msg} onOther={() => setMsg(randomTip())}>
          <form className="home-search" onSubmit={(e) => { e.preventDefault(); if (sugg[0]) onIntent(sugg[0]); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Describe el mueble que quieres diseñar… (ej.: mesa redonda para 6)" aria-label="Describe el mueble que quieres diseñar" autoFocus />
            <button className="btn primary" disabled={!sugg.length}>Diseñar →</button>
          </form>
          {q && (
            <div className="home-sugg">
              {sugg.length ? sugg.map((s) => (
                <button key={s.typeId} onClick={() => onIntent(s)}><Icon id={s.typeId} size={22} /><b>{s.label}</b><span>{s.detail}</span></button>
              )) : <em>No reconocí el mueble. Prueba con “mesa”, “estante”, “escritorio”, “rack de TV”, “credenza”…</em>}
            </div>
          )}
          {!q && <div className="home-ex">{EXAMPLES.map((e) => <button key={e} onClick={() => setQ(e)}>{e}</button>)}</div>}
        </DonVirutaWelcome>

        {!user && (
          <div className="home-guest">
            <span>Estás <b>sin cuenta</b>: tus diseños quedan solo en este navegador.</span>
            <button className="btn small primary" onClick={onLogin}>Entrar o crear cuenta</button>
          </div>
        )}

        {hasProjects && (
          <section className="home-sec" aria-label="Tus proyectos">
            <div className="home-sec-h"><h3>Tus proyectos</h3>{user && designs?.length > 0 && <button className="linkish" onClick={onAllDesigns}>Ver todos</button>}</div>
            <div className="proj-grid">
              {local && (
                <button className="proj feat" onClick={onContinueLocal}>
                  <span className="proj-img">{local.thumb ? <img src={local.thumb} alt="" /> : <Icon id={local.typeId} size={64} />}</span>
                  <span className="proj-t">
                    <small className="proj-tag">Donde quedaste</small>
                    <b>{local.cloudName || typeName(local.typeId)}</b>
                    <span>{typeName(local.typeId)} · {local.dims}</span>
                    <em>{local.cloudName ? 'Guardado en tu cuenta' : 'Último diseño en este navegador'}</em>
                    <i className="proj-go">Continuar →</i>
                  </span>
                </button>
              )}
              {user && designs === null && <p className="muted small">Cargando tus diseños…</p>}
              {user && designs?.slice(0, local ? 5 : 6).map((d) => (
                <div className="proj" key={d.id}>
                  <button className="proj-open" onClick={() => onOpenCloud(d.id)} aria-label={`Abrir ${d.name}`}>
                    <span className="proj-img">{d.thumb ? <img src={d.thumb} alt="" loading="lazy" /> : <Icon id={d.typeId} size={48} />}</span>
                    <span className="proj-t"><b>{d.name}</b><span>{typeName(d.typeId)}</span><em>{fmtDate(d.updatedAt)}</em></span>
                  </button>
                  <div className="proj-acts" role="group" aria-label={`Acciones de ${d.name}`}>
                    <button onClick={() => rename(d)}>Renombrar</button>
                    <button onClick={() => duplicate(d)}>Duplicar</button>
                    <button className="del" onClick={() => remove(d)}>Borrar</button>
                  </div>
                </div>
              ))}
            </div>
            {user && designs && designs.length === 0 && <p className="muted small">Todavía no guardas diseños en la nube: usa el botón Guardar del diseñador.</p>}
          </section>
        )}

        <section className="home-sec" aria-label="Empezar un mueble nuevo">
          <div className="home-sec-h"><h3>Empezar un mueble nuevo</h3></div>
          <div className="chips" role="tablist" aria-label="Tipos de mueble">
            {[{ id: 'todos', name: 'Todos', types: ORDER }, ...GROUPS].map((g) => (
              <button key={g.id} role="tab" aria-selected={group === g.id} className={group === g.id ? 'on' : ''} onClick={() => setGroup(g.id)}>{g.name}<small>{g.types.length}</small></button>
            ))}
          </div>
          <div className="fgrid">
            {types.map((f) => (
              <button key={f.id} className="fcard" data-type={f.id} onClick={() => setPick(f.id)}>
                <FurnitureImg id={f.id} />
                <span className="fcard-t"><b>{f.name}</b><small>{f.desc}</small><em>{f.presets.length + 1} modelos</em></span>
              </button>
            ))}
          </div>
        </section>

        <footer className="home-foot">
          <button onClick={onTutorial}>Tutorial</button>
          {onInstall && <button onClick={onInstall}>Instalar como app</button>}
          <button onClick={() => setNews(true)}>Novedades</button>
          {user && <button onClick={onAllDesigns}>Todos mis diseños</button>}
          <span>MOBILABs · diseña · cubica · compra · arma</span>
        </footer>
      </div>

      {pickType && <ModelsModal type={pickType} onClose={() => setPick(null)} onNew={onNew} onPreset={onPreset} />}
      {news && <NewsModal onClose={() => setNews(false)} />}
    </div>
  );
}
