import { describe, it, expect } from 'vitest';
import { ESTADO_VISTA_INICIAL, MENSAJE_SIN_3D, siguienteVista, type EstadoVista } from '../../../src/ui/visor3d/vista';

const pasar = (e: EstadoVista, ...eventos: Parameters<typeof siguienteVista>[1][]) => {
  const acciones: string[] = [];
  for (const ev of eventos) { const r = siguienteVista(e, ev); e = r.estado; acciones.push(...r.acciones); }
  return { estado: e, acciones };
};

describe('siguienteVista: selector «2D | 3D»', () => {
  it('empieza en 2D sin cargar nada', () => {
    expect(ESTADO_VISTA_INICIAL).toEqual({ pedida: '2d', visible: '2d', carga: 'sin-cargar', mensaje: null });
  });

  it('la primera vez que se pide la 3D se carga (import()) y, al llegar, se crea y se ve', () => {
    const a = pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '3d' });
    expect(a.acciones).toEqual(['cargar']);
    expect(a.estado).toMatchObject({ pedida: '3d', visible: '2d', carga: 'cargando' });
    const b = pasar(a.estado, { tipo: 'cargada' });
    expect(b.acciones).toEqual(['crear3d']);
    expect(b.estado).toMatchObject({ visible: '3d', carga: 'lista' });
  });

  it('volver a 2D destruye la 3D; volver a 3D la crea otra vez sin recargar el módulo', () => {
    const a = pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '3d' }, { tipo: 'cargada' }, { tipo: 'elegir', vista: '2d' });
    expect(a.acciones).toEqual(['cargar', 'crear3d', 'destruir3d']);
    expect(a.estado.visible).toBe('2d');
    const b = pasar(a.estado, { tipo: 'elegir', vista: '3d' });
    expect(b.acciones).toEqual(['crear3d']);
    expect(b.estado.visible).toBe('3d');
  });

  it('elegir la vista que ya se ve no hace nada; pedir 3D dos veces mientras carga no carga dos veces', () => {
    expect(pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '2d' }).acciones).toEqual([]);
    expect(pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '3d' }, { tipo: 'elegir', vista: '3d' }).acciones).toEqual(['cargar']);
  });

  it('si el alumno vuelve a 2D mientras carga, al llegar el módulo no se cambia de vista', () => {
    const a = pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '3d' }, { tipo: 'elegir', vista: '2d' }, { tipo: 'cargada' });
    expect(a.acciones).toEqual(['cargar']);
    expect(a.estado).toMatchObject({ visible: '2d', pedida: '2d', carga: 'lista' });
  });

  it('si falla la carga o no hay WebGL: se queda la 2D con el mensaje y no se vuelve a intentar', () => {
    const a = pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '3d' }, { tipo: 'fallo' });
    expect(a.estado).toEqual({ pedida: '2d', visible: '2d', carga: 'no-disponible', mensaje: MENSAJE_SIN_3D });
    expect(MENSAJE_SIN_3D).toBe('La vista 3D no está disponible en este navegador');
    const b = pasar(a.estado, { tipo: 'elegir', vista: '3d' });
    expect(b.acciones).toEqual([]);
    expect(b.estado.visible).toBe('2d');
    expect(b.estado.mensaje).toBe(MENSAJE_SIN_3D);
  });

  it('un fallo al crear la vista con la 3D ya visible la destruye y vuelve a la 2D', () => {
    const a = pasar(ESTADO_VISTA_INICIAL, { tipo: 'elegir', vista: '3d' }, { tipo: 'cargada' }, { tipo: 'fallo' });
    expect(a.acciones).toEqual(['cargar', 'crear3d', 'destruir3d']);
    expect(a.estado.visible).toBe('2d');
  });
});

describe('carga de la 3D sin excepciones', () => {
  it('cargarVista3d: si el import() falla (sin conexión), da null y no lanza', async () => {
    const { cargarVista3d } = await import('../../../src/ui/visor3d/vista');
    const fallo = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
    await expect(cargarVista3d(fallo)).resolves.toBeNull();
    const modulo = { crearVisor3d: () => ({}) };
    await expect(cargarVista3d(() => Promise.resolve(modulo))).resolves.toBe(modulo);
  });

  it('crearSinFallar: si crear la vista lanza (sin WebGL), da null', async () => {
    const { crearSinFallar } = await import('../../../src/ui/visor3d/vista');
    expect(crearSinFallar(() => { throw new Error('Sin WebGL 2'); })).toBeNull();
    expect(crearSinFallar(() => 7)).toBe(7);
  });
});
