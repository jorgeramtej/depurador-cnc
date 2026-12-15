import { describe, it, expect } from 'vitest';
import { tokenizar } from '../../src/nucleo/lexer';
import type { SintaxisDialecto } from '../../src/nucleo/tipos';

// Sintaxis de prueba (no son datos reales de ningún dialecto).
const sintaxisPuntoYComa: SintaxisDialecto = {
  comentario: [{ inicio: ';' }],
  palabrasClave: ['GOTO', 'IF'],
  prefijoParametro: 'P',
  borradoBloque: '/',
};
const sintaxisParentesis: SintaxisDialecto = {
  comentario: [{ inicio: '(', fin: ')' }],
  palabrasClave: ['GOTO'],
  prefijoParametro: '#',
  borradoBloque: '/',
};

describe('lexer', () => {
  it('tokeniza un bloque simple', () => {
    const [linea] = tokenizar('N10 G01 X20.5 Z-3 F0.2', sintaxisPuntoYComa);
    expect(linea.map((t) => [t.tipo, t.texto])).toEqual([
      ['letra', 'N'], ['numero', '10'],
      ['letra', 'G'], ['numero', '01'],
      ['letra', 'X'], ['numero', '20.5'],
      ['letra', 'Z'], ['numero', '-3'],
      ['letra', 'F'], ['numero', '0.2'],
    ]);
    expect(linea[4].rango).toEqual({ linea: 1, colIni: 8, colFin: 9 });
    expect(linea[5].rango).toEqual({ linea: 1, colIni: 9, colFin: 13 });
  });

  it('reconoce comentarios según el dialecto', () => {
    const [l1] = tokenizar('G00 X0 ; retirada', sintaxisPuntoYComa);
    const ultimo = l1[l1.length - 1];
    expect(ultimo.tipo).toBe('comentario');
    expect(ultimo.texto).toBe('; retirada');

    const [l2] = tokenizar('G00 (Retirada) X0', sintaxisParentesis);
    expect(l2.map((t) => t.tipo)).toEqual(['letra', 'numero', 'comentario', 'letra', 'numero']);
    expect(l2[2].texto).toBe('(Retirada)'); // conserva mayúsculas/minúsculas
  });

  it('lexer tolera formato de Windows', () => {
    const lineas = tokenizar('%PROG\r\n\tg01 x10  \r\n\r\nM30\r\n', sintaxisPuntoYComa);
    const todos = lineas.flat();
    expect(todos.some((t) => t.tipo === 'desconocido')).toBe(false);
    expect(lineas[1].map((t) => t.texto)).toEqual(['G', '01', 'X', '10']);
    expect(lineas[2]).toEqual([]);
    expect(lineas[3].map((t) => t.texto)).toEqual(['M', '30']);
    expect(lineas[3][0].rango.linea).toBe(4);
  });

  it('marca caracteres desconocidos', () => {
    const [linea] = tokenizar('G01 X10 ¿', sintaxisPuntoYComa);
    const desc = linea.filter((t) => t.tipo === 'desconocido');
    expect(desc).toHaveLength(1);
    expect(desc[0].rango.colIni).toBe(8);
  });

  it('separa números con signo y decimales sin cero', () => {
    const [linea] = tokenizar('X-.5', sintaxisPuntoYComa);
    expect(linea[1]).toMatchObject({ tipo: 'numero', texto: '-.5' });
  });

  it('reconoce palabras clave, parámetros, operadores, paréntesis y coma', () => {
    const [linea] = tokenizar('if (p1>=2) goto n20', sintaxisPuntoYComa);
    expect(linea.map((t) => [t.tipo, t.texto])).toEqual([
      ['palabraClave', 'IF'], ['parenAbre', '('], ['parametro', 'P1'],
      ['operador', '>='], ['numero', '2'], ['parenCierra', ')'],
      ['palabraClave', 'GOTO'], ['letra', 'N'], ['numero', '20'],
    ]);
    const [l2] = tokenizar('#5=#5+1,2', { ...sintaxisParentesis, comentario: [] });
    expect(l2.map((t) => t.tipo)).toEqual(
      ['parametro', 'operador', 'parametro', 'operador', 'numero', 'coma', 'numero']);
  });

  it('distingue resta de signo y conserva cadenas', () => {
    const [l1] = tokenizar('P1-2', sintaxisPuntoYComa);
    expect(l1.map((t) => t.tipo)).toEqual(['parametro', 'operador', 'numero']);
    const [l2] = tokenizar('MSG "Hola Mundo"', sintaxisPuntoYComa);
    expect(l2[l2.length - 1]).toMatchObject({ tipo: 'cadena', texto: '"Hola Mundo"' });
  });

  it('reconoce el borrado de bloque solo al inicio de línea', () => {
    const [l1] = tokenizar('/ G01 X1', sintaxisPuntoYComa);
    expect(l1[0]).toMatchObject({ tipo: 'borrado', texto: '/' });
    const [l2] = tokenizar('P1/2', sintaxisPuntoYComa);
    expect(l2[1]).toMatchObject({ tipo: 'operador', texto: '/' });
  });

  it('la coma decimal no rompe el lexer', () => {
    const [linea] = tokenizar('X10,5', sintaxisPuntoYComa);
    expect(linea.map((t) => t.tipo)).toEqual(['letra', 'numero', 'coma', 'numero']);
  });

  it('trata cualquier espacio en blanco (incluido NBSP) como separador', () => {
    const [linea] = tokenizar('G01\u00A0X1\u2003Y2\fZ3', sintaxisPuntoYComa);
    expect(linea.map((t) => t.texto)).toEqual(['G', '01', 'X', '1', 'Y', '2', 'Z', '3']);
  });

  it('las palabras clave se normalizan igual en todas las líneas', () => {
    const lineas = tokenizar('goto 10\nGoTo 20\nif', { ...sintaxisPuntoYComa, palabrasClave: ['goto', 'if'] });
    expect(lineas.map((l) => l[0])).toMatchObject([
      { tipo: 'palabraClave', texto: 'GOTO' },
      { tipo: 'palabraClave', texto: 'GOTO' },
      { tipo: 'palabraClave', texto: 'IF' },
    ]);
  });

  it('fuzz: nunca lanza y los rangos quedan dentro de la línea', () => {
    let semilla = 12345;
    const azar = (): number => {
      semilla = (semilla * 1664525 + 1013904223) >>> 0;
      return semilla / 4294967296;
    };
    const alfabeto = [
      ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
      '\t', '\u00A0', 'ñ', 'é', '€', '\u037E', '\u00AD', '\n',
    ];
    for (const sintaxis of [sintaxisPuntoYComa, sintaxisParentesis]) {
      for (let n = 0; n < 300; n++) {
        const largo = Math.floor(azar() * 40);
        let texto = '';
        for (let i = 0; i < largo; i++) texto += alfabeto[Math.floor(azar() * alfabeto.length)];
        const lineas = tokenizar(texto, sintaxis);
        const fuentes = texto.split(/\r\n|\r|\n/);
        expect(lineas).toHaveLength(fuentes.length);
        lineas.forEach((tokens, i) => {
          for (const t of tokens) {
            expect(t.rango.linea).toBe(i + 1);
            expect(t.rango.colIni).toBeGreaterThanOrEqual(0);
            expect(t.rango.colFin).toBeGreaterThan(t.rango.colIni);
            expect(t.rango.colFin).toBeLessThanOrEqual(fuentes[i].length);
          }
        });
      }
    }
  });
});
