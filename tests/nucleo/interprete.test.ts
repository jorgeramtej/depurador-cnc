import { describe, it, expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import type { Dialecto } from '../../src/dialectos/esquema';
import { analizar } from '../../src/nucleo/parser';
import type { ExpansorCiclo } from '../../src/nucleo/ciclos-tipos';
import { interpretar, type OpcionesInterprete, type Traza } from '../../src/nucleo/interprete';
import { fresa } from './fixture-fresa';

const torno = cargarDialecto('fagor-8055t');

const ejecutar = (texto: string, d: Dialecto = torno, o: Partial<OpcionesInterprete> = {}): Traza =>
  interpretar(analizar(texto, d.sintaxis), d, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000, ...o });

const segmentos = (t: Traza) => t.pasos.flatMap((p) => p.segmentos);
const incidencias = (t: Traza) => t.pasos.flatMap((p) => p.incidencias);
const tipos = (t: Traza) => incidencias(t).map((i) => i.tipo);
const radio = { config: { cotaX: 'radio' } };

describe('interpretar: posiciones y tipos de tramo', () => {
  it('rápido y lineal en absoluto (torno, X en diámetro → radio interno)', () => {
    const t = ejecutar('G00 X40 Z2\nG01 X40 Z-20 F.2');
    expect(t.completa).toBe(true);
    const s = segmentos(t);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ tipo: 'rapido', desde: { x: 0, y: 0, z: 0 }, hasta: { x: 20, y: 0, z: 2 }, indiceBloque: 0 });
    expect(s[1]).toMatchObject({ tipo: 'lineal', desde: { x: 20, z: 2 }, hasta: { x: 20, z: -20 }, indiceBloque: 1 });
    expect(t.pasos[1].despues.avance).toBe(0.2);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 20, y: 0, z: -20 });
  });

  it('incremental: G91 G01 Z-5 desde Z2 → Z-3', () => {
    const t = ejecutar('G00 X40 Z2\nG91 G01 Z-5 F100');
    const s = segmentos(t);
    expect(s[1]).toMatchObject({ tipo: 'lineal', desde: { z: 2 }, hasta: { x: 20, z: -3 } });
  });

  it('incremental en X con cotas en diámetro: G91 X-10 baja 5 mm de radio', () => {
    const t = ejecutar('G00 X40 Z0\nG91 X-10');
    expect(segmentos(t)[1].hasta).toEqual({ x: 15, y: 0, z: 0 });
  });

  it('cota X en radio con config.cotaX = radio: X40 → x = 40', () => {
    const t = ejecutar('G00 X40', torno, radio);
    expect(segmentos(t)[0].hasta.x).toBe(40);
  });

  it('pulgadas (G70) se pasan a mm', () => {
    const t = ejecutar('G70 G00 X1 Z-2', torno, radio);
    expect(segmentos(t)[0].hasta).toEqual({ x: 25.4, y: 0, z: -50.8 });
  });

  it('cada tramo lleva la herramienta activa', () => {
    const t = ejecutar('T3 D3\nG00 X10');
    expect(segmentos(t)[0].herramienta).toBe(3);
  });

  it('8055T sin G00/G01 previo (D-008): movimientoIndefinido, sin tramo, la posición sí cambia', () => {
    const t = ejecutar('X20 Z5\nG01 X30 F100');
    expect(t.pasos[0].incidencias.map((i) => i.tipo)).toEqual(['movimientoIndefinido']);
    expect(t.pasos[0].segmentos).toEqual([]);
    expect(t.pasos[0].despues.posicion).toEqual({ x: 10, y: 0, z: 5 });
    expect(segmentos(t)[0]).toMatchObject({ tipo: 'lineal', desde: { x: 10, z: 5 }, hasta: { x: 15, z: 5 } });
  });

  it('con movimientoInicial fijado explícitamente por el alumno (G00) no hay incidencia', () => {
    const t = ejecutar('X20 Z5', torno, { config: { movimientoInicial: 'G00' } });
    expect(tipos(t)).toEqual([]);
    expect(segmentos(t)[0].tipo).toBe('rapido');
  });

  it('G92 preselecciona cotas: la posición cambia sin tramo (pág. 268)', () => {
    const t = ejecutar('G92 X100 Z50\nG00 X80', torno);
    expect(t.pasos[0].segmentos).toEqual([]);
    expect(t.pasos[0].despues.posicion).toEqual({ x: 50, y: 0, z: 50 });
    expect(segmentos(t)[0]).toMatchObject({ desde: { x: 50, z: 50 }, hasta: { x: 40, z: 50 } });
  });

  it('cotas polares (Q) en un movimiento lineal: noSimulado y sin tramo', () => {
    const t = ejecutar('G01 R20 Q30 F100');
    expect(tipos(t)).toContain('noSimulado');
    expect(segmentos(t)).toEqual([]);
  });
});

