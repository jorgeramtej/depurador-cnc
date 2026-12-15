import { describe, expect, it } from 'vitest';
import { cambiosDeEstado, contextoDelPaso, contextoEstado, posicionCambia, posicionComoProgramada, primerPasoQueFija, unidadPosicion, textoIncidencia, type CampoEstado } from '../../../src/ui/ejecucion/panel-estado';
import { depurar } from '../../../src/validador/depurar';
import { cargarDialecto } from '../../../src/dialectos/cargar';
import { estadoInicial, type EstadoModal } from '../../../src/nucleo/estado-modal';
import type { PasoTraza } from '../../../src/nucleo/interprete';

const dialecto = cargarDialecto('fagor-8055t');
// Estos programas fijan G90, G71 y G94/G95; los supuestos (D-027) se prueban aparte, con contextoDelPaso.
const ctx = { ...contextoEstado(dialecto, {}), supuestos: {} };

/** Pasos del programa real, por línea del programa. */
function pasosDe(fuente: string): (linea: number) => PasoTraza {
  const r = depurar(fuente, 'fagor-8055t');
  return (linea) => {
    const p = r.contexto.traza.pasos.find((x) => r.contexto.programa.bloques[x.indiceBloque]!.linea === linea);
    if (!p) throw new Error(`sin paso en la línea ${linea}`);
    return p;
  };
}
const campo = (cs: CampoEstado[], clave: string): CampoEstado => {
  const c = cs.find((x) => x.clave === clave);
  if (!c) throw new Error(`sin campo ${clave}`);
  return c;
};

const PROGRAMA = [
  'G90 G71 G95 G40', // 1
  'G54', // 2
  'G92 S2500', // 3
  'T1 D1', // 4
  'G96 S180 M03', // 5
  'G00 X54 Z2', // 6
  'G01 X40 F0.2', // 7
  'G42 G01 Z-10', // 8
  'T2 D2', // 9
].join('\n');
const paso = pasosDe(PROGRAMA);

