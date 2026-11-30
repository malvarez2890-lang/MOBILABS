import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AVATAR, poseUrl } from '../lib/viruta.js';
import { EVENTS, STATES, statePose, virutaListen, virutaEmit, oficioTip, loadOpen, saveOpen, loadPos, savePos } from '../lib/donViruta.js';

/** DonVirutaAvatar: el rostro de Don Viruta en un círculo (para el asistente flotante). */
export function DonVirutaAvatar({ size = 60, className = '' }) {
  return <span className={`dv-avatar ${className}`} style={{ width: size, height: size }}><img src={AVATAR} alt="" width={size} height={size} /></span>;
}

/** DonVirutaMessage: pose de cuerpo entero + mensaje; al cambiar de pose se funde suave. */
export function DonVirutaMessage({ pose, text, size = 92, children }) {
  return (
    <div className="dv-msg">
      <img key={pose} className="dv-pose" src={pose} alt="" style={{ height: size }} />
      <div className="dv-msg-t">
        <p key={text} aria-live="polite">{text}</p>
        {children}
      </div>
    </div>
  );
}

/** DonVirutaWelcome: banner de bienvenida del inicio. Personaje a la izquierda; saludo, mensaje y buscador a la derecha. */
export function DonVirutaWelcome({ name, msg, onOther, children }) {
  return (
    <header className="dv-welcome">
      <div className="dv-welcome-fig">{msg && <img key={msg.pose} src={poseUrl(msg.pose)} alt="Don Viruta, maestro carpintero" />}</div>
      <div className="dv-welcome-body">
        <span className="dv-eyebrow">Don Viruta — tu maestro carpintero</span>
        <h1>{name ? `¡Hola, ${name}!` : '¡Hola!'}</h1>
        <p className="dv-welcome-sub">¿Qué vamos a construir hoy?</p>
        {children}
        {msg && (
          <p className="dv-welcome-tip" aria-live="polite">
            <span key={msg.text}>«{msg.text}»</span>
            <button className="linkish" onClick={onOther}>Otro consejo ↻</button>
          </p>
        )}
      </div>
    </header>
  );
}

const QUICK = [
  ['cortes', 'Ver cortes'],
  ['compras', 'Lista de compras'],
  ['planos', 'Planos'],
  ['manual', 'Manual de armado'],
];
const IDLE_MS = 4 * 60 * 1000;

/**
 * DonVirutaAssistant: asistente flotante del editor (esquina inferior derecha; en el teléfono, panel inferior).
 * Escucha los eventos de la app (virutaEmit) y muestra la pose y el mensaje que corresponde.
 * warns / notes: alertas y notas reales del modelo; onGoTab, onShowAlerts, onTour: acciones rápidas.
 */