describe('interpretar: arcos', () => {
  it('G03 en ZX, ejemplo de la pág. 297 (X en radios): centros Z60 X90 y Z160 X90', () => {
    const t = ejecutar('G90 G00 X40 Z60\nG03 X90 Z110 I50 K0\nX40 Z160 I0 K50', torno, radio);
    expect(tipos(t)).toEqual([]);
    const [, a1, a2] = segmentos(t);
    expect(a1).toMatchObject({ tipo: 'arco', sentido: 'antihorario', plano: 'ZX', desde: { x: 40, z: 60 }, hasta: { x: 90, z: 110 } });
    expect(a1.centro!.x).toBeCloseTo(90, 9);
    expect(a1.centro!.z).toBeCloseTo(60, 9);
    expect(a2.centro!.x).toBeCloseTo(90, 9);
    expect(a2.centro!.z).toBeCloseTo(160, 9);
  });

  it('el mismo arco con X en diámetros: X se pasa a radio, I no (pág. 295)', () => {
    const t = ejecutar('G90 G00 X80 Z60\nG03 X180 Z110 I50 K0');
    expect(tipos(t)).toEqual([]);
    const a = segmentos(t)[1];
    expect(a.hasta).toEqual({ x: 90, y: 0, z: 110 });
    expect(a.centro!.x).toBeCloseTo(90, 9);
    expect(a.centro!.z).toBeCloseTo(60, 9);
  });

  it('G03 con R (pág. 297) da el mismo centro', () => {
    const t = ejecutar('G00 X40 Z60\nG03 X90 Z110 R50', torno, radio);
    const a = segmentos(t)[1];
    expect(a.centro!.x).toBeCloseTo(90, 9);
    expect(a.centro!.z).toBeCloseTo(60, 9);
  });

  it('G02 es horario', () => {
    const t = ejecutar('G00 X40 Z60\nG02 X90 Z110 R50', torno, radio);
    expect(segmentos(t)[1].sentido).toBe('horario');
  });

  it('G06: centro en cotas absolutas (pág. 299) y no modal', () => {
    const t = ejecutar('G00 X40 Z60\nG06 G03 X90 Z110 I90 K60\nX40 Z160 I0 K50', torno, radio);
    expect(tipos(t)).toEqual([]);
    const [, a1, a2] = segmentos(t);
    expect(a1.centro!.x).toBeCloseTo(90, 9);
    expect(a1.centro!.z).toBeCloseTo(60, 9);
    // Sin G06 vuelve a ser incremental.
    expect(a2.centro!.x).toBeCloseTo(90, 9);
    expect(a2.centro!.z).toBeCloseTo(160, 9);
  });

  it('falta K (I/K obligatorios en el 8055T, pág. 295): arcoIncoherente con detalle, sin tramo', () => {
    const t = ejecutar('G00 X40 Z60\nG03 X90 Z110 I50', torno, radio);
    const inc = t.pasos[1].incidencias;
    expect(inc.map((i) => i.tipo)).toEqual(['arcoIncoherente']);
    expect(inc[0].detalle).toMatch(/K/);
    expect(inc[0].detalle).toMatch(/295/);
    expect(t.pasos[1].segmentos).toEqual([]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 90, y: 0, z: 110 });
  });

  it('sin centro ni R: arcoIncoherente', () => {
    const t = ejecutar('G00 X40 Z60\nG03 X90 Z110', torno, radio);
    expect(tipos(t)).toEqual(['arcoIncoherente']);
    expect(t.pasos[1].incidencias[0].detalle).toMatch(/I.*K|R/);
  });

  it('punto final fuera de la circunferencia: arcoIncoherente con motivo y números', () => {
    const t = ejecutar('G00 X40 Z60\nG03 X95 Z110 I50 K0', torno, radio);
    expect(tipos(t)).toEqual(['arcoIncoherente']);
    const a = t.pasos[1].incidencias[0].arco!;
    expect(a.motivo).toBe('puntoFueraCircunferencia');
    expect(a.radioInicio).toBeCloseTo(50, 9);
    expect(a.radioFin).toBeCloseTo(Math.hypot(5, 50), 4);
    expect(a.diferencia).toBeCloseTo(Math.abs(a.radioInicio! - a.radioFin!), 9);
    expect(a.tolerancia).toBe(0.01);
  });

  it('arcoIncoherente lleva el motivo estructurado en cada caso', () => {
    const motivo = (prog: string) => ejecutar(prog, torno, radio).pasos.at(-1)!.incidencias[0].arco;
    expect(motivo('G00 X40 Z60\nG03 X90 Z110 I50')).toMatchObject({ motivo: 'centroIncompleto', faltan: ['K'] });
    expect(motivo('G00 X40 Z60\nG03 X90 Z110')).toMatchObject({ motivo: 'sinCentroNiRadio' });
    expect(motivo('G00 X40 Z60\nG03 X40 Z60 R10')).toMatchObject({ motivo: 'circuloCompletoConR' });
    // R = 10 con cuerda de 100 (media cuerda 50): le faltan 40 mm.
    expect(motivo('G00 X0 Z0\nG03 X0 Z100 R10')).toMatchObject({ motivo: 'radioPequeno', radioProgramado: 10, mediaCuerda: 50 });
  });

  it('fresa (dialecto sintético): G17 y arco XY', () => {
    const t = ejecutar('G00 X10 Y0 Z5\nG01 Z-1 F100\nG03 X0 Y10 I-10 J0', fresa);
    expect(t.completa).toBe(true);
    expect(tipos(t)).toEqual([]);
    const s = segmentos(t);
    expect(s[0]).toMatchObject({ tipo: 'rapido', hasta: { x: 10, y: 0, z: 5 } });
    expect(s[2]).toMatchObject({ tipo: 'arco', plano: 'XY', sentido: 'antihorario', hasta: { x: 0, y: 10, z: -1 } });
    expect(s[2].centro!.x).toBeCloseTo(0, 9);
    expect(s[2].centro!.y).toBeCloseTo(0, 9);
  });
});

