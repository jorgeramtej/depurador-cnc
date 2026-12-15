import { describe, it, expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { analizar } from '../../src/nucleo/parser';
import type { ExpansorCiclo } from '../../src/nucleo/ciclos-tipos';
import { ejeLongitudinal, retrocesoCiclo } from '../../src/nucleo/estado-modal';
import { interpretar, type Traza } from '../../src/nucleo/interprete';

/**
 * Ciclos fijos modales del Fagor 8055M (manual de programación, cap. 9: pág. 145 zona de influencia,
 * pág. 146 G79, pág. 148 anulación, págs. 149-150 G98/G99). El expansor de prueba solo anota la llamada.
 */
const fresa = cargarDialecto('fagor-8055m');

interface Llamada { codigo: string; x: number; y: number; z: number; parametros: Record<string, number> }

function correr(texto: string): { traza: Traza; llamadas: Llamada[] } {
  const llamadas: Llamada[] = [];
  const espia = (codigo: string): ExpansorCiclo => (estado, parametros) => {
    llamadas.push({ codigo, x: estado.posicion.x, y: estado.posicion.y, z: estado.posicion.z, parametros: { ...parametros } });
    return { segmentos: [], incidencias: [], posicionFinal: estado.posicion };
  };
  const traza = interpretar(analizar(texto, fresa.sintaxis), fresa, {
    config: {}, toleranciaArco: 0.01, limiteBloques: 100000, expansores: { G81: espia('G81'), G82: espia('G82') },
  });
  return { traza, llamadas };
}
const puntos = (l: Llamada[]) => l.map((c) => [c.x, c.y]);

describe('ciclo modal: ejemplo de la pág. 145', () => {
  const programa = ['G0 G90 X0 Y0 Z60', 'G81 G99 X10 Y10 Z2 I-5', 'G90 G1 X100', 'G91 X10 N3', 'G91 X20 N0', 'G80'].join('\n');

  it('el bloque de definición mecaniza; cada bloque con movimiento repite en el punto alcanzado; N repite; N0 solo mueve', () => {
    const { traza, llamadas } = correr(programa);
    expect(puntos(llamadas)).toEqual([[10, 10], [100, 10], [110, 10], [120, 10], [130, 10]]);
    expect(traza.pasos.at(-1)?.despues.posicion).toMatchObject({ x: 150, y: 10 });
    // el expansor recibe los parámetros del ciclo activo sin las cotas del punto (ya alcanzado)
    expect(llamadas[0].parametros).toEqual({ Z: 2, I: -5 });
  });

  it('cada llamada sin expansor deja su incidencia noSimulado (una por punto)', () => {
    const t = interpretar(analizar(programa, fresa.sintaxis), fresa, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000, expansores: {} });
    const n = t.pasos.flatMap((p) => p.incidencias).filter((i) => i.tipo === 'noSimulado' && i.detalle.includes('G81')).length;
    expect(n).toBe(5);
  });

  it('un bloque sin movimiento no mecaniza (salvo el de llamada)', () => {
    const { llamadas } = correr('G0 G90 X0 Y0 Z60\nG81 G99 X10 Y10 Z2 I-5\nM3 S500\nG98\nF100');
    expect(puntos(llamadas)).toEqual([[10, 10]]);
  });

  it('el bloque de definición sin punto mecaniza donde está la herramienta', () => {
    const { llamadas } = correr('G0 G90 X5 Y6 Z60\nG81 G99 Z2 I-5');
    expect(puntos(llamadas)).toEqual([[5, 6]]);
  });

  it('N0 en la definición define el ciclo pero no mecaniza', () => {
    const { traza, llamadas } = correr('G0 G90 X0 Y0 Z60\nG81 G99 X10 Y10 Z2 I-5 N0\nX20');
    expect(puntos(llamadas)).toEqual([[20, 10]]);
    expect(traza.pasos[1].despues.ciclo?.codigo).toBe('G81');
  });
});

describe('ciclo modal: anulación', () => {
  const base = 'G0 G90 X0 Y0 Z60\nG81 G99 X10 Y10 Z2 I-5\n';
  it('G80 anula el ciclo (EstadoModal.ciclo a null) y deja de mecanizar', () => {
    const { traza, llamadas } = correr(base + 'G80\nX50');
    expect(llamadas).toHaveLength(1);
    expect(traza.pasos[2].despues.ciclo).toBeNull();
    expect(traza.pasos[2].despues.modalesActivos.get('ciclo')).toBe('G80');
  });
  it.each(['G16', 'G17', 'G18', 'G19'])('%s (nuevo plano de trabajo, pág. 148) anula el ciclo', (g) => {
    const { traza, llamadas } = correr(base + `${g}\nX50`);
    expect(llamadas).toHaveLength(1);
    expect(traza.pasos[2].despues.ciclo).toBeNull();
  });
  it('G74 (búsqueda de cero, pág. 148) anula el ciclo', () => {
    const { traza } = correr(base + 'G74 X0');
    expect(traza.pasos[2].despues.ciclo).toBeNull();
  });
  it('un ciclo nuevo sustituye al activo sin heredar sus parámetros (pág. 148)', () => {
    const { traza, llamadas } = correr(base + 'G82 G99 X20 Z3 I-4 K50\nX30');
    expect(traza.pasos[2].despues.ciclo?.codigo).toBe('G82');
    expect(llamadas.map((c) => c.codigo)).toEqual(['G81', 'G82', 'G82']);
    expect(llamadas[2].parametros).toEqual({ Z: 3, I: -4, K: 50 });
  });
});