describe('cambiosDeEstado', () => {
  it('G00 → G01: marca el cambio con el código y su significado', () => {
    const p = paso(7);
    const m = campo(cambiosDeEstado(p.antes, p.despues, ctx), 'movimiento');
    expect(m.cambia).toBe(true);
    expect(m.etiqueta).toBe('Movimiento');
    expect(m.antes).toBe('G00 (rápido, sin mecanizar)');
    expect(m.despues).toBe('G01 (avance en línea recta)');
  });

  it('cambio de herramienta: «T1, corrector D1» → «T2, corrector D2»', () => {
    const p = paso(9);
    const cs = cambiosDeEstado(p.antes, p.despues, ctx);
    const h = campo(cs, 'herramienta');
    expect(h).toMatchObject({ etiqueta: 'Herramienta', antes: 'T1, corrector D1', despues: 'T2, corrector D2', cambia: true });
    // Lo que no cambia va marcado como tal.
    expect(campo(cs, 'movimiento').cambia).toBe(false);
  });

  it('avance con coma decimal y unidades del tipo de avance', () => {
    const p = paso(7);
    const a = campo(cambiosDeEstado(p.antes, p.despues, ctx), 'avance');
    expect(a.antes).toBe('sin definir');
    expect(a.despues).toBe('0,2 mm/vuelta (G95)');
    expect(a.cambia).toBe(true);
  });

  it('cabezal: sentido con su código, velocidad de corte y límite de rpm', () => {
    const p = paso(5);
    const c = campo(cambiosDeEstado(p.antes, p.despues, ctx), 'cabezal');
    expect(c.despues).toBe('horario (M03) a 180 m/min, máx. 2500 rpm');
    expect(c.cambia).toBe(true);
  });

  it('compensación de radio, cotas, unidades y origen en español llano', () => {
    const cs = cambiosDeEstado(paso(8).antes, paso(8).despues, ctx);
    expect(campo(cs, 'compRadio')).toMatchObject({ etiqueta: 'Compensación de radio', antes: 'G40 (sin compensación)', despues: 'G42 (a la derecha)', cambia: true });
    expect(campo(cs, 'cotas').despues).toBe('absolutas (G90)');
    expect(campo(cs, 'unidades').despues).toBe('mm (G71)');
    expect(campo(cs, 'origen').despues).toBe('G54');
  });

  it('el movimiento al encender está pendiente (D-008) y se dice así', () => {
    const e0 = estadoInicial(dialecto, {});
    const m = campo(cambiosDeEstado(e0, e0, ctx), 'movimiento');
    expect(m.despues).toBe('sin definir (pendiente de validar, D-008)');
    // Si el alumno elige la función de movimiento inicial, ya no está pendiente.
    const conG01 = estadoInicial(dialecto, { movimientoInicial: 'G01' });
    expect(campo(cambiosDeEstado(conG01, conG01, contextoEstado(dialecto, { movimientoInicial: 'G01' })), 'movimiento').despues).toBe('G01 (avance en línea recta)');
  });

  it('sin contexto, los valores nulos se leen «sin definir»', () => {
    const e0 = estadoInicial(dialecto, {});
    const cs = cambiosDeEstado(e0, e0);
    expect(campo(cs, 'movimiento').despues).toBe('sin definir');
    expect(campo(cs, 'herramienta').despues).toBe('sin definir');
    expect(campo(cs, 'origen').despues).toBe('sin definir');
    expect(cs.every((c) => !c.cambia)).toBe(true);
  });

  it('avance por minuto, en rpm y en pulgadas', () => {
    const base = estadoInicial(dialecto, {});
    const e: EstadoModal = { ...base, avance: 150.5, tipoAvance: 'porMinuto', velocidad: 800, velocidadConstante: false, cabezal: 'antihorario', modalesActivos: new Map([...base.modalesActivos, ['cabezal', 'M04'], ['tipoAvance', 'G94']]) };
    const cs = cambiosDeEstado(base, e, ctx);
    expect(campo(cs, 'avance').despues).toBe('150,5 mm/min (G94)');
    expect(campo(cs, 'cabezal').despues).toBe('antihorario (M04) a 800 rpm');
    const pulg: EstadoModal = { ...e, unidades: 'pulgadas', avance: 0.01, tipoAvance: 'porVuelta', modalesActivos: new Map([...e.modalesActivos, ['tipoAvance', 'G95']]) };
    expect(campo(cambiosDeEstado(base, pulg, ctx), 'avance').despues).toBe('0,01 pulgadas/vuelta (G95)');
  });
});

describe('posicionComoProgramada', () => {
  const base = estadoInicial(dialecto, {});
  const conocida: EstadoModal = { ...base, posicionIncierta: new Set(), posicion: { x: 20, y: 0, z: -12.5 } };

  it('X radio 20 en diámetro → «X 40 (Ø)», con Z', () => {
    const p = posicionComoProgramada(conocida.posicion, conocida);
    expect(p).toEqual([{ etiqueta: 'X', valor: '40 (Ø)' }, { etiqueta: 'Z', valor: '-12,5' }]);
  });

  it('en radio, X tal cual', () => {
    const e: EstadoModal = { ...conocida, cotaX: 'radio' };
    expect(posicionComoProgramada(e.posicion, e)[0]).toEqual({ etiqueta: 'X', valor: '20' });
  });

  it('eje incierto → «desconocida»', () => {
    const e: EstadoModal = { ...conocida, posicionIncierta: new Set(['z']) };
    expect(posicionComoProgramada(e.posicion, e)).toEqual([{ etiqueta: 'X', valor: '40 (Ø)' }, { etiqueta: 'Z', valor: 'desconocida' }]);
    expect(posicionComoProgramada(base.posicion, base).map((c) => c.valor)).toEqual(['desconocida', 'desconocida']);
  });

  it('números con coma (numeroEs) y en pulgadas si el programa va en pulgadas', () => {
    const e: EstadoModal = { ...conocida, posicion: { x: 10.1234, y: 0, z: -0.5 } };
    expect(posicionComoProgramada(e.posicion, e)[0]!.valor).toBe('20,247 (Ø)');
    const p: EstadoModal = { ...conocida, unidades: 'pulgadas', posicion: { x: 12.7, y: 0, z: -25.4 } };
    expect(posicionComoProgramada(p.posicion, p)).toEqual([{ etiqueta: 'X', valor: '1 (Ø)' }, { etiqueta: 'Z', valor: '-1' }]);
  });

  it('en fresa, X, Y y Z sin diámetro', () => {
    // Todavía no hay dialecto de fresa: basta con el tipo de máquina del estado.
    const e: EstadoModal = { ...conocida, tipo: 'fresa', plano: 'XY', cotaX: 'radio', posicion: { x: 1, y: 2, z: 3 } };
    expect(posicionComoProgramada(e.posicion, e)).toEqual([{ etiqueta: 'X', valor: '1' }, { etiqueta: 'Y', valor: '2' }, { etiqueta: 'Z', valor: '3' }]);
  });
});

