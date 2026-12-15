import { describe, it, expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { analizar } from '../../src/nucleo/parser';
import { interpretar } from '../../src/nucleo/interprete';
import type { Segmento } from '../../src/nucleo/trayectoria';

/**
 * Ciclos de taladrado y macho del Fagor 8055M (manual de programación, cap. 9). Los programas son los
 * ejemplos del manual (la página va en cada grupo); los valores esperados están calculados a mano.
 */
const fresa = cargarDialecto('fagor-8055m');

function correr(texto: string) {
  const traza = interpretar(analizar(texto, fresa.sintaxis), fresa, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000 });
  const ciclo = traza.pasos.flatMap((p) => p.segmentos).filter((s) => s.deCiclo);
  const incidencias = traza.pasos.flatMap((p) => p.incidencias);
  return { traza, ciclo, incidencias };
}
/** [tipo, x, y, z] de cada tramo del ciclo, con los números redondeados a 4 decimales. */
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const forma = (ss: Segmento[]) => ss.map((s) => [s.tipo, r4(s.hasta.x), r4(s.hasta.y), r4(s.hasta.z)]);
const zs = (ss: Segmento[]) => ss.map((s) => r4(s.hasta.z));
const TEXTO = 'Comportamiento pendiente de validar en la máquina.';

describe('G81 (págs. 158-159)', () => {
  // Pág. 159: partida Z0, G91 Z-98 I-22 → plano de referencia -98; fondo = -98 + (-22) = -120.
  const base = 'G0 G90 X0 Y0 Z0\nG81 G91 X250 Y350 Z-98 I-22 F100 S500';
  it('G98: rápido a la referencia, avance al fondo, rápido al plano de partida', () => {
    const { ciclo, incidencias } = correr(base.replace('G81', 'G81 G98'));
    expect(forma(ciclo)).toEqual([['rapido', 250, 350, -98], ['lineal', 250, 350, -120], ['rapido', 250, 350, 0]]);
    expect(ciclo.every((s) => s.deCiclo === 'G81' && s.idsDuda === undefined)).toBe(true);
    expect(incidencias).toEqual([]);
  });
  it('G99: el retroceso rápido acaba en el plano de referencia', () => {
    const { ciclo, traza } = correr(base.replace('G81', 'G81 G99'));
    expect(forma(ciclo)).toEqual([['rapido', 250, 350, -98], ['lineal', 250, 350, -120], ['rapido', 250, 350, -98]]);
    expect(traza.pasos.at(-1)?.despues.posicion.z).toBe(-98);
  });
  it('cotas absolutas (pág. 150): Z es absoluta, I es absoluta y la espera K no mueve nada', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z60\nG81 G98 X10 Y10 Z2 I-5 K50');
    expect(forma(ciclo)).toEqual([['rapido', 10, 10, 2], ['lineal', 10, 10, -5], ['rapido', 10, 10, 60]]);
  });
  it('pulgadas: Z e I se pasan a mm', () => {
    const { ciclo } = correr('G70\nG0 G90 X0 Y0 Z0\nG81 G99 X1 Y1 Z0.1 I-0.2');
    expect(zs(ciclo)).toEqual([2.54, -5.08, 2.54]);
  });
});

describe('G82 (págs. 161-162)', () => {
  it('tres taladros con G91 y G99: el rápido a la referencia se omite en las repeticiones (longitud cero)', () => {
    // Pág. 162: G82 G99 G91 X50 Y50 Z-98 I-22 K15 N3. Referencia -98, fondo -120.
    const { ciclo } = correr('G0 G90 X0 Y0 Z0\nG82 G99 G91 X50 Y50 Z-98 I-22 K15 F100 S500 N3');
    expect(forma(ciclo)).toEqual([
      ['rapido', 50, 50, -98], ['lineal', 50, 50, -120], ['rapido', 50, 50, -98],
      ['lineal', 100, 100, -120], ['rapido', 100, 100, -98],
      ['lineal', 150, 150, -120], ['rapido', 150, 150, -98],
    ]);
  });
});