describe('interpretar: códigos', () => {
  it('código desconocido no rompe: G999 → codigoDesconocido y continúa', () => {
    const t = ejecutar('G999\nG00 X10');
    expect(t.completa).toBe(true);
    expect(t.pasos).toHaveLength(2);
    expect(t.pasos[0].incidencias[0]).toMatchObject({ tipo: 'codigoDesconocido' });
    expect(t.pasos[0].incidencias[0].detalle).toContain('G999');
    expect(segmentos(t)).toHaveLength(1);
  });

  it('G36 (no simulado, no suprime el movimiento): se dibuja el movimiento programado y noSimulado (pág. 307)', () => {
    const t = ejecutar('G00 X0 Z0\nG01 G36 R10 X80 F100\nZ10', torno, radio);
    const p = t.pasos[1];
    expect(p.incidencias.map((i) => i.tipo)).toContain('noSimulado');
    expect(p.segmentos).toHaveLength(1);
    expect(p.segmentos[0]).toMatchObject({ tipo: 'lineal', hasta: { x: 80, z: 0 } });
    expect(t.pasos[2].segmentos[0]).toMatchObject({ desde: { x: 80, z: 0 }, hasta: { x: 80, z: 10 } });
    expect(t.pasos[2].segmentos[0].posicionIncierta).toBeUndefined();
  });

  it('G53 suprime el movimiento: sin tramo y los ejes programados quedan inciertos (pág. 265)', () => {
    const t = ejecutar('G00 X10 Z5\nG53 X0 Z0\nG91 G01 Z-1 F100\nG90 X20 Z3\nX30', torno, radio);
    const p = t.pasos[1];
    expect(p.segmentos).toEqual([]);
    expect(p.incidencias.map((i) => i.tipo)).toEqual(['noSimulado', 'posicionIncierta']);
    expect(p.incidencias[1].detalle).toMatch(/X.*Z/);
    expect([...p.despues.posicionIncierta].sort()).toEqual(['x', 'z']);
    // Incremental: sigue incierta; el tramo lleva la marca.
    expect([...t.pasos[2].despues.posicionIncierta].sort()).toEqual(['x', 'z']);
    expect(t.pasos[2].segmentos[0].posicionIncierta).toBe(true);
    // Absoluto en X y Z: se aclara. El tramo que llega (desde un punto incierto) aún lleva la marca; el siguiente no.
    expect(t.pasos[3].despues.posicionIncierta.size).toBe(0);
    expect(t.pasos[3].segmentos[0].posicionIncierta).toBe(true);
    expect(t.pasos[4].segmentos[0].posicionIncierta).toBeUndefined();
  });

  it('G92 aclara los ejes que preselecciona', () => {
    const t = ejecutar('G00 X4 Z7\nG53 X0 Z0\nG92 X10', torno, radio);
    expect([...t.pasos[2].despues.posicionIncierta]).toEqual(['z']);
    expect(t.pasos[2].despues.posicion).toEqual({ x: 10, y: 0, z: 7 });
  });

  it('G74 sin ejes: todos los ejes quedan inciertos (búsqueda de referencia, pág. 264)', () => {
    const t = ejecutar('G74', torno, radio);
    expect(t.pasos[0].incidencias.map((i) => i.tipo)).toEqual(['noSimulado', 'posicionIncierta']);
    expect([...t.pasos[0].despues.posicionIncierta].sort()).toEqual(['x', 'y', 'z']);
  });

  it('G53 sin ejes no cambia la incertidumbre', () => {
    const t = ejecutar('G00 X10 Z5\nG53', torno, radio);
    expect(t.pasos[1].despues.posicionIncierta.size).toBe(0);
    expect(t.pasos[1].incidencias.map((i) => i.tipo)).toEqual(['noSimulado']);
    const t2 = ejecutar('G53', torno, radio);
    expect([...t2.pasos[0].despues.posicionIncierta].sort()).toEqual(['x', 'z']);
    expect(t2.pasos[0].incidencias.map((i) => i.tipo)).toEqual(['noSimulado']);
  });

  it('una Y incierta en el torno no marca los tramos en ZX', () => {
    const t = ejecutar('G74\nG90 G00 X10 Z5\nG01 Z0 F100\nG91 X1', torno, radio);
    expect([...t.pasos[1].despues.posicionIncierta]).toEqual(['y']);
    // El tramo que fija X y Z parte de un punto incierto: marcado.
    expect(t.pasos[1].segmentos[0].posicionIncierta).toBe(true);
    expect(t.pasos[2].segmentos[0].posicionIncierta).toBeUndefined();
    expect(t.pasos[3].segmentos[0].posicionIncierta).toBeUndefined();
  });

  it('un eje incierto en el plano marca el tramo aunque no se mueva', () => {
    const t = ejecutar('G53 X0\nG90 G00 Z5', torno, radio);
    expect(t.pasos[1].segmentos[0].posicionIncierta).toBe(true);
  });

  it('G08 (solo la trayectoria no se simula): sin tramo, posición = punto final, sin incertidumbre (pág. 300)', () => {
    const t = ejecutar('G00 X10 Z0\nG01 X20 Z-10 F100\nG08 X30 Z-20', torno, radio);
    const p = t.pasos[2];
    expect(p.segmentos).toEqual([]);
    expect(p.despues.posicion).toEqual({ x: 30, y: 0, z: -20 });
    expect(p.despues.posicionIncierta.size).toBe(0);
  });

  it('al empezar se desconoce la posición de todos los ejes de la máquina, sin incidencia (torno: X y Z; fresa: X, Y y Z)', () => {
    const t = ejecutar('G00 X10');
    expect([...t.pasos[0].antes.posicionIncierta].sort()).toEqual(['x', 'z']);
    expect(tipos(t)).not.toContain('posicionIncierta');
    const f = ejecutar('G00 X10', fresa);
    expect([...f.pasos[0].antes.posicionIncierta].sort()).toEqual(['x', 'y', 'z']);
    expect(tipos(f)).not.toContain('posicionIncierta');
  });

  it('el primer movimiento absoluto parte de un punto desconocido: su tramo va marcado y el siguiente no', () => {
    const t = ejecutar('G00 X100 Z50\nG01 Z0 F100', torno, radio);
    expect(t.pasos[0].segmentos[0].posicionIncierta).toBe(true);
    expect(t.pasos[0].despues.posicionIncierta.size).toBe(0);
    expect(t.pasos[1].segmentos[0].posicionIncierta).toBeUndefined();
    expect(tipos(t)).not.toContain('posicionIncierta');
  });

  it('un primer movimiento incremental no aclara nada: sigue incierto hasta un absoluto', () => {
    const t = ejecutar('G91 G00 X10\nZ-5\nG90 X20\nZ3\nX30', torno, radio);
    expect(t.pasos[0].segmentos[0].posicionIncierta).toBe(true);
    expect([...t.pasos[0].despues.posicionIncierta].sort()).toEqual(['x', 'z']);
    expect(t.pasos[1].segmentos[0].posicionIncierta).toBe(true);
    // G90 X20: aclara X; Z sigue incierta y el tramo siguiente (Z3) todavía parte de ella.
    expect([...t.pasos[2].despues.posicionIncierta]).toEqual(['z']);
    expect(t.pasos[3].segmentos[0].posicionIncierta).toBe(true);
    expect(t.pasos[3].despues.posicionIncierta.size).toBe(0);
    expect(t.pasos[4].segmentos[0].posicionIncierta).toBeUndefined();
  });

  it('una preselección (G92 X Z) aclara la posición inicial', () => {
    const t = ejecutar('G92 X0 Z0\nG00 X10', torno, radio);
    expect(t.pasos[0].despues.posicionIncierta.size).toBe(0);
    expect(t.pasos[1].segmentos[0].posicionIncierta).toBeUndefined();
  });

  it('en la fresa el primer XY deja Z incierta, pero no marca los tramos en XY que no mueven Z', () => {
    const f = ejecutar('G00 X10 Y10\nG01 X20 F100\nZ-1', fresa);
    expect(f.pasos[0].segmentos[0].posicionIncierta).toBe(true);
    expect([...f.pasos[0].despues.posicionIncierta]).toEqual(['z']);
    expect(f.pasos[1].segmentos[0].posicionIncierta).toBeUndefined();
    expect(f.pasos[2].segmentos[0].posicionIncierta).toBe(true);
  });

  it('M30 termina el programa: lo que sigue no se ejecuta', () => {
    const t = ejecutar('G00 X10\nM30\nG00 X20');
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1]);
    expect(t.completa).toBe(true);
  });

  it('bloque con borrado «/» se ejecuta (como con el conmutador desactivado)', () => {
    const t = ejecutar('/G00 X10');
    expect(t.pasos).toHaveLength(1);
    expect(segmentos(t)).toHaveLength(1);
  });

  it('antes/despues encadenados y estados compartidos sin copias', () => {
    const t = ejecutar('G00 X10\nG01 Z5 F100\nX20');
    for (let i = 1; i < t.pasos.length; i++) expect(t.pasos[i].antes).toBe(t.pasos[i - 1].despues);
    expect(t.pasos[0].antes.posicion).toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe('interpretar: ciclos fijos', () => {
  const g81 = 'G00 X40 Z2\nG81 X20 Z-30 Q40 R0 C2 D0.5 F0.2 H0.1\nG00 X50';

  // Los expansores del dialecto se anulan con `expansores: {}` para probar el caso sin expansor.
  const sinExpansores = { expansores: {} };

  it('ciclo sin expansor → noSimulado, sin tramos y sin mover', () => {
    const t = ejecutar(g81, torno, sinExpansores);
    const p = t.pasos[1];
    expect(p.incidencias.map((i) => i.tipo)).toEqual(['noSimulado']);
    expect(p.incidencias[0].detalle).toContain('G81');
    // G81 termina en el punto de llamada (pág. 379): ni se mueve ni queda incierto.
    expect(p.despues.posicionIncierta.size).toBe(0);
    expect(t.pasos[2].segmentos[0].posicionIncierta).toBeUndefined();
    expect(p.segmentos).toEqual([]);
    expect(p.despues.posicion).toEqual({ x: 20, y: 0, z: 2 });
    // D es parámetro del ciclo, no el corrector.
    expect(p.despues.corrector).toBeNull();
    expect(t.completa).toBe(true);
  });

  it('G83 sin expansor y sin D: termina en el punto de aproximación = (X, Z) del ciclo (pág. 385)', () => {
    const t = ejecutar('G00 X40 Z5\nG83 X0 Z0 I20 B5', torno, { ...radio, ...sinExpansores });
    const p = t.pasos[1];
    expect(p.incidencias.map((i) => i.tipo)).toEqual(['noSimulado']);
    expect(p.despues.posicion).toEqual({ x: 0, y: 0, z: 0 });
    expect(p.despues.posicionIncierta.size).toBe(0);
  });

  it('G83 con D: X conocida, Z incierta (a D del punto de taladrado según Z)', () => {
    const t = ejecutar('G00 X40 Z5\nG83 X0 Z0 I20 B5 D2', torno, { ...radio, ...sinExpansores });
    const p = t.pasos[1];
    expect(p.incidencias.map((i) => i.tipo)).toEqual(['noSimulado', 'posicionIncierta']);
    expect(p.despues.posicion.x).toBe(0);
    expect([...p.despues.posicionIncierta]).toEqual(['z']);
  });

  it('G86 con D: Z conocida, X incierta (D según X, pág. 395); X en diámetro pasa a radio', () => {
    const t = ejecutar('G00 X60 Z5\nG86 X40 Z0 Q40 R-30 I1 B0.5 L0 C2 D1', torno, sinExpansores);
    const p = t.pasos[1];
    expect(p.despues.posicion.z).toBe(0);
    expect(p.despues.posicion.x).toBe(20);
    expect([...p.despues.posicionIncierta]).toEqual(['x']);
  });

  it('G60 (no simulado) sin D termina en el punto de aproximación (X, Z) (pág. 409)', () => {
    const t = ejecutar('G00 X60 Z5\nG60 X20 Z0 I10 B2 Q0 A90 J4', torno, radio);
    const p = t.pasos[1];
    expect(p.segmentos).toEqual([]);
    expect(p.despues.posicion).toEqual({ x: 20, y: 0, z: 0 });
    expect(p.despues.posicionIncierta.size).toBe(0);
  });

  it('con expansor: recibe los parámetros programados y sus tramos llevan deCiclo', () => {
    let recibidos: Record<string, number> = {};
    const falso: ExpansorCiclo = (estado, parametros, _programa, def) => {
      recibidos = parametros;
      expect(def.codigo).toBe('G81');
      const fin = { ...estado.posicion, z: 5 };
      return {
        segmentos: [{ tipo: 'lineal', desde: estado.posicion, hasta: fin, herramienta: estado.herramienta, indiceBloque: -1 }],
        incidencias: [{ tipo: 'noSimulado', detalle: 'prueba' }],
        posicionFinal: fin,
      };
    };
    const t = ejecutar(g81, torno, { expansores: { G81: falso } });
    expect(recibidos).toEqual({ X: 20, Z: -30, Q: 40, R: 0, C: 2, D: 0.5, F: 0.2, H: 0.1 });
    const p = t.pasos[1];
    expect(p.segmentos).toHaveLength(1);
    expect(p.segmentos[0]).toMatchObject({ deCiclo: 'G81', indiceBloque: 1 });
    expect(p.incidencias.map((i) => i.detalle)).toEqual(['prueba']);
    expect(p.despues.posicion).toEqual({ x: 20, y: 0, z: 5 });
    // El ciclo no queda activo (8055T, pág. 275): el bloque siguiente es un rápido normal.
    expect(t.pasos[2].segmentos[0]).toMatchObject({ tipo: 'rapido', hasta: { x: 25, z: 5 } });
    expect(t.pasos[2].segmentos[0].deCiclo).toBeUndefined();
  });

  it('una letra del ciclo que también es código (M de G81, pág. 376) es parámetro, no función M', () => {
    let recibidos: Record<string, number> = {};
    const falso: ExpansorCiclo = (estado, parametros) => { recibidos = parametros; return { segmentos: [], incidencias: [], posicionFinal: estado.posicion }; };
    const t = ejecutar('G81 X20 Z-30 Q40 R0 C2 L0.5 M0.3', torno, { expansores: { G81: falso } });
    expect(tipos(t)).toEqual([]);
    expect(recibidos).toMatchObject({ L: 0.5, M: 0.3 });
  });

  it('falta un parámetro obligatorio → cicloIncompleto', () => {
    const t = ejecutar('G81 X20 Z-30 Q40 R0', torno, { expansores: { G81: () => { throw new Error('no debe llamarse'); } } });
    expect(tipos(t)).toEqual(['cicloIncompleto']);
    expect(t.pasos[0].incidencias[0].detalle).toContain('C');
    // G81 está verificado: el hecho no se apoya en ninguna duda.
    expect(t.pasos[0].incidencias[0].idDuda).toBeUndefined();
  });
});

describe('interpretar: control de flujo', () => {
  it('subrutina: CALL ejecuta sus bloques y vuelve, con ordenEjecucion creciente', () => {
    const t = ejecutar(['G00 X0 Z0', '(CALL 1)', 'G00 X10', 'M30', '(SUB 1)', 'G01 X20 Z-5 F100', 'G01 X30', '(RET)'].join('\n'));
    expect(t.completa).toBe(true);
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 5, 6, 7, 2, 3]);
    expect(t.pasos.map((p) => p.ordenEjecucion)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(segmentos(t).map((s) => s.indiceBloque)).toEqual([0, 5, 6, 2]);
  });

  it('PCALL abre un nivel de locales; CALL los comparte (págs. 478-480)', () => {
    const t = ejecutar([
      '(A=7)', '(PCALL 1, A5, P1=-3)', '(P100=A)', '(CALL 2)', 'M30',
      '(SUB 1)', '(P101=P0+P1)', '(RET)',
      '(SUB 2)', '(P102=A)', '(RET)',
    ].join('\n'));
    expect(t.completa).toBe(true);
    const fin = t.pasos[t.pasos.length - 1].despues.parametros;
    expect(fin.get('P101')).toBe(2);
    expect(fin.get('P100')).toBe(7);
    expect(fin.get('P102')).toBe(7);
    expect(fin.get('P1')).toBeUndefined();
  });

  it('los locales de un PCALL no existen fuera: variableDesconocida', () => {
    const t = ejecutar(['(PCALL 1, B2)', '(P100=B)', 'M30', '(SUB 1)', '(RET)'].join('\n'));
    expect(t.completa).toBe(false);
    expect(tipos(t)).toEqual(['variableDesconocida']);
  });

  it('GOTO salta e IF/ELSE elige la rama', () => {
    const t = ejecutar([
      '(P100=3)', '(GOTO N10)', 'G00 X99', 'N10 (IF (P100 EQ 3) P101=1 ELSE P101=2)',
      '(IF (P100 GT 5) GOTO N20)', '(P102=P101*10)', 'N20 M30',
    ].join('\n'));
    expect(t.completa).toBe(true);
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 3, 4, 5, 6]);
    const fin = t.pasos[t.pasos.length - 1].despues.parametros;
    expect(fin.get('P101')).toBe(1);
    expect(fin.get('P102')).toBe(10);
  });

  it('RPT repite el tramo entre dos etiquetas y sigue tras el RPT (pág. 476)', () => {
    const t = ejecutar(['G00 X0 Z0', 'N10 G91 G01 Z-1 F100', 'N20 X1', 'N30 (RPT N10, N20) N3', 'N40 G90 G00 X50', 'M30'].join('\n'), torno, radio);
    expect(t.completa).toBe(true);
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 2, 3, 1, 2, 1, 2, 1, 2, 4, 5]);
    expect(t.pasos[9].despues.posicion).toEqual({ x: 4, y: 0, z: -4 });
  });

  it('CALL como último bloque del tramo de un RPT: al volver sigue el RPT (no bucle infinito)', () => {
    const t = ejecutar(['N10 G00 X10', 'N20 (CALL 5)', 'N30 (RPT N10, N20) N3', 'M30', '(SUB 5)', 'G00 X1', '(RET)'].join('\n'), torno, radio);
    expect(t.completa).toBe(true);
    // 0,1,(5,6) ; RPT 2 ; 3 × [0,1,5,6] ; M30
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 5, 6, 2, 0, 1, 5, 6, 0, 1, 5, 6, 0, 1, 5, 6, 3]);
  });

  it('PCALL como último bloque del tramo de un RPT también vuelve al RPT', () => {
    const t = ejecutar(['N10 G00 X10', 'N20 (PCALL 5, A1)', 'N30 (RPT N10, N20) N2', 'M30', '(SUB 5)', '(RET)'].join('\n'), torno, radio);
    expect(t.completa).toBe(true);
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 5, 2, 0, 1, 5, 0, 1, 5, 3]);
  });

  it('GOTO como último bloque del tramo de un RPT: se sigue el salto y queda pendiente de validar (D-028)', () => {
    const t = ejecutar(['N10 G00 X10', 'N20 (GOTO N40)', 'N30 (RPT N10, N20) N3', 'N40 M30'].join('\n'), torno, radio);
    expect(t.completa).toBe(true);
    // 0, 1 → salto a N40: el RPT no se ejecuta.
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 3]);
    expect(incidencias(t).filter((i) => i.tipo === 'pendienteValidar')).toEqual([]);
    const r = ejecutar(['N5 (RPT N10, N20) N3', 'M30', 'N10 G00 X10', 'N20 (GOTO N40)', 'N30 X20', 'N40 M30'].join('\n'), torno, radio);
    const pv = incidencias(r).filter((i) => i.tipo === 'pendienteValidar');
    expect(pv).toHaveLength(1);
    expect(pv[0].idDuda).toBe('D-028');
    expect(pv[0].detalle).toContain('D-028');
    expect(pv[0].detalle).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(pv[0].rango?.linea).toBe(4);
    expect(pv[0].referencia).toMatchObject({ manual: '8055T', pagina: 476 });
    // El comportamiento simulado no cambia: se sigue el salto y el RPT no se repite.
    expect(r.pasos.map((p) => p.indiceBloque)).toEqual([0, 2, 3, 5]);
    expect(r.completa).toBe(true);
  });

  it('un GOTO que no salta (IF falso) al final del tramo de un RPT no es dudoso', () => {
    const t = ejecutar(['(P1=0)', 'N10 G00 X10', 'N20 (IF (P1 EQ 1) GOTO N40)', 'N30 (RPT N10, N20) N2', 'N40 M30'].join('\n'), torno, radio);
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 2, 3, 1, 2, 1, 2, 4]);
    expect(tipos(t)).not.toContain('pendienteValidar');
  });

  it('destino inexistente: GOTO N99 → destinoInexistente, completa false', () => {
    const t = ejecutar('(GOTO N99)\nG00 X10');
    expect(tipos(t)).toEqual(['destinoInexistente']);
    expect(t.completa).toBe(false);
    expect(t.pasos).toHaveLength(1);
  });

  it('CALL a subrutina inexistente → destinoInexistente', () => {
    const t = ejecutar('(CALL 5)');
    expect(tipos(t)).toEqual(['destinoInexistente']);
    expect(t.completa).toBe(false);
  });

  it('bucle infinito se detiene en el límite (y en menos de 2 s)', () => {
    const t0 = performance.now();
    const t = ejecutar('N10 (GOTO N10)');
    const dt = performance.now() - t0;
    expect(t.pasos.length).toBe(100000);
    expect(t.completa).toBe(false);
    const ultima = t.pasos[t.pasos.length - 1].incidencias.at(-1);
    expect(ultima?.tipo).toBe('limiteEjecucion');
    expect(t.pasos[99999].ordenEjecucion).toBe(99999);
    expect(dt).toBeLessThan(2000);
  });

  it('bucle infinito con movimiento también respeta el límite', () => {
    const t0 = performance.now();
    const t = ejecutar('G91 G01 F100\nN10 Z-1\n(GOTO N10)');
    expect(t.pasos.length).toBe(100000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('variable desconocida corta la trayectoria: G01 X[P900]', () => {
    const t = ejecutar('G00 X10\nG01 X[P900] F100\nG00 X20');
    expect(t.completa).toBe(false);
    expect(t.pasos).toHaveLength(2);
    expect(t.pasos[1].incidencias[0]).toMatchObject({ tipo: 'variableDesconocida' });
    expect(t.pasos[1].incidencias[0].detalle).toContain('P900');
    expect(t.pasos[1].incidencias[0].nombre).toBe('P900');
    expect(t.pasos[1].segmentos).toEqual([]);
  });

  it('variable desconocida en una condición también detiene', () => {
    const t = ejecutar('(IF (P5 EQ 1) GOTO N10)\nN10 M30');
    expect(tipos(t)).toEqual(['variableDesconocida']);
    expect(t.completa).toBe(false);
  });

  it('división por cero → valorNoEvaluable y se detiene', () => {
    const t = ejecutar('(P100=0)\nG00 X[10/P100]');
    expect(tipos(t)).toEqual(['valorNoEvaluable']);
    expect(t.completa).toBe(false);
  });

  it('sentencia no simulada (MSG) → noSimulado y continúa', () => {
    const t = ejecutar('(MSG "hola")\nG00 X10');
    expect(tipos(t)).toEqual(['noSimulado']);
    expect(t.completa).toBe(true);
  });
});
