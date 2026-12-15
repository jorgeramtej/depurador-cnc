/**
 * Uso sin conexión. `sw.js` (lo genera herramientas/plugin-sin-conexion.ts al compilar) guarda la aplicación
 * entera en la primera visita. Una versión nueva no interrumpe la clase: espera a que se cierren todas las
 * páginas abiertas y entra en la siguiente apertura.
 * No se activa en desarrollo ni en la copia para USB (file://), que ya lleva todo en un fichero.
 */
export const MENSAJE_LISTA = 'Ya puedes usar el depurador sin conexión en este equipo.';
export const MENSAJE_NUEVA = 'Hay una versión nueva: cierra todas las páginas del depurador y vuelve a abrirlo para usarla.';

export function activarSinConexion(avisar: (mensaje: string) => void, activo = import.meta.env.PROD): void {
  if (!activo || !('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const registrar = async () => {
    try {
      const habia = navigator.serviceWorker.controller !== null;
      const registro = await navigator.serviceWorker.register('./sw.js');
      if (registro.waiting && habia) avisar(MENSAJE_NUEVA);
      const seguir = (sw: ServiceWorker | null) => sw?.addEventListener('statechange', () => {
        if (sw.state === 'installed') avisar(habia ? MENSAJE_NUEVA : MENSAJE_LISTA);
      });
      seguir(registro.installing);
      registro.addEventListener('updatefound', () => seguir(registro.installing));
    } catch { /* sin permiso o sin red: la aplicación funciona igual mientras haya conexión */ }
  };
  if (document.readyState === 'complete') void registrar();
  else window.addEventListener('load', () => void registrar(), { once: true });
}