describe('G83 (págs. 164-167)', () => {
  // Pág. 167: G83 G99 X50 Y50 Z-98 I-22 J3 en G90. Referencia -98; pasos de -22: -120, -142, -164.
  const programa = 'G0 G90 X0 Y0 Z0\nG83 G99 X50 Y50 Z-98 I-22 J3 F100 S500';
  it('tres pasos: retroceso a la referencia y aproximación a 1 mm del paso anterior', () => {
    const { ciclo } = correr(programa);
    expect(zs(ciclo)).toEqual([-98, -120, -98, -119, -142, -98, -141, -164, -98]);
    expect(ciclo.map((s) => s.tipo)).toEqual(['rapido', 'lineal', 'rapido', 'rapido', 'lineal', 'rapido', 'rapido', 'lineal', 'rapido']);
  });
  it('lo que depende de INPOSW (D-030) lleva la duda y el aviso; la primera profundización no', () => {
    const { ciclo, incidencias } = correr(programa);
    expect(ciclo.map((s) => s.idsDuda?.includes('D-030') ?? false)).toEqual([false, false, false, true, true, false, true, true, false]);
    const avisos = incidencias.filter((i) => i.tipo === 'pendienteValidar' && i.idDuda === 'D-030');
    expect(avisos).toHaveLength(1);
    expect(avisos[0].detalle).toContain(TEXTO);
  });
  it('G98: tras el último paso retrocede en rápido hasta el plano de partida', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z10\nG83 G98 X5 Y5 Z2 I-5 J2');
    expect(zs(ciclo)).toEqual([2, -3, 2, -2, -8, 10]);
  });
});

describe('G69 (págs. 153-156)', () => {
  // Pág. 156: G69 G98 G91 X100 Y25 Z-98 I-52 B12 C2 D2 H5 J2 K150 L3 R0.8, partida Z0.
  // Referencia -98; superficie = referencia - D = -100; fondo = -100 - 52 = -152.
  // Pasos: B=12, 9.6, 7.68, 6.144, 4.9152, 3.93216, 3.145728, (2.5166 → L=3), 3 y el último recortado a -152.
  // Cotas acumuladas desde la superficie: 12, 21.6, 29.28, 35.424, 40.3392, 44.27136, 47.417088, 50.417088, 52.
  const programa = 'G0 G90 X0 Y0 Z0\nG69 G98 G91 X100 Y25 Z-98 I-52 B12 C2 D2 H5 J2 K150 L3 R0.8 F100 S500';
  const cotas = [-112, -121.6, -129.28, -135.424, -140.3392, -144.27136, -147.417088, -150.417088, -152];
  it('secuencia de la pág. 155: primera profundización B + D, retroceso H o a la referencia cada J pasos, aproximación a C', () => {
    const { ciclo } = correr(programa);
    const esperado: number[] = [-98];
    cotas.forEach((c, k) => {
      if (k > 0) {
        const previa = cotas[k - 1];
        esperado.push(k % 2 === 1 ? previa + 5 : -98); // tras el paso k (1, 2, ...): J2 → cada 2 pasos a la referencia
        esperado.push(previa + 2); // aproximación C = 2 sobre la cota anterior
      }
      esperado.push(c);
    });
    esperado.push(0); // G98
    expect(zs(ciclo).map((z) => r4(z))).toEqual(esperado.map((z) => r4(z)));
    const tipos = ciclo.map((s) => s.tipo);
    expect(tipos[0]).toBe('rapido');
    expect(tipos[1]).toBe('lineal');
    expect(tipos.at(-1)).toBe('rapido');
  });
  it('lleva las dudas D-031 y D-037 y el aviso de pendiente', () => {
    const { ciclo, incidencias } = correr(programa);
    expect(ciclo.some((s) => s.idsDuda?.includes('D-031'))).toBe(true);
    expect(ciclo.some((s) => s.idsDuda?.includes('D-037'))).toBe(true);
    const ids = incidencias.filter((i) => i.tipo === 'pendienteValidar').map((i) => i.idDuda);
    expect(ids).toContain('D-031');
    expect(ids).toContain('D-037');
    expect(incidencias.filter((i) => i.tipo === 'pendienteValidar').every((i) => i.detalle.includes(TEXTO))).toBe(true);
  });
  it('J0 con H: retrocede siempre a la cota absoluta de desahogo H (pág. 154)', () => {
    // G90, referencia 5, superficie 5 (D0), fondo -10, B6 → -1, -7, -10; desahogo H = 3.
    const { ciclo } = correr('G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B6 C1 H3 J0');
    expect(zs(ciclo)).toEqual([5, -1, 3, 0, -7, 3, -6, -10, 5]);
  });
  it('sin H retrocede a la referencia tras cada paso', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B6');
    expect(zs(ciclo)).toEqual([5, -1, 5, 0, -7, 5, -6, -10, 5]);
  });
});