export function DonVirutaAssistant({ hidden, warns = [], notes = [], dockEl, onGoTab, onShowAlerts, onTour }) {
  const [open, setOpen] = useState(loadOpen);
  const [cur, setCur] = useState(() => ({ state: 'welcome', text: STATES.welcome.msgs[0], pose: statePose('welcome') }));
  const [unread, setUnread] = useState(false);
  const [peek, setPeek] = useState(null);
  const [react, setReact] = useState(0);
  const [pos, setPos] = useState(loadPos); // null = en su lugar (bajo el visor); {fx, fy} = donde lo dejó el usuario
  const [drag, setDrag] = useState(null); // {x, y} mientras se arrastra
  const [dockOk, setDockOk] = useState(false); // el lugar bajo el visor está a la vista
  const [noteI, setNoteI] = useState(0);
  const [anchor, setAnchor] = useState(null); // rectángulo del avatar al abrir el panel
  const [, force] = useState(0);
  const lastPop = useRef(0);
  const pending = useRef(null); // mensaje que llegó mientras el asistente estaba oculto (p. ej. durante la transición desde el inicio)
  const openRef = useRef(open);
  openRef.current = open;
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const panelRef = useRef(null);
  const btnRef = useRef(null);
  const dragged = useRef(false);

  const toggle = (v) => {
    if (v && btnRef.current) setAnchor(btnRef.current.getBoundingClientRect());
    setOpen(v); saveOpen(v); if (v) { setUnread(false); setPeek(null); }
  };

  // eventos de la app
  useEffect(() => virutaListen(({ type, data }) => {
    const r = EVENTS[type](data);
    setCur({ state: r.state, text: r.text, pose: statePose(r.state) });
    if (['saved', 'finished', 'working'].includes(r.state)) setReact((n) => n + 1);
    if (hiddenRef.current && r.pop) { pending.current = { text: r.text, at: Date.now() }; return; }
    if (openRef.current || hiddenRef.current || !r.pop) { if (!openRef.current && r.alert) setUnread(true); return; }
    const now = Date.now();
    if (!r.alert && now - lastPop.current < 6000) { setUnread(true); return; }
    lastPop.current = now;
    setUnread(true);
    setPeek({ text: r.text, at: now });
  }), []);
  // al aparecer, muestra el mensaje reciente que quedó pendiente
  useEffect(() => {
    if (hidden) return undefined;
    const p = pending.current; pending.current = null;
    if (!p || Date.now() - p.at > 6000 || openRef.current) return undefined;
    const id = setTimeout(() => { lastPop.current = Date.now(); setUnread(true); setPeek({ text: p.text, at: Date.now() }); }, 700);
    return () => clearTimeout(id);
  }, [hidden]);
  // en el teléfono se ubica sobre la barra de secciones, mida lo que mida
  useEffect(() => {
    if (hidden) return undefined;
    const nav = document.querySelector('.mnav');
    if (!nav || typeof ResizeObserver === 'undefined') return undefined;
    const set = () => document.documentElement.style.setProperty('--mnav-h', `${nav.offsetHeight}px`);
    const ro = new ResizeObserver(set); ro.observe(nav); set();
    return () => ro.disconnect();
  }, [hidden]);
  // ¿se ve su lugar bajo el visor? (en el teléfono, en "Resultados" no se ve y queda flotando)
  useEffect(() => {
    if (!dockEl || typeof ResizeObserver === 'undefined') { setDockOk(!!dockEl); return undefined; }
    // en el teléfono vertical su lugar queda al final de la lista de propiedades (fuera de la vista): ahí va flotando
    const set = () => setDockOk(dockEl.offsetParent !== null && dockEl.getBoundingClientRect().width > 0 && !window.matchMedia('(max-width: 760px) and (orientation: portrait)').matches);
    window.addEventListener('resize', set);
    const ro = new ResizeObserver(set); ro.observe(dockEl); set();
    const mo = new MutationObserver(set); mo.observe(document.querySelector('.app') || document.body, { attributes: true, attributeFilter: ['data-mview'] });
    return () => { ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', set); };
  }, [dockEl]);
  useEffect(() => { const r = () => force((n) => n + 1); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);
  useEffect(() => { setNoteI(0); }, [notes.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  // el globo se va solo
  useEffect(() => { if (!peek) return undefined; const id = setTimeout(() => setPeek(null), 6000); return () => clearTimeout(id); }, [peek]);
  // sin actividad: cambia a la pose relajada, sin interrumpir
  useEffect(() => {
    if (hidden) return undefined;
    let id;
    const arm = () => { clearTimeout(id); id = setTimeout(() => virutaEmit('idle'), IDLE_MS); };
    arm();
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
    return () => { clearTimeout(id); window.removeEventListener('pointerdown', arm, true); window.removeEventListener('keydown', arm, true); };
  }, [hidden]);
  // teclado: Escape minimiza; al abrir, el foco va al panel
  useEffect(() => {
    if (!open || hidden) return undefined;
    panelRef.current?.querySelector('.dv-close')?.focus({ preventScroll: true });
    const k = (e) => { if (e.key === 'Escape' && !document.querySelector('.dlg-back')) { toggle(false); btnRef.current?.focus(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, hidden]); // eslint-disable-line react-hooks/exhaustive-deps

  // arrastrar el avatar a cualquier parte; si se suelta sobre su lugar (bajo el visor), vuelve ahí
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const sx = e.clientX; const sy = e.clientY;
    let moving = false;
    let last = { x: sx, y: sy };
    dragged.current = false;
    const move = (ev) => {
      if (!moving && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moving = true;
      dragged.current = true;
      ev.preventDefault();
      last = { x: ev.clientX, y: ev.clientY };
      setDrag({ x: ev.clientX, y: ev.clientY, overDock: overDock(ev.clientX, ev.clientY) });
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!moving) return;
      const { x, y } = last; // la última posición del arrastre (pointercancel no trae coordenadas)
      const next = overDock(x, y) ? null : { fx: x / window.innerWidth, fy: y / window.innerHeight };
      setPos(next); savePos(next); setDrag(null);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const overDock = (x, y) => {
    if (!dockEl || !dockOk) return false;
    const r = dockEl.getBoundingClientRect();
    return x >= r.left - 20 && x <= r.right + 20 && y >= r.top - 30 && y <= r.bottom + 30;
  };
  const onFabClick = () => { if (dragged.current) { dragged.current = false; return; } toggle(true); };
  const onFabKey = (e) => { // con el teclado también se puede devolver a su lugar
    if ((e.key === 'Home' || e.key === 'Inicio') && pos) { setPos(null); savePos(null); }
  };

  if (hidden) return null;
  const hasAlert = warns.length > 0;
  const docked = !pos && dockOk && !drag;
  const go = (t) => { onGoTab(t); if (window.matchMedia('(max-width: 760px)').matches) toggle(false); };
  const note = notes.length ? notes[Math.min(noteI, notes.length - 1)] : null;

  const fab = (size) => (
    <button
      ref={btnRef}
      className={`dv-fab ${react ? 'react' : ''}`}
      key={react}
      onPointerDown={onPointerDown}
      onClick={onFabClick}
      onKeyDown={onFabKey}
      aria-label="Abrir a Don Viruta, tu maestro carpintero (puedes arrastrarlo)"
      aria-expanded={open}
      data-tip={docked ? 'Ábreme o arrástrame donde quieras' : '¿Necesitas una mano, maestro?'}
    >
      <DonVirutaAvatar size={size} />
      {(unread || hasAlert) && <i className={`dv-dot ${hasAlert ? 'warn' : ''}`} aria-hidden="true" />}
    </button>
  );

  // en su lugar: bajo el visor, diciendo las notas del mueble
  const dockView = docked && dockEl && createPortal(
    <div className="dv-docked">
      {fab(48)}
      <div className={`dv-say ${peek ? 'news' : ''}`} aria-live="polite">
        {peek ? (
          <p key={peek.at}>{peek.text}</p>
        ) : note ? (
          <>
            <p key={note}>{note}</p>
            {notes.length > 1 && (
              <span className="dv-pager">
                <button onClick={() => setNoteI((i) => (i - 1 + notes.length) % notes.length)} aria-label="Nota anterior">‹</button>
                <small>{Math.min(noteI, notes.length - 1) + 1}/{notes.length}</small>
                <button onClick={() => setNoteI((i) => (i + 1) % notes.length)} aria-label="Nota siguiente">›</button>
              </span>
            )}
          </>
        ) : <p key={cur.text}>{cur.text}</p>}
      </div>
    </div>,
    dockEl,
  );

  // flotando: donde lo dejó el usuario (o en la esquina si su lugar no se ve)
  const vw = window.innerWidth; const vh = window.innerHeight;
  const at = drag || (pos && { x: pos.fx * vw, y: pos.fy * vh });
  const half = 30;
  const floatStyle = at ? { left: Math.min(vw - half * 2 - 4, Math.max(4, at.x - half)), top: Math.min(vh - half * 2 - 4, Math.max(4, at.y - half)), right: 'auto', bottom: 'auto' } : undefined;
  const floatLeft = at ? at.x < vw / 2 : false;

  // el panel se abre junto al avatar, hacia donde haya espacio (en el teléfono es una hoja inferior: lo maneja el CSS)
  let panelStyle;
  if (anchor) {
    const right = anchor.left + anchor.width / 2 > vw / 2;
    const below = anchor.top + anchor.height / 2 < vh / 2;
    panelStyle = {
      ...(right ? { right: Math.max(8, vw - anchor.right) } : { left: Math.max(8, anchor.left) }),
      ...(below ? { top: anchor.bottom + 8, maxHeight: vh - anchor.bottom - 16 } : { bottom: Math.max(8, vh - anchor.top + 8), maxHeight: anchor.top - 16 }),
    };
  }
  return (
    <div className={`dv ${open ? 'is-open' : ''}`}>
      {open && (
        <>
          <div className="dv-scrim" onClick={() => toggle(false)} aria-hidden="true" />
          <section className="dv-panel" ref={panelRef} style={panelStyle} role="dialog" aria-label="Don Viruta, tu maestro carpintero">
            <header className="dv-head">
              <DonVirutaAvatar size={40} />
              <div><b>Don Viruta</b><small>Tu maestro carpintero</small></div>
              <button className="dv-close" onClick={() => { toggle(false); btnRef.current?.focus(); }} aria-label="Minimizar asistente" title="Minimizar">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </header>
            <div className="dv-body">
              <DonVirutaMessage pose={hasAlert && cur.state !== 'tip' ? statePose('error') : cur.pose} text={cur.text} />
              {hasAlert && (
                <div className="dv-sec warn">
                  <b>Lo que no me cuadra</b>
                  <ul>{warns.slice(0, 3).map((w) => <li key={w}>{w}</li>)}</ul>
                  {warns.length > 3 && <small>y {warns.length - 3} más…</small>}
                  <button className="dv-link" onClick={() => { onShowAlerts(); if (window.matchMedia('(max-width: 760px)').matches) toggle(false); }}>Ver alertas en el modelo →</button>
                </div>
              )}
              {notes.length > 0 && (
                <div className="dv-sec">
                  <b>Notas de tu mueble</b>
                  <ul>{notes.map((w) => <li key={w}>{w}</li>)}</ul>
                </div>
              )}
              <div className="dv-quick" role="group" aria-label="Acciones rápidas">
                {QUICK.map(([t, l]) => <button key={t} onClick={() => go(t)}>{l}</button>)}
                <button onClick={() => { const t = oficioTip(); setCur({ state: 'tip', text: t.text, pose: t.pose }); }}>Otro consejo ↻</button>
                <button onClick={() => { toggle(false); onTour(); }}>Ver tutorial</button>
                {pos && <button onClick={() => { setPos(null); savePos(null); toggle(false); }}>Volver a mi lugar</button>}
              </div>
            </div>
          </section>
        </>
      )}
      {dockView}
      {!open && !docked && (
        <div className={`dv-float ${drag ? 'dragging' : ''} ${drag?.overDock ? 'over-dock' : ''} ${floatLeft ? 'on-left' : ''}`} style={floatStyle}>
          {peek && !drag && (
            <div className="dv-peek" role="status" key={peek.at}>
              <p>{peek.text}</p>
              <button onClick={() => setPeek(null)} aria-label="Cerrar mensaje">×</button>
            </div>
          )}
          {fab(60)}
        </div>
      )}
    </div>
  );
}
