/** Agrupación de los muebles en el inicio (un mueble puede estar en más de un grupo). */
export const GROUPS = [
  { id: 'almacenar', name: 'Almacenar', types: ['estante', 'librero', 'estanteTaller', 'mural'] },
  { id: 'mesas', name: 'Mesas y sillas', types: ['mesa', 'arrimo', 'escritorio', 'silla', 'mesaCentro'] },
  { id: 'musica', name: 'Música y TV', types: ['vinilos', 'disqueria', 'exhibidor', 'carro', 'tocadiscos', 'credenza', 'rackTv'] },
  { id: 'terraza', name: 'Terraza y jardín', types: ['banca', 'sofa', 'plantas'] },
  { id: 'taller', name: 'Taller', types: ['bancoTrabajo', 'estanteTaller', 'mural'] },
];
/** Orden de la vista "Todos": cada mueble una sola vez, siguiendo los grupos. */
export const ORDER = [...new Set(GROUPS.flatMap((g) => g.types))];
