import { describe, expect, it } from 'vitest';
import { depurar } from '../../src/validador/depurar';
import { EJEMPLOS } from '../../src/ui/ficheros/ejemplos';
import { BARRA } from './ayuda';

/**
 * Los números de la prosa (qué, por qué, cómo) van con coma decimal. El punto solo se queda en
 * el código: lo que va entre «comillas», las palabras del programa (X10.5, R1.414, F0.2…) y el ejemplo.
 */
function decimalesConPunto(texto: string): string[] {
  const sinCitas = texto.replace(/«[^»]*»/g, '«»');
  return sinCitas.match(/(?<![A-Za-z0-9.#=_-])-?\d+\.\d+/g) ?? [];
}

const PROGRAMAS: { nombre: string; fuente: string }[] = [
  ...EJEMPLOS.map((e) => ({ nombre: e.titulo, fuente: e.fuente })),
  { nombre: 'arcos', fuente: 'G90 G71 G95 G40 ; c\nG54\nT1 D1\nG97 S800 M03\nG00 X46 Z-30\nG02 X50 Z-32 I2.3 K-0.57 F0.2\nG02 X60 Z-40 R1.2\nG01 X-1.7\nM30\n' },
  { nombre: 'plato y rápido en el bruto', fuente: 'G90 G71 G95 G40 ; c\nG54\nT1 D1\nG97 S800 M03\nG00 X30 Z-10\nG01 Z-75.5 F0.2\nG00 X100 Z100\nM30\n' },
  { nombre: 'rosca con A raro', fuente: 'G90 G71 G95 G40 ; c\nG54\nT1 D1\nG97 S800 M03\nG00 X50 Z10\nG86 X40 Z0 Q40 R-30 I4 B1 E0.1 D2 L0.2 C2 A95.5\nM30\n' },
];

describe('números en la prosa de los diagnósticos', () => {
  for (const p of PROGRAMAS) {
    it(`«${p.nombre}»: coma decimal en qué, por qué y cómo`, () => {
      const { diagnosticos } = depurar(p.fuente, 'fagor-8055t', {
        bruto: BARRA, herramientas: [{ numero: 1, radioPunta: 0.4, orientacion: 3 }, { numero: 2, radioPunta: 0.8, orientacion: 3 }, { numero: 3, radioPunta: 0.2, orientacion: 3 }],
      });
      const malos = diagnosticos.flatMap((d) => [d.que, d.porque, d.como].flatMap((t) => decimalesConPunto(t).map((n) => `${d.codigo}: ${n} en «${t.slice(0, 90)}…»`)));
      expect(malos).toEqual([]);
    });
  }

  it('la comprobación detecta un decimal con punto en la prosa (control del propio test)', () => {
    expect(decimalesConPunto('la diferencia es 0.5616 mm')).toEqual(['0.5616']);
    expect(decimalesConPunto('el bloque «G01 Z0.5» y la cota X10.5')).toEqual([]);
  });
});
