/**
 * Estado del selector «2D | 3D» de la trayectoria. Puro: la app aplica las acciones que devuelve
 * (cargar el módulo con import(), crear o destruir la vista 3D). La 2D es la vista por defecto y
 * la de reserva: si la 3D no se puede cargar o no hay WebGL, se queda la 2D con un mensaje.
 */

export type VistaTrayectoria = '2d' | '3d';

export interface EstadoVista {
  /** La que eligió el alumno. */
  pedida: VistaTrayectoria;
  /** La que se ve (la 3D solo cuando su módulo está cargado). */
  visible: VistaTrayectoria;
  carga: 'sin-cargar' | 'cargando' | 'lista' | 'no-disponible';
  mensaje: string | null;
}

export type EventoVista =
  | { tipo: 'elegir'; vista: VistaTrayectoria }
  /** El módulo de la 3D (three.js) ha llegado. */
  | { tipo: 'cargada' }
  /** No se pudo cargar el módulo (sin conexión) o crear la vista (sin WebGL). */
  | { tipo: 'fallo' };

export type AccionVista = 'cargar' | 'crear3d' | 'destruir3d';

export const MENSAJE_SIN_3D = 'La vista 3D no está disponible en este navegador';

export const ESTADO_VISTA_INICIAL: EstadoVista = Object.freeze({ pedida: '2d', visible: '2d', carga: 'sin-cargar', mensaje: null }) as EstadoVista;

export function siguienteVista(e: EstadoVista, ev: EventoVista): { estado: EstadoVista; acciones: AccionVista[] } {
  switch (ev.tipo) {
    case 'elegir': {
      if (ev.vista === '2d') {
        return { estado: { ...e, pedida: '2d', visible: '2d', mensaje: e.carga === 'no-disponible' ? e.mensaje : null }, acciones: e.visible === '3d' ? ['destruir3d'] : [] };
      }
      if (e.carga === 'no-disponible') return { estado: { ...e, pedida: '2d', visible: '2d', mensaje: MENSAJE_SIN_3D }, acciones: [] };
      if (e.visible === '3d') return { estado: e, acciones: [] };
      if (e.carga === 'sin-cargar') return { estado: { ...e, pedida: '3d', carga: 'cargando', mensaje: null }, acciones: ['cargar'] };
      if (e.carga === 'cargando') return { estado: { ...e, pedida: '3d' }, acciones: [] };
      return { estado: { ...e, pedida: '3d', visible: '3d', mensaje: null }, acciones: ['crear3d'] };
    }
    case 'cargada': {
      if (e.carga !== 'cargando') return { estado: e, acciones: [] };
      if (e.pedida === '3d') return { estado: { ...e, carga: 'lista', visible: '3d' }, acciones: ['crear3d'] };
      return { estado: { ...e, carga: 'lista' }, acciones: [] };
    }
    case 'fallo':
      return {
        estado: { pedida: '2d', visible: '2d', carga: 'no-disponible', mensaje: MENSAJE_SIN_3D },
        acciones: e.visible === '3d' ? ['destruir3d'] : [],
      };
  }
}

/**
 * Carga el módulo de la 3D sin lanzar nunca: si el import() falla (sin conexión y el trozo no está en
 * la caché, o un fallo del navegador), da null y la app se queda con la 2D.
 */
export async function cargarVista3d<T>(importar: () => Promise<T>): Promise<T | null> {
  try {
    return await importar();
  } catch (err) {
    console.warn('No se ha podido cargar la vista 3D:', err);
    return null;
  }
}

/** Crea la vista sin propagar el error (sin WebGL, contexto perdido…): null si falla. */
export function crearSinFallar<V>(crear: () => V): V | null {
  try {
    return crear();
  } catch (err) {
    console.warn('La vista 3D no se puede crear:', err);
    return null;
  }
}