describe('G84 (págs. 168-171)', () => {
  it('ejemplo de la pág. 171 (G91, G99, N3): avance al fondo y retroceso en avance hasta la referencia', () => {
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z0\nG84 G99 G91 X50 Y50 Z-98 I-22 K150 R0 F350 S500 N3');
    expect(forma(ciclo)).toEqual([
      ['rapido', 50, 50, -98], ['lineal', 50, 50, -120], ['lineal', 50, 50, -98],
      ['lineal', 100, 100, -120], ['lineal', 100, 100, -98],
      ['lineal', 150, 150, -120], ['lineal', 150, 150, -98],
    ]);
    expect(incidencias).toEqual([]);
  });
  it('G98: tras volver a la referencia en avance sube en rápido al plano de partida (pág. 170, paso 11)', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z10\nG84 G98 X5 Y5 Z2 I-8 R1');
    expect(forma(ciclo)).toEqual([['rapido', 5, 5, 2], ['lineal', 5, 5, -8], ['lineal', 5, 5, 2], ['rapido', 5, 5, 10]]);
  });
  it('sin R se toma roscado normal con la duda D-035', () => {
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z10\nG84 G99 X5 Y5 Z2 I-8');
    // Solo el avance al fondo y el retroceso en avance dependen del tipo de roscado; la aproximación en rápido no.
    expect(ciclo.map((s) => [s.tipo, s.idsDuda])).toEqual([['rapido', undefined], ['lineal', ['D-035']], ['lineal', ['D-035']]]);
    expect(incidencias.some((i) => i.tipo === 'pendienteValidar' && i.idDuda === 'D-035' && i.detalle.includes(TEXTO))).toBe(true);
  });
  it('roscado rígido con desalojo (R1, B, H): pasadas de B con retroceso H; la última llega a la profundidad (D-038)', () => {
    // Referencia 2, fondo -8, B4: -2, -6, -8. Retroceso H=1 tras cada pasada que no es la última.
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z10\nG84 G99 X5 Y5 Z2 I-8 R1 B4 H1');
    expect(zs(ciclo)).toEqual([2, -2, -1, -2, -6, -5, -6, -8, 2]);
    expect(incidencias.some((i) => i.idDuda === 'D-038')).toBe(true);
  });
  it('B se ignora con R0 (pág. 169)', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z10\nG84 G99 X5 Y5 Z2 I-8 R0 B4 H1');
    expect(zs(ciclo)).toEqual([2, -8, 2]);
  });
});

describe('G85, G86 y G89 (págs. 173-177, 190-191)', () => {
  // Mismo caso que los ejemplos de las págs. 174, 177 y 191: G98 G91 X250 Y350 Z-98 I-22 desde Z0.
  const programa = (g: string) => `G0 G90 X0 Y0 Z0\n${g} G98 G91 X250 Y350 Z-98 I-22 K20 F100 S500`;
  it('G85 y G89: retroceso en avance hasta la referencia y después en rápido hasta el plano de partida', () => {
    const esperado = [['rapido', 250, 350, -98], ['lineal', 250, 350, -120], ['lineal', 250, 350, -98], ['rapido', 250, 350, 0]];
    expect(forma(correr(programa('G85')).ciclo)).toEqual(esperado);
    expect(forma(correr(programa('G89')).ciclo)).toEqual(esperado);
  });
  it('G86: el retroceso es en rápido desde el fondo hasta el plano de partida', () => {
    const { ciclo } = correr(programa('G86'));
    expect(forma(ciclo)).toEqual([['rapido', 250, 350, -98], ['lineal', 250, 350, -120], ['rapido', 250, 350, 0]]);
  });
  it('G86 con Q, D y E (pág. 177): separa la cuchilla en avance, retira en rápido y deshace la separación', () => {
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z10\nG86 G99 X20 Y30 Z2 I-8 Q90 D1 E-2');
    expect(forma(ciclo)).toEqual([
      ['rapido', 20, 30, 2], ['lineal', 20, 30, -8], ['lineal', 21, 28, -8], ['rapido', 21, 28, 2], ['rapido', 20, 30, 2],
    ]);
    expect(incidencias).toEqual([]);
  });
  it('G86 con D y E sin Q: la cuchilla no se separa (pág. 176)', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z10\nG86 G99 X20 Y30 Z2 I-8 D1 E-2');
    expect(forma(ciclo)).toEqual([['rapido', 20, 30, 2], ['lineal', 20, 30, -8], ['rapido', 20, 30, 2]]);
  });
  it('G86 con Q, D y E en G18: no se separa y avisa con D-033', () => {
    const { ciclo, incidencias } = correr('G0 G90 X0 Y7 Z0\nG18\nG86 G99 X10 Z5 Y2 I-5 Q90 D1');
    expect(forma(ciclo)).toEqual([['rapido', 10, 2, 5], ['lineal', 10, -5, 5], ['rapido', 10, 2, 5]]);
    expect(ciclo.at(-1)?.idsDuda).toContain('D-033');
    expect(incidencias.some((i) => i.tipo === 'pendienteValidar' && i.idDuda === 'D-033')).toBe(true);
  });
});

