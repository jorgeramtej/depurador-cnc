import textoReglas from '../../docs/REGLAS.md?raw';
import fuenteTrayectoria from '../../src/nucleo/trayectoria.ts?raw';
import { describe, expect, it } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { analizar } from '../../src/nucleo/parser';
import { interpretar, LIMITE_BLOQUES_POR_DEFECTO } from '../../src/nucleo/interprete';
import { CODIGOS_DE_INCIDENCIA, codigoDeArcoIncoherente, diagnosticosDeIncidencias, type ContextoValidacion, type Diagnostico, type Regla } from '../../src/validador/regla';
import { validar } from '../../src/validador/validar';
import { TEXTOS, texto } from '../../src/validador/textos';
import { REGLAS } from '../../src/validador/reglas';
import { depurar } from '../../src/validador/depurar';
import { generarCatalogo } from '../../src/validador/catalogo';

const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

function contexto(fuente: string): ContextoValidacion {
  const dialecto = cargarDialecto('fagor-8055t');
  const programa = analizar(fuente, dialecto.sintaxis);
  const traza = interpretar(programa, dialecto, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000 });
  return { programa, dialecto, traza, herramientas: [], toleranciaArco: 0.01 };
}

const diag = (linea: number, extra: Partial<Diagnostico> = {}, colIni = 0): Diagnostico => ({
  codigo: 'E900', gravedad: 'error', rango: { linea, colIni, colFin: colIni + 1 }, indiceBloque: linea - 1,
  que: 'q', porque: 'p', como: 'c', ...extra,
});
const regla = (codigo: string, ds: Diagnostico[], extra: Partial<Regla> = {}): Regla => ({
  codigo, titulo: `Regla ${codigo}`, gravedad: 'error', controles: ['fagor-8055t'], tipos: ['torno'], comprobar: () => ds, ...extra,
});

describe('validar: filtrado de reglas', () => {
  const ctx = contexto('G01 X10 F100\n');
  it('no ejecuta una regla de otro control', () => {
    const r = regla('E901', [diag(1)], { controles: ['haas-torno'] });
    expect(validar(ctx, [r])).toEqual([]);
  });
  it('no ejecuta una regla de fresa con el 8055T', () => {
    const r = regla('E902', [diag(1)], { tipos: ['fresa'] });
    expect(validar(ctx, [r])).toEqual([]);
  });
  it('ejecuta la regla que coincide', () => {
    expect(validar(ctx, [regla('E903', [diag(1)])])).toHaveLength(1);
  });
  it('por defecto usa REGLAS', () => {
    expect(validar(ctx)).toEqual(validar(ctx, REGLAS));
  });
});

describe('validar: límite pendiente y orden', () => {
  const ctx = contexto('G01 X10 F100\n');
  it('error pendiente sale como aviso y termina en el texto de pendiente', () => {
    const [d] = validar(ctx, [regla('E904', [diag(1, { pendiente: true, porque: 'Porque sí.' })])]);
    expect(d.gravedad).toBe('aviso');
    expect(d.porque.endsWith(PENDIENTE)).toBe(true);
  });
  it('no repite el texto si ya lo lleva', () => {
    const [d] = validar(ctx, [regla('E905', [diag(1, { pendiente: true, porque: `Algo. ${PENDIENTE}` })])]);
    expect(d.porque.split(PENDIENTE).length - 1).toBe(1);
    expect(d.porque.endsWith(PENDIENTE)).toBe(true);
  });
  it('añade el texto de pendiente aunque el porqué lo mencione en medio', () => {
    const [d] = validar(ctx, [regla('E914', [diag(1, { pendiente: true, porque: `${PENDIENTE} Y además esto.` })])]);
    expect(d.porque.endsWith(PENDIENTE)).toBe(true);
  });
  it('un error no pendiente sigue siendo error y no cambia el porqué', () => {
    const [d] = validar(ctx, [regla('E906', [diag(1)])]);
    expect(d.gravedad).toBe('error');
    expect(d.porque).toBe('p');
  });
  it('ordena por línea, columna y orden de regla', () => {
    const a = regla('E907', [diag(3), diag(1, {}, 5)]);
    const b = regla('E908', [diag(1, {}, 5), diag(1, {}, 2)]);
    const s = validar(ctx, [a, b]).map((d) => [d.rango.linea, d.rango.colIni, d.codigo]);
    const orden = validar(ctx, [a, b]).map((d) => d.rango.linea);
    expect(orden).toEqual([1, 1, 1, 3]);
    expect(s[0]).toEqual([1, 2, 'E900']);
    // mismas línea y columna: primero la regla que está antes en la lista
    const x = regla('E909', [diag(2, { que: 'de x' })]);
    const y = regla('E910', [diag(2, { que: 'de y' })]);
    expect(validar(ctx, [x, y]).map((d) => d.que)).toEqual(['de x', 'de y']);
    expect(validar(ctx, [y, x]).map((d) => d.que)).toEqual(['de y', 'de x']);
  });
  it('una regla que lanza una excepción da un E000 y las demás siguen', () => {
    const mala = regla('E911', [], { comprobar: () => { throw new Error('boom'); } });
    const ds = validar(ctx, [mala, regla('E912', [diag(1)])]);
    expect(ds.map((d) => d.codigo).sort()).toEqual(['E000', 'E900']);
    const f = ds.find((d) => d.codigo === 'E000')!;
    expect(f.gravedad).toBe('aviso');
    expect(f.que).toContain('E911');
    expect(f.porque).toContain('boom');
  });
});

