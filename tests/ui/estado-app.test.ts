// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLAVE_ALMACENAMIENTO, analizarTodo, configCompleta, crearAlmacen, estadoPorDefecto, guardarEstado, leerEstado, type EstadoApp,
} from '../../src/ui/estado-app';
import { depurar } from '../../src/validador/depurar';
import { EJEMPLOS } from '../../src/ui/ficheros/ejemplos';

describe('almacén del estado de la aplicación', () => {
  it('cambiar avisa a los suscriptores y persiste el estado nuevo', () => {
    const persistir = vi.fn();
    const a = crearAlmacen(estadoPorDefecto(), persistir);
    const oyente = vi.fn();
    a.suscribir(oyente);
    a.cambiar({ fuente: 'M30\n', modoProyector: true });
    expect(a.obtener().fuente).toBe('M30\n');
    expect(a.obtener().modoProyector).toBe(true);
    expect(oyente).toHaveBeenCalledTimes(1);
    expect(oyente.mock.calls[0]![0].fuente).toBe('M30\n');
    expect(persistir).toHaveBeenCalledTimes(1);
    expect(persistir.mock.calls[0]![0].modoProyector).toBe(true);
  });

  it('suscribir devuelve una función para dejar de escuchar', () => {
    const a = crearAlmacen(estadoPorDefecto(), () => {});
    const oyente = vi.fn();
    const dejar = a.suscribir(oyente);
    dejar();
    a.cambiar({ toleranciaArco: 0.02 });
    expect(oyente).not.toHaveBeenCalled();
  });

  it('el estado que devuelve obtener no cambia al cambiar el almacén (copia nueva en cada cambio)', () => {
    const a = crearAlmacen(estadoPorDefecto(), () => {});
    const antes = a.obtener();
    a.cambiar({ fuente: 'otra' });
    expect(antes.fuente).not.toBe('otra');
  });
});

describe('persistencia en localStorage', () => {
  beforeEach(() => localStorage.clear());

  it('usa la clave depuradorCNC.v1', () => {
    expect(CLAVE_ALMACENAMIENTO).toBe('depuradorCNC.v1');
    const e: EstadoApp = { ...estadoPorDefecto(), fuente: 'G00 X10\n', toleranciaArco: 0.05 };
    guardarEstado(e, localStorage);
    expect(localStorage.getItem('depuradorCNC.v1')).toContain('G00 X10');
    const leido = leerEstado(localStorage);
    expect(leido.fuente).toBe('G00 X10\n');
    expect(leido.toleranciaArco).toBe(0.05);
  });

  it('con contenido corrupto arranca con el estado por defecto, sin lanzar', () => {
    localStorage.setItem('depuradorCNC.v1', '{esto no es JSON');
    expect(() => leerEstado(localStorage)).not.toThrow();
    expect(leerEstado(localStorage)).toEqual(estadoPorDefecto());
  });

  it('con JSON válido pero de otra forma también arranca con el estado por defecto', () => {
    for (const malo of ['null', '42', '[]', '"texto"', '{"fuente":7}', '{"dialecto":"inventado"}']) {
      localStorage.setItem('depuradorCNC.v1', malo);
      expect(leerEstado(localStorage)).toEqual(estadoPorDefecto());
    }
  });

  it('descarta solo los campos inválidos y conserva los buenos', () => {
    localStorage.setItem('depuradorCNC.v1', JSON.stringify({ fuente: 'M30\n', toleranciaArco: -3, herramientas: [{ numero: 'x' }] }));
    const e = leerEstado(localStorage);
    expect(e.fuente).toBe('M30\n');
    expect(e.toleranciaArco).toBe(estadoPorDefecto().toleranciaArco);
    expect(e.herramientas).toEqual([]);
  });

  it('sin localStorage (o si lanza) arranca con el estado por defecto', () => {
    expect(leerEstado(null)).toEqual(estadoPorDefecto());
    const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('lleno'); } };
    expect(leerEstado(roto)).toEqual(estadoPorDefecto());
    expect(() => guardarEstado(estadoPorDefecto(), roto)).not.toThrow();
  });

  it('no guarda el diagnóstico seleccionado (es estado de la sesión)', () => {
    guardarEstado({ ...estadoPorDefecto(), diagnosticoSeleccionado: 3 }, localStorage);
    expect(leerEstado(localStorage).diagnosticoSeleccionado).toBeNull();
  });

  it('no guarda el bloque seleccionado (es estado de la sesión)', () => {
    guardarEstado({ ...estadoPorDefecto(), bloqueSeleccionado: 5 }, localStorage);
    expect(localStorage.getItem(CLAVE_ALMACENAMIENTO)).not.toContain('bloqueSeleccionado');
    expect(leerEstado(localStorage).bloqueSeleccionado).toBeNull();
  });
});

