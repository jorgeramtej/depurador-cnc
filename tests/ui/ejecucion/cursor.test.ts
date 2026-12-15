import { describe, expect, it } from 'vitest';
import { ajustar, bloqueDeberiaMover, infoMovimiento, mover, subrutinaDeCadaPaso, textoPaso } from '../../../src/ui/ejecucion/cursor';
import { depurar } from '../../../src/validador/depurar';

describe('mover', () => {
  it('en los extremos no se sale', () => {
    expect(mover({ paso: 0 }, 'atras', 5)).toEqual({ paso: 0 });
    expect(mover({ paso: 4 }, 'adelante', 5)).toEqual({ paso: 4 });
    expect(mover({ paso: 2 }, { ir: 99 }, 5)).toEqual({ paso: 4 });
    expect(mover({ paso: 2 }, { ir: -3 }, 5)).toEqual({ paso: 0 });
  });

  it('inicio, fin, adelante y atrás', () => {
    expect(mover({ paso: 3 }, 'inicio', 5)).toEqual({ paso: 0 });
    expect(mover({ paso: 1 }, 'fin', 5)).toEqual({ paso: 4 });
    expect(mover({ paso: 1 }, 'adelante', 5)).toEqual({ paso: 2 });
    expect(mover({ paso: 3 }, 'atras', 5)).toEqual({ paso: 2 });
    expect(mover({ paso: 1 }, { ir: 2.6 }, 5)).toEqual({ paso: 3 });
  });

  it('desde el programa completo: adelante empieza por el primer paso y atrás por el último', () => {
    expect(mover({ paso: null }, 'adelante', 5)).toEqual({ paso: 0 });
    expect(mover({ paso: null }, 'atras', 5)).toEqual({ paso: 4 });
    expect(mover({ paso: null }, 'inicio', 5)).toEqual({ paso: 0 });
    expect(mover({ paso: null }, 'fin', 5)).toEqual({ paso: 4 });
  });

  it('sin pasos no hay ejecución bloque a bloque', () => {
    expect(mover({ paso: null }, 'adelante', 0)).toEqual({ paso: null });
    expect(mover({ paso: 3 }, 'fin', 0)).toEqual({ paso: null });
    expect(mover({ paso: 1 }, { ir: Number.NaN }, 5)).toEqual({ paso: 1 });
  });
});

describe('ajustar', () => {
  it('con un total menor recoloca el cursor en el último paso', () => {
    expect(ajustar({ paso: 9 }, 4)).toEqual({ paso: 3 });
    expect(ajustar({ paso: 2 }, 4)).toEqual({ paso: 2 });
  });

  it('el programa completo sigue siendo el programa completo', () => {
    expect(ajustar({ paso: null }, 4)).toEqual({ paso: null });
  });

  it('con 0 pasos sale de la ejecución bloque a bloque', () => {
    expect(ajustar({ paso: 2 }, 0)).toEqual({ paso: null });
  });
});

describe('textoPaso', () => {
  it('«paso N de M · línea L», contando desde 1', () => {
    expect(textoPaso(0, 12, 5)).toBe('paso 1 de 12 · línea 5');
  });

  it('dentro de una subrutina lo dice', () => {
    expect(textoPaso(6, 12, 22, '5')).toBe('paso 7 de 12 · línea 22 (dentro de la subrutina 5)');
  });
});

