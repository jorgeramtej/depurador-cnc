import { describe, it, expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import type { DefCodigo, Dialecto } from '../../src/dialectos/esquema';
import type { Expresion, Palabra } from '../../src/nucleo/ast';
import { fresa } from './fixture-fresa';
import { aplicarCodigo, aplicarPalabras, estadoInicial, type EstadoModal } from '../../src/nucleo/estado-modal';

const num = (valor: number): Expresion => ({ tipo: 'numero', valor });
const pal = (letra: string, valor: Expresion | number): Palabra => ({
  letra,
  valor: typeof valor === 'number' ? num(valor) : valor,
  texto: letra,
  rango: { linea: 1, colIni: 0, colFin: 1 },
});

const t = cargarDialecto('fagor-8055t');
const def = (d: Dialecto, c: string): DefCodigo => {
  const x = d.codigos.get(c);
  if (!x) throw new Error(`falta ${c}`);
  return x;
};
const aplica = (e: EstadoModal, d: Dialecto, c: string, p: Palabra[] = []): EstadoModal => aplicarCodigo(e, def(d, c), p).estado;

// Dialecto sintético de fresa (estilo Haas), compartido con el test del intérprete.
const f = fresa;

describe('estadoInicial', () => {
  it('8055T: códigos porDefecto de la tabla (G10, G29, G40, G78, G97) y claves de configuración', () => {
    const e = estadoInicial(t, {});
    expect(e.tipo).toBe('torno');
    expect(e.modalesActivos.get('compRadio')).toBe('G40');
    expect(e.modalesActivos.get('velocidad')).toBe('G97');
    expect(e.modalesActivos.get('cabezalActivo')).toBe('G29');
    expect(e.modalesActivos.get('acopleEjes')).toBe('G78');
    expect(e.compRadio).toBe('ninguna');
    expect(e.velocidadConstante).toBe(false);
    expect(e.plano).toBe('ZX');
    expect(e.cotas).toBe('absolutas');
    expect(e.unidades).toBe('mm');
    expect(e.tipoAvance).toBe('porMinuto');
    expect(e.cotaX).toBe('diametro');
    expect(e.cabezal).toBe('parado');
    expect(e.ciclo).toBeNull();
    expect(e.posicion).toEqual({ x: 0, y: 0, z: 0 });
  });
  it('8055T: sin valor fiable el movimiento inicial es null (D-008 pendiente)', () => {
    expect(estadoInicial(t, {}).movimiento).toBeNull();
  });
  it('las claves «supuesto» (D-027) se aplican por defecto; solo las pendientes no', () => {
    const k = (c: string) => t.configuracionMaquina.find((x) => x.clave === c)!;
    for (const c of ['unidades', 'cotas', 'tipoAvance']) expect([k(c).estado, k(c).idDuda]).toEqual(['supuesto', 'D-027']);
    expect(k('movimientoInicial').estado).toBe('pendiente');
    const e = estadoInicial(t, {});
    expect([e.unidades, e.cotas, e.tipoAvance]).toEqual(['mm', 'absolutas', 'porMinuto']);
  });
  it('la configuración pisa los valores por defecto', () => {
    const e = estadoInicial(t, { cotaX: 'radio', plano: 'G17', unidades: 'G70', cotas: 'G91', tipoAvance: 'G95', movimientoInicial: 'G01' });
    expect(e.cotaX).toBe('radio');
    expect(e.plano).toBe('XY');
    expect(e.unidades).toBe('pulgadas');
    expect(e.cotas).toBe('incrementales');
    expect(e.tipoAvance).toBe('porVuelta');
    expect(e.movimiento).toBe('G01');
    expect(e.modalesActivos.get('plano')).toBe('G17');
  });
  it('fresa sintética: el plano y el movimiento salen de la tabla, no del torno', () => {
    const e = estadoInicial(f, {});
    expect(e.tipo).toBe('fresa');
    expect(e.plano).toBe('XY');
    expect(e.movimiento).toBe('G00');
    expect(e.compLongitud).toBe(false);
  });
});

describe('aplicarCodigo', () => {
  it('G91 cambia cotas y deja intacto el resto', () => {
    const e0 = estadoInicial(t, {});
    const e1 = aplica(e0, t, 'G91');
    expect(e1.cotas).toBe('incrementales');
    expect(e1.modalesActivos.get('cotas')).toBe('G91');
    expect({ ...e1, cotas: e0.cotas, modalesActivos: e0.modalesActivos }).toEqual(e0);
    expect(e1.modalesActivos.get('plano')).toBe(e0.modalesActivos.get('plano'));
  });
  it('dos códigos del mismo grupo en un bloque: el último gana', () => {
    let e = estadoInicial(t, {});
    e = aplica(aplica(e, t, 'G01'), t, 'G00');
    expect(e.movimiento).toBe('G00');
    e = aplica(aplica(e, t, 'G90'), t, 'G91');
    expect(e.cotas).toBe('incrementales');
    expect(e.modalesActivos.get('cotas')).toBe('G91');
  });
  it('no muta su entrada (congelada) ni sus mapas', () => {
    const e0 = estadoInicial(t, {});
    const copiaMapa = new Map(e0.modalesActivos);
    Object.freeze(e0); Object.freeze(e0.posicion);
    const e1 = aplicarCodigo(e0, def(t, 'G91'), []).estado;
    expect(e1).not.toBe(e0);
    expect(e0.cotas).toBe('absolutas');
    expect(e0.modalesActivos).toEqual(copiaMapa);
    expect(e1.modalesActivos).not.toBe(e0.modalesActivos);
  });
  it('mapea plano, unidades, compensación de radio, avance, velocidad y cabezal', () => {
    let e = estadoInicial(t, {});
    e = aplica(e, t, 'G17'); expect(e.plano).toBe('XY');
    e = aplica(e, t, 'G19'); expect(e.plano).toBe('YZ');
    e = aplica(e, t, 'G18'); expect(e.plano).toBe('ZX');
    e = aplica(e, t, 'G70'); expect(e.unidades).toBe('pulgadas');
    e = aplica(e, t, 'G71'); expect(e.unidades).toBe('mm');
    e = aplica(e, t, 'G41'); expect(e.compRadio).toBe('izquierda');
    e = aplica(e, t, 'G42'); expect(e.compRadio).toBe('derecha');
    e = aplica(e, t, 'G40'); expect(e.compRadio).toBe('ninguna');
    e = aplica(e, t, 'G95'); expect(e.tipoAvance).toBe('porVuelta');
    e = aplica(e, t, 'G96'); expect(e.velocidadConstante).toBe(true);
    e = aplica(e, t, 'G97'); expect(e.velocidadConstante).toBe(false);
    e = aplica(e, t, 'M03'); expect(e.cabezal).toBe('horario');
    e = aplica(e, t, 'M04'); expect(e.cabezal).toBe('antihorario');
    e = aplica(e, t, 'M05'); expect(e.cabezal).toBe('parado');
    e = aplica(e, t, 'G55'); expect(e.origen).toBe('G55');
    e = aplica(e, t, 'G02'); expect(e.movimiento).toBe('G02');
  });
  it('G58/G59 (aditivos) no tocan origen pero constan en modalesActivos', () => {
    const e = aplica(aplica(estadoInicial(t, {}), t, 'G54'), t, 'G58');
    expect(e.origen).toBe('G54');
    expect(e.modalesActivos.get('origenAditivo')).toBe('G58');
  });
  it('M03/M04/M05 desactivan G15 (eje C, pág. 313)', () => {
    let e = aplica(estadoInicial(t, {}), t, 'G15');
    expect(e.modalesActivos.get('ejeC')).toBe('G15');
    e = aplica(e, t, 'M03');
    expect(e.modalesActivos.has('ejeC')).toBe(false);
  });
  it('un código no modal (G04) no cambia el estado', () => {
    const e0 = estadoInicial(t, {});
    expect(aplicarCodigo(e0, def(t, 'G04'), [pal('K', 1)]).estado).toEqual(e0);
  });
  it('8055T: los ciclos no son modales, ciclo queda null', () => {
    const e = aplica(estadoInicial(t, {}), t, 'G81', [pal('X', 10), pal('Z', -5)]);
    expect(e.ciclo).toBeNull();
    expect(e.modalesActivos.has('ciclo')).toBe(false);
  });
  it('fresa sintética: ciclo modal con parámetros, y G80 lo cancela', () => {
    let e = aplica(estadoInicial(f, {}), f, 'G81', [pal('Z', -10), pal('R', 2), pal('F', 100)]);
    expect(e.ciclo).toEqual({ codigo: 'G81', parametros: { Z: -10, R: 2, F: 100 } });
    e = aplica(e, f, 'G81', [pal('Z', -12)]);
    expect(e.ciclo?.parametros).toEqual({ Z: -12, R: 2, F: 100 });
    e = aplica(e, f, 'G80');
    expect(e.ciclo).toBeNull();
  });
  it('fresa sintética: G18 → ZX, G20 → pulgadas, G43/G49 → compLongitud', () => {
    let e = estadoInicial(f, {});
    e = aplica(e, f, 'G18'); expect(e.plano).toBe('ZX');
    e = aplica(e, f, 'G20'); expect(e.unidades).toBe('pulgadas');
    e = aplica(e, f, 'G43'); expect(e.compLongitud).toBe(true);
    e = aplica(e, f, 'G49'); expect(e.compLongitud).toBe(false);
  });
  it('valores de ciclo que no se evalúan: aviso y sin excepción', () => {
    const e0 = estadoInicial(f, {});
    const r = aplicarCodigo(e0, def(f, 'G81'), [pal('Z', { tipo: 'parametro', nombre: 'P1' })]);
    expect(r.avisos.length).toBe(1);
    expect(r.estado.ciclo).toEqual({ codigo: 'G81', parametros: {} });
  });
});

describe('aplicarPalabras (F, S, T, D)', () => {
  it('F, T y D se guardan; S va a velocidad', () => {
    const e0 = estadoInicial(t, {});
    const r = aplicarPalabras(e0, [pal('F', 150), pal('S', 1200), pal('T', 3), pal('D', 3)], []);
    expect(r.avisos).toEqual([]);
    expect(r.estado).toMatchObject({ avance: 150, velocidad: 1200, herramienta: 3, corrector: 3, limiteRpm: null });
    expect(e0.avance).toBeNull();
  });
  it('G92 S limita las rpm (pág. 268) y no cambia la velocidad', () => {
    const e = aplicarPalabras(estadoInicial(t, {}), [pal('S', 2000)], [def(t, 'G92')]).estado;
    expect(e.limiteRpm).toBe(2000);
    expect(e.velocidad).toBeNull();
  });
  it('M19 S es una posición de parada, no una velocidad (pág. 281)', () => {
    const e = aplicarPalabras(estadoInicial(t, {}), [pal('S', 90)], [def(t, 'M19')]).estado;
    expect(e.velocidad).toBeNull();
    expect(e.limiteRpm).toBeNull();
  });
  it('evalúa con los parámetros del estado', () => {
    const e0 = { ...estadoInicial(t, {}), parametros: new Map([['P1', 250]]) };
    const e = aplicarPalabras(e0, [pal('F', { tipo: 'binaria', op: '*', izq: { tipo: 'parametro', nombre: 'P1' }, der: num(2) })], []).estado;
    expect(e.avance).toBe(500);
  });
  it('valor no evaluable: campo intacto, aviso, sin excepción', () => {
    const e0 = { ...estadoInicial(t, {}), avance: 100 };
    const r = aplicarPalabras(e0, [pal('F', { tipo: 'parametro', nombre: 'P9' })], []);
    expect(r.estado.avance).toBe(100);
    expect(r.avisos).toHaveLength(1);
  });
  it('no muta su entrada', () => {
    const e0 = Object.freeze(estadoInicial(t, {}));
    aplicarPalabras(e0, [pal('F', 1)], []);
    expect(e0.avance).toBeNull();
  });
});