describe('ciclo modal: G79 (pág. 146)', () => {
  it('modifica parámetros sin mover ni mecanizar; los siguientes bloques usan los nuevos', () => {
    const { traza, llamadas } = correr('G0 G90 X0 Y0 Z60\nG81 G99 X15 Y25 Z32 I18\nG98 X25\nG79 Z52\nG99 X35');
    expect(llamadas.map((c) => c.parametros.Z)).toEqual([32, 32, 52]);
    expect(puntos(llamadas)).toEqual([[15, 25], [25, 25], [35, 25]]);
    expect(traza.pasos[3].segmentos).toEqual([]);
    expect(traza.pasos[3].despues.posicion).toMatchObject({ x: 25, y: 25 });
    expect(traza.pasos[3].despues.ciclo?.parametros).toMatchObject({ Z: 52, I: 18 });
  });
  it('ejemplo completo de la pág. 146: cada parámetro conserva el modo G90/G91 con el que se programó', () => {
    // G81 G99 G91 Z-28 I-14 desde Z60: referencia 32, fondo 18 (igual que el ejemplo absoluto de la pág. 147).
    const { traza, llamadas } = correr('G0 G90 X0 Y0 Z60\nG81 G99 G91 X15 Y25 Z-28 I-14\nG98 G90 X25\nG79 Z52\nG99 X35');
    expect(traza.pasos[1].despues.ciclo?.modos).toMatchObject({ Z: 'incrementales', I: 'incrementales' });
    expect(traza.pasos[2].incidencias.filter((i) => i.tipo === 'pendienteValidar')).toEqual([]);
    expect(llamadas.map((c) => c.parametros)).toEqual([{ Z: -28, I: -14 }, { Z: -28, I: -14 }, { Z: 52, I: -14 }]);
    expect(traza.pasos[4].despues.ciclo?.modos).toMatchObject({ Z: 'absolutas', I: 'incrementales' });
  });
  it('G79 acompañada de otras funciones: pendienteValidar D-039 (pág. 146)', () => {
    const { traza } = correr('G0 G90 X0 Y0 Z60\nG81 G99 X15 Y25 Z32 I18\nG79 G98 Z52 F200');
    const inc = traza.pasos[2].incidencias.filter((i) => i.idDuda === 'D-039');
    expect(inc).toHaveLength(1);
    expect(inc[0].tipo).toBe('pendienteValidar');
    expect(correr('G0 G90 X0 Y0 Z60\nG81 G99 X15 Y25 Z32 I18\nG79 Z52').traza.pasos[2].incidencias).toEqual([]);
  });
  it('sin ciclo activo avisa con una duda pendiente y no hace nada', () => {
    const { traza, llamadas } = correr('G0 G90 X0 Y0 Z60\nG79 Z52');
    expect(llamadas).toEqual([]);
    expect(traza.pasos[1].incidencias.map((i) => i.tipo)).toEqual(['pendienteValidar']);
    expect(traza.pasos[1].incidencias[0].idDuda).toBe('D-036');
  });
});

describe('ciclo modal: eje solo longitudinal (D-032)', () => {
  it('un bloque que solo mueve Z mecaniza y lo dice con pendienteValidar D-032', () => {
    const { traza, llamadas } = correr('G0 G90 X0 Y0 Z60\nG81 G99 X10 Y10 Z2 I-5\nZ30');
    expect(llamadas).toHaveLength(2);
    expect(traza.pasos[2].incidencias.some((i) => i.tipo === 'pendienteValidar' && i.idDuda === 'D-032')).toBe(true);
  });
});

describe('plano de retroceso, longitud y planos en el estado modal', () => {
  it('G98 y G99 quedan en el estado y se leen con retrocesoCiclo', () => {
    const { traza } = correr('G0 G90 X0 Y0 Z60\nG81 G99 X10 Y10 Z2 I-5\nG98 X20');
    expect(retrocesoCiclo(traza.pasos[1].despues)).toBe('G99');
    expect(retrocesoCiclo(traza.pasos[2].despues)).toBe('G98');
  });
  it('el eje perpendicular al plano: G17 Z, G18 Y, G19 X', () => {
    const { traza } = correr('G17\nG18\nG19');
    expect(traza.pasos.map((p) => ejeLongitudinal(p.despues))).toEqual(['z', 'y', 'x']);
  });
  it('G43 activa y G44 anula la compensación de longitud', () => {
    const { traza } = correr('G43\nG44');
    expect(traza.pasos.map((p) => p.despues.compLongitud)).toEqual([true, false]);
  });
  it('con G18 la definición y la repetición no mueven el eje Y como cota del punto', () => {
    const { llamadas } = correr('G0 G90 X0 Y7 Z0\nG18\nG81 G99 X10 Z5 Y2 I-5\nX20');
    // plano ZX: el eje longitudinal es Y (parámetro del ciclo); el punto son X y Z
    expect(llamadas.map((c) => [c.x, c.z])).toEqual([[10, 5], [20, 5]]);
    expect(llamadas[0].y).toBe(7);
    expect(llamadas[0].parametros).toEqual({ Y: 2, I: -5 });
  });
});
