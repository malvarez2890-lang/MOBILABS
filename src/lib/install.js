/** Instalar MOBILABs como app: el aviso del navegador (Chrome, Edge, Android) o las instrucciones (iPhone, otros). */
let deferred = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}
export const onInstallChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
/** ¿Ya se está usando como app instalada? */
export const isInstalled = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** El navegador ofrece instalar con un clic. */
export const canPrompt = () => !!deferred;
/** Muestra el aviso de instalación del navegador. Devuelve 'accepted' | 'dismissed' | null (si no hay aviso). */
export async function promptInstall() {
  if (!deferred) return null;
  const e = deferred;
  deferred = null;
  e.prompt();
  try { return (await e.userChoice).outcome; } catch { return null; } finally { emit(); }
}
/** Texto de ayuda cuando el navegador no ofrece el aviso. */
export function installHelp() {
  if (isIOS()) return 'En Safari: toca el botón Compartir (el cuadrado con la flecha hacia arriba) y elige «Agregar a pantalla de inicio». Queda con su ícono, como cualquier app, y abre sin la barra del navegador.';
  return 'En Chrome o Edge: abre el menú (⋮) y elige «Instalar MOBILABs» (o «Guardar y compartir → Instalar»), o toca el ícono de instalar que aparece al final de la barra de direcciones. En el celular: menú → «Agregar a la pantalla principal».';
}