describe('analizarTodo', () => {
  it('con un ejemplo incluido no devuelve ningún error', () => {
    const e = { ...estadoPorDefecto(), fuente: EJEMPLOS[0]!.fuente };
    const r = analizarTodo(e);
    expect(r.programa.bloques.length).toBeGreaterThan(0);
    expect(r.traza.pasos.length).toBeGreaterThan(0);
    expect(r.diagnosticos.filter((d) => d.gravedad === 'error')).toEqual([]);
  });

  it('usa el bruto, las herramientas y la configuración del estado', () => {
    const fuente = 'G90 G71 G95 G40 ; c\nG54\nT5 D5\nG97 S500 M03\nG00 X10 Z5\nM30\n';
    const sinTabla = analizarTodo({ ...estadoPorDefecto(), fuente });
    const conTabla = analizarTodo({ ...estadoPorDefecto(), fuente, herramientas: [{ numero: 1, radioPunta: 0.8, orientacion: 3 }] });
    expect(sinTabla.diagnosticos.some((d) => d.codigo === 'E032')).toBe(false);
    expect(conTabla.diagnosticos.some((d) => d.codigo === 'E032')).toBe(true);
  });

  it('es pura: no cambia el estado que recibe', () => {
    const e = estadoPorDefecto();
    const copia = structuredClone({ ...e });
    analizarTodo(e);
    expect(e).toEqual(copia);
  });
});

describe('fin de línea en el estado', () => {
  beforeEach(() => localStorage.clear());
  it('por defecto CRLF, se guarda y se lee; un valor raro vuelve al defecto', () => {
    expect(estadoPorDefecto().finLinea).toBe('crlf');
    guardarEstado({ ...estadoPorDefecto(), finLinea: 'lf' }, localStorage);
    expect(leerEstado(localStorage).finLinea).toBe('lf');
    localStorage.setItem('depuradorCNC.v1', JSON.stringify({ finLinea: 'mac' }));
    expect(leerEstado(localStorage).finLinea).toBe('crlf');
  });
});

describe('configuración pendiente en la aplicación (D-008)', () => {
  const bruto = { tipo: 'cilindro', diametro: 60, longitud: 100, zCara: 0, zAmarre: -80 } as const;
  const fuente = 'X100 Z50\nX30 Z-10\n';

  it('configCompleta no rellena las claves pendientes que el alumno no ha fijado', () => {
    const c = configCompleta({ dialecto: 'fagor-8055t', config: {} });
    expect(c.movimientoInicial).toBeUndefined();
    expect(c.plano).toBe('G18');
    expect(configCompleta({ dialecto: 'fagor-8055t', config: { movimientoInicial: 'G01' } }).movimientoInicial).toBe('G01');
  });

  it('analizarTodo y depurar coinciden sin G00/G01: aviso E013 pendiente, nunca error E060', () => {
    const e: EstadoApp = { ...estadoPorDefecto(), fuente, bruto: { ...bruto } };
    const app = analizarTodo(e).diagnosticos;
    const directo = depurar(fuente, 'fagor-8055t', { config: {}, toleranciaArco: e.toleranciaArco, herramientas: e.herramientas, bruto: { ...bruto } }).diagnosticos;
    expect(app.map((d) => [d.codigo, d.gravedad])).toEqual(directo.map((d) => [d.codigo, d.gravedad]));
    expect(app.some((d) => d.codigo === 'E060')).toBe(false);
    expect(app.some((d) => d.codigo === 'E013')).toBe(true);
  });
});