describe('texto', () => {
  it('rellena los huecos', () => {
    expect(texto('codigoNoValido', { codigo: 'G81', control: 'Fagor 8055T' })).toBe('El código G81 no existe en el control Fagor 8055T.');
  });
  it('un hueco sin valor lanza una excepción', () => {
    expect(() => texto('codigoNoValido', { codigo: 'G81' })).toThrow(/control/);
  });
  it('una clave inexistente lanza una excepción', () => {
    expect(() => texto('noExiste', {})).toThrow(/noExiste/);
  });
  it('el texto de pendiente es el exacto', () => {
    expect(TEXTOS.pendiente).toBe(PENDIENTE);
  });
});

describe('incidencias y códigos', () => {
  it('toda incidencia de trayectoria.ts tiene código en la tabla (y no sobra ninguna)', () => {
    const fuente = fuenteTrayectoria;
    const bloque = /export type TipoIncidencia =([^;]+);/.exec(fuente)![1];
    const tipos = [...bloque.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    expect(tipos.length).toBeGreaterThan(0);
    expect(Object.keys(CODIGOS_DE_INCIDENCIA).sort()).toEqual(tipos);
  });
  it('las asignaciones pedidas', () => {
    const c = (t: keyof typeof CODIGOS_DE_INCIDENCIA) => CODIGOS_DE_INCIDENCIA[t].codigos;
    expect(c('codigoDesconocido')).toEqual(['E001']);
    expect(c('movimientoIndefinido')).toEqual(['E013']);
    expect(c('pendienteValidar')).toEqual(['E112']);
    expect(c('posicionIncierta')).toEqual(['E063']);
    expect(c('limiteEjecucion')).toEqual(['E091']);
    expect(c('arcoIncoherente')).toEqual(['E011', 'E012']);
  });
  it('codigoDeArcoIncoherente separa E011 y E012 por el motivo estructurado', () => {
    expect(codigoDeArcoIncoherente('puntoFueraCircunferencia')).toBe('E011');
    for (const m of ['radioPequeno', 'datosInsuficientes', 'circuloCompletoConR', 'centroIncompleto', 'sinCentroNiRadio'] as const) {
      expect(codigoDeArcoIncoherente(m)).toBe('E012');
    }
  });
  it('diagnosticosDeIncidencias convierte las incidencias de los tipos pedidos', () => {
    const ctx = contexto('G999 X5\nG01 X10 F100\n');
    const ds = diagnosticosDeIncidencias(ctx, ['codigoDesconocido'], (inc, paso) => ({
      ...diag(ctx.programa.bloques[paso.indiceBloque].linea), codigo: 'E001', que: inc.detalle,
    }));
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.every((d) => d.codigo === 'E001')).toBe(true);
    expect(diagnosticosDeIncidencias(ctx, ['limiteEjecucion'], () => diag(1))).toEqual([]);
    expect(diagnosticosDeIncidencias(ctx, ['codigoDesconocido'], () => null)).toEqual([]);
  });
});

describe('depurar y programas de otra máquina', () => {
  it('depurar devuelve contexto y diagnósticos de las reglas dadas', () => {
    const r = depurar('G01 X10 F100\n', 'fagor-8055t', { reglas: [regla('E913', [diag(1)])] });
    expect(r.diagnosticos.map((d) => d.codigo)).toEqual(['E900']);
    expect(r.contexto.traza.pasos.length).toBe(1);
    expect(r.contexto.dialecto.id).toBe('fagor-8055t');
  });
});

describe('límite de ejecución por defecto', () => {
  it('depurar usa la constante del intérprete', () => {
    expect(LIMITE_BLOQUES_POR_DEFECTO).toBe(100000);
    const r = depurar('N10 G01 X1 F100\n(GOTO N10)\n', 'fagor-8055t');
    expect(r.contexto.traza.pasos).toHaveLength(LIMITE_BLOQUES_POR_DEFECTO);
  });
});

describe('docs/REGLAS.md', () => {
  it('está al día con el registro (ejecute npm run reglas)', () => {
    const actual = textoReglas.replace(/\r\n/g, '\n');
    expect(actual).toBe(generarCatalogo(REGLAS));
  });
  it('lista una regla con su código, gravedad, controles y tipos', () => {
    const md = generarCatalogo([regla('E777', [])]);
    expect(md).toContain('| E777 | Regla E777 | error | fagor-8055t | torno |');
  });
});