describe('subrutinaDeCadaPaso (desde la traza, con una pila de llamadas)', () => {
  /** Subrutina de cada paso, por línea del programa: [línea, subrutina | null]. */
  function porLinea(fuente: string): [number, string | null][] {
    const r = depurar(fuente, 'fagor-8055t');
    const { programa, traza } = r.contexto;
    const subs = subrutinaDeCadaPaso(traza.pasos, programa);
    return traza.pasos.map((p, i) => [programa.bloques[p.indiceBloque]!.linea, subs[i]!]);
  }

  it('caso normal: el cuerpo y su RET van «dentro de la subrutina»; la llamada y lo de después, no', () => {
    const pasos = porLinea('G90\n(CALL 5)\nG00 X10 Z0\nM30\n(SUB 5)\nG00 X100 Z100\n(RET)');
    // La llamada salta al bloque siguiente al SUB: el propio SUB no es un paso.
    expect(pasos).toEqual([[1, null], [2, null], [6, '5'], [7, '5'], [3, null], [4, null]]);
  });

  it('llamadas anidadas: cada paso lleva la subrutina más interior', () => {
    const pasos = porLinea([
      'G90', // 1
      '(CALL 1)', // 2
      'M30', // 3
      '(SUB 1)', // 4
      'G00 X50 Z5', // 5
      '(CALL 2)', // 6
      'G00 X60 Z5', // 7
      '(RET)', // 8
      '(SUB 2)', // 9
      'G00 X70 Z5', // 10
      '(RET)', // 11
    ].join('\n'));
    const sub = (l: number) => pasos.filter(([x]) => x === l).map(([, s]) => s);
    expect(sub(6)).toEqual(['1']);
    expect(sub(10)).toEqual(['2']);
    expect(sub(11)).toEqual(['2']);
    expect(sub(7)).toEqual(['1']);
    expect(sub(3)).toEqual([null]);
  });

  it('el flujo principal que cae en un SUB sin M30 antes no está «dentro de la subrutina»', () => {
    const pasos = porLinea('G90\nG00 X10 Z0\n(SUB 3)\nG00 X100 Z100\n(RET)');
    expect(pasos.filter(([l]) => l === 4)).toEqual([[4, null]]);
    expect(pasos.every(([, s]) => s === null)).toBe(true);
  });

  it('dos llamadas a la misma subrutina: las dos ejecuciones del cuerpo van dentro', () => {
    const pasos = porLinea('G90\n(CALL 1)\n(CALL 1)\nM30\n(SUB 1)\nG00 X100 Z100\n(RET)');
    expect(pasos.filter(([l]) => l === 6).map(([, s]) => s)).toEqual(['1', '1']);
  });
});

describe('bloqueDeberiaMover', () => {
  const r = depurar([
    'G90 G71 G95', // 1
    'G96 S180 M03 M41', // 2
    'T1 D1', // 3
    'G00 X54 Z2', // 4
    'Z0', // 5
    'G01', // 6
    'G81 X30 Z0 Q30 R-25 C2 L0.5 M0.2 F0.25', // 7
    'G02 X50 Z-32 I2 K-0.5', // 8: E011, arco que no se dibuja
    'M05', // 9
    'G92 X50 Z0', // 10: preselección de cotas, no mueve
    'G04 K1', // 11: temporización
    'U5', // 12
    'W-3', // 13
    'G53 X100 Z200', // 14: cotas respecto al cero máquina, destino desconocido
  ].join('\n'), 'fagor-8055t');
  const { programa, dialecto } = r.contexto;
  const info = infoMovimiento(dialecto);
  const bloque = (l: number) => programa.bloques.find((b) => b.linea === l)!;
  // Sin diagnósticos: solo cuentan las palabras del bloque (este programa corto tiene avisos de cabecera).
  const mueve = (l: number) => bloqueDeberiaMover(bloque(l), [], info);

  it('un bloque de cabecera, de cabezal o de herramienta no tiene por qué moverse', () => {
    expect(mueve(1)).toBe(false);
    expect(mueve(2)).toBe(false);
    expect(mueve(3)).toBe(false);
    expect(mueve(9)).toBe(false);
  });

  it('con cotas (también U y W), con un código de movimiento o con un ciclo, sí', () => {
    expect(mueve(4)).toBe(true);
    expect(mueve(5)).toBe(true);
    expect(mueve(6)).toBe(true);
    expect(mueve(7)).toBe(true);
    expect(mueve(12)).toBe(true);
    expect(mueve(13)).toBe(true);
  });

  it('las cotas de G92 (preselección), G53 (destino desconocido) o un G04 no piden un tramo', () => {
    expect(mueve(10)).toBe(false);
    expect(mueve(11)).toBe(false);
    expect(mueve(14)).toBe(false);
  });

  it('las letras de eje y los códigos salen de las tablas del dialecto', () => {
    expect(info.letrasEje.has('X') && info.letrasEje.has('U') && info.letrasEje.has('W')).toBe(true);
    expect(info.letrasEje.has('F') || info.letrasEje.has('S')).toBe(false);
    expect(info.mueven.has('G81') && info.mueven.has('G01')).toBe(true);
    expect(info.mueven.has('G96')).toBe(false);
    expect(info.cotasSinTramo.has('G92') && info.cotasSinTramo.has('G53')).toBe(true);
  });

  it('con diagnósticos, también (hay algo que mirar aunque no tenga cotas)', () => {
    expect(r.diagnosticos.some((d) => d.indiceBloque === bloque(8).indice && d.codigo === 'E011')).toBe(true);
    expect(bloqueDeberiaMover(bloque(8), r.diagnosticos, info)).toBe(true);
    expect(bloqueDeberiaMover(bloque(2), [{ indiceBloque: bloque(2).indice } as never], info)).toBe(true);
  });
});