describe('otros planos (pág. 151) y avisos', () => {
  it('G18: el eje longitudinal es Y; la cota de referencia es Y2 y el fondo Y-5', () => {
    const { ciclo, traza } = correr('G0 G90 X0 Y7 Z0\nG18\nG81 G98 X10 Z5 Y2 I-5');
    expect(forma(ciclo)).toEqual([['rapido', 10, 2, 5], ['lineal', 10, -5, 5], ['rapido', 10, 7, 5]]);
    expect(traza.pasos.at(-1)?.despues.posicion).toMatchObject({ x: 10, y: 7, z: 5 });
  });
  it('G19: el eje longitudinal es X', () => {
    const { ciclo } = correr('G0 G90 X30 Y0 Z0\nG19\nG81 G99 Y10 Z5 X2 I-8');
    expect(forma(ciclo)).toEqual([['rapido', 2, 10, 5], ['lineal', -8, 10, 5], ['rapido', 2, 10, 5]]);
  });
  it('sin G98 ni G99 rige G98 (por defecto, pág. 438): retrocede al plano de partida sin avisos', () => {
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z10\nG81 X5 Y5 Z2 I-8');
    expect(zs(ciclo)).toEqual([2, -8, 10]);
    expect(incidencias).toEqual([]);
  });
  it('con la herramienta ya en el plano de referencia no hay tramo de longitud cero', () => {
    const { ciclo } = correr('G0 G90 X0 Y0 Z2\nG81 G99 X5 Y5 Z2 I-8');
    expect(zs(ciclo)).toEqual([-8, 2]);
  });
});

describe('revisión: validaciones de los ciclos', () => {
  const tipos = (i: { tipo: string }[]) => i.map((x) => x.tipo);
  it('G69 con B0 termina y da cicloInvalido (pág. 153)', () => {
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B0');
    expect(ciclo).toEqual([]);
    expect(tipos(incidencias)).toEqual(['cicloInvalido']);
    expect(incidencias[0].detalle).toContain('pág. 153');
  });
  it('G69 con B que redondea a 0 (R1 o sin R) también es cicloInvalido', () => {
    expect(tipos(correr('G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B0.000001 R1').incidencias)).toEqual(['cicloInvalido']);
  });
  it('G83 con J fuera de 1-9999 o no entero es cicloInvalido (pág. 165)', () => {
    for (const j of ['0', '10000', '2.5', '-1']) {
      const { ciclo, incidencias } = correr(`G0 G90 X0 Y0 Z20\nG83 G99 X1 Y1 Z5 I-4 J${j}`);
      expect(ciclo).toEqual([]);
      expect(tipos(incidencias)).toEqual(['cicloInvalido']);
      expect(incidencias[0].detalle).toContain('pág. 165');
    }
  });
  it('G69 con J fuera de 0-9999 o no entero es cicloInvalido (pág. 154)', () => {
    for (const j of ['-1', '10000', '1.5']) {
      const { incidencias } = correr(`G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B6 H3 J${j}`);
      expect(tipos(incidencias)).toEqual(['cicloInvalido']);
      expect(incidencias[0].detalle).toContain('pág. 154');
    }
  });
  it('G69 con H negativo se trata como su valor absoluto y lleva D-037', () => {
    const pos = correr('G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B6 H2 J1 R1');
    const neg = correr('G0 G90 X0 Y0 Z20\nG69 G99 X1 Y1 Z5 I-10 B6 H-2 J1 R1');
    expect(zs(neg.ciclo)).toEqual(zs(pos.ciclo));
    expect(neg.ciclo.some((s) => s.idsDuda?.includes('D-037'))).toBe(true);
  });
  it('G84 con J distinto de 1 avisa de que el avance de retroceso no se simula y conserva la geometría', () => {
    const base = correr('G0 G90 X0 Y0 Z10\nG84 G98 X5 Y5 Z2 I-8 R1');
    const { ciclo, incidencias } = correr('G0 G90 X0 Y0 Z10\nG84 G98 X5 Y5 Z2 I-8 R1 J2');
    expect(forma(ciclo)).toEqual(forma(base.ciclo));
    expect(incidencias.filter((i) => i.tipo === 'noSimulado' && i.detalle.includes('pág. 169'))).toHaveLength(1);
    expect(correr('G0 G90 X0 Y0 Z10\nG84 G98 X5 Y5 Z2 I-8 R1 J1').incidencias).toEqual([]);
  });
});