describe('textoIncidencia', () => {
  it('título llano y el detalle del intérprete', () => {
    expect(textoIncidencia({ tipo: 'noSimulado', detalle: 'El código G04 no se simula.' })).toEqual({ titulo: 'No se simula', detalle: 'El código G04 no se simula.' });
    expect(textoIncidencia({ tipo: 'arcoIncoherente', detalle: 'x' }).titulo).toBe('El arco no cuadra');
  });
});

describe('valores supuestos (D-027)', () => {
  const fuente = ['G00 X54 Z2 ; sin G71 ni G90 todavía', 'G71 G90', 'G01 X40 F0.2'].join('\n');
  const r = depurar(fuente, 'fagor-8055t');
  const { traza, programa } = r.contexto;
  const base = contextoEstado(dialecto, {});
  const primero = primerPasoQueFija(traza.pasos, programa, dialecto, base);

  it('unidades, cotas y tipo de avance salen de un valor supuesto hasta que el programa los fija', () => {
    expect(base.supuestos).toMatchObject({ unidades: 'D-027', cotas: 'D-027', avance: 'D-027' });
    expect(primero).toEqual({ unidades: 1, cotas: 1 });
  });

  it('mientras el programa no lo fija se dice; cuando lo fija, se muestra sin más', () => {
    const p0 = traza.pasos[0]!;
    const c0 = contextoDelPaso(base, primero, 0);
    const cs0 = cambiosDeEstado(p0.antes, p0.despues, c0.despues, c0.antes);
    expect(campo(cs0, 'unidades').despues).toBe('mm (G71) — supuesto, el programa no lo fija (D-027)');
    expect(campo(cs0, 'cotas').despues).toBe('absolutas (G90) — supuesto, el programa no lo fija (D-027)');
    const p1 = traza.pasos[1]!;
    const c1 = contextoDelPaso(base, primero, 1);
    const u = campo(cambiosDeEstado(p1.antes, p1.despues, c1.despues, c1.antes), 'unidades');
    expect(u).toMatchObject({ antes: 'mm (G71) — supuesto, el programa no lo fija (D-027)', despues: 'mm (G71)', cambia: true });
    // El tipo de avance (G94/G95) no lo fija nunca: el avance sigue siendo supuesto.
    const p2 = traza.pasos[2]!;
    const c2 = contextoDelPaso(base, primero, 2);
    expect(campo(cambiosDeEstado(p2.antes, p2.despues, c2.despues, c2.antes), 'avance').despues).toBe('0,2 mm/min (G94) — supuesto, el programa no lo fija (D-027)');
  });

  it('si el alumno elige el valor en la configuración, ya no es supuesto', () => {
    expect(contextoEstado(dialecto, { unidades: 'G71' }).supuestos?.unidades).toBeUndefined();
  });
});

describe('posición: unidad y comparación numérica', () => {
  const r = depurar(['G90 G71 G94', 'G00 X40 Z2', 'G00 X40.0001 Z2', 'G70', 'G00 X40.0001 Z2'].join('\n'), 'fagor-8055t');
  const pasos = r.contexto.traza.pasos;

  it('se compara con números: una diferencia que no se ve con tres decimales es un movimiento', () => {
    expect(posicionCambia(pasos[2]!.antes, pasos[2]!.despues)).toBe(true);
  });

  it('pasar de mm a pulgadas cambia el texto de la cota pero no mueve la herramienta', () => {
    expect(posicionCambia(pasos[3]!.antes, pasos[3]!.despues)).toBe(false);
    expect(unidadPosicion(pasos[3]!.antes)).toBe('mm');
    expect(unidadPosicion(pasos[3]!.despues)).toBe('pulgadas');
  });
});
