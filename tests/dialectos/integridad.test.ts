import { describe, expect, it } from 'vitest';
import textoDudas from '../../docs/DUDAS.md?raw';
import { cargarDialecto, construirDialecto, dialectoDisponible } from '../../src/dialectos/cargar';
import { extraerIdsDudas, GRUPOS_MODALES, validarDialecto } from '../../src/dialectos/esquema';
import { REGISTRO } from '../../src/dialectos/registro';
import { fixtureInvalido, fixtureValido } from './fixture-invalido';

const idsDudas = extraerIdsDudas(textoDudas);

describe('docs/DUDAS.md', () => {
  it('tiene introducción y formato de entrada', () => {
    expect(textoDudas).toMatch(/^# Dudas sobre los manuales/m);
    expect(textoDudas).toContain('Formato de cada entrada');
  });

  it('cada entrada tiene título único y los cinco campos', () => {
    const titulos = [...textoDudas.matchAll(/^## (D-\d{3,}) · .+$/gm)].map((m) => m[1]);
    expect(titulos.length).toBeGreaterThan(0);
    expect(new Set(titulos).size).toBe(titulos.length);
    const bloques = textoDudas.split(/^## /m).slice(1);
    for (const b of bloques) {
      // Una duda resuelta solo conserva dónde estaba y el resultado.
      const resuelta = /^D-\d{3,} · .+ — resuelta\r?\n/.test(b);
      // Una retirada (limitación del modelo, no duda del manual) solo conserva el número y el motivo.
      if (/^D-\d{3,} — retirada/.test(b)) continue;
      const campos = resuelta
        ? ['Dónde:', 'Resultado:']
        : ['Dónde:', 'Qué no está claro:', 'Qué hace la herramienta mientras tanto:', 'Cómo comprobarlo en la máquina:', 'Resultado:'];
      for (const campo of campos) {
        expect(b, `${b.split('\n')[0]} sin «${campo}»`).toContain(`- ${campo}`);
      }
    }
  });

  it('extraerIdsDudas encuentra los D-NNN', () => {
    expect(idsDudas.has('D-001')).toBe(true);
    expect(idsDudas.has('D-007')).toBe(true);
  });
});

describe('validación del esquema (fixture)', () => {
  it('acepta un dialecto correcto', () => {
    expect(validarDialecto(fixtureValido, idsDudas)).toEqual([]);
  });

  it('detecta todos los fallos del fixture inválido', () => {
    const e = validarDialecto(fixtureInvalido, idsDudas).join('\n');
    expect(e).toContain('código G00: falta la referencia');
    expect(e).toContain('código G01: la referencia debe tener página mayor que 0');
    expect(e).toContain('código G02: es pendiente y no indica idDuda');
    expect(e).toContain('código G03: la duda D-999 no existe');
    expect(e).toContain('código G04: código repetido');
    expect(e).toContain('código G05: grupoModal desconocido «inventado»');
    expect(e).toContain('sintaxis.comentario: la referencia debe tener página mayor que 0');
    expect(e).toContain('configuración cotaX: es pendiente y no indica idDuda');
    expect(e).toContain('código G12: «supuesto» solo se admite en la configuración de máquina');
    expect(e).toContain('configuración unidades: es supuesto y no indica idDuda');
    expect(e).toContain('código G06: trayectoria fuera del grupo movimiento');
    expect(e).toContain('código G07: usoCotas y trayectoria no pueden ir juntos');
    expect(e).toContain('código G08: código de movimiento simulado sin trayectoria');
    expect(e).toContain('código G09: suprimeMovimiento no puede ir con usoCotas ni con trayectoria');
    expect(e).toContain('código G10: trayectoria no válida «espiral»');
    expect(e).toContain('código G11: suprimeMovimiento no válido «quizas»');
    expect(e).toContain('código G12: falta aproximacion (eje y letra de la distancia)');
    expect(e).toContain('código G13: sinEjes no válido «algunos»');
    expect(e).toContain('ciclo G81: terminaEn no válido «nunca»');
    expect(e).toContain('ciclo G82: falta aproximacion (eje y letra de la distancia)');
    expect(e).toContain('ciclo G83 (fin): la referencia debe tener página mayor que 0');
    expect(e).toContain('ciclo G84: aproximacion solo con terminaEn aproximacion');
    expect(e).toContain('ciclo G84: eje de aproximacion no válido «Q»');
  });

  it('GRUPOS_MODALES incluye los grupos del diseño', () => {
    for (const g of ['movimiento', 'plano', 'cotas', 'unidades', 'compRadio', 'compLongitud', 'origen', 'tipoAvance', 'velocidad', 'cabezal', 'ciclo']) {
      expect(GRUPOS_MODALES).toContain(g);
    }
  });
});

describe('carga de dialectos', () => {
  it('construirDialecto indexa códigos por nombre', () => {
    const d = construirDialecto(fixtureValido);
    expect(d.codigos.get('G00')?.grupoModal).toBe('movimiento');
  });

  it('un dialecto no registrado no está disponible y cargarlo lanza error claro', () => {
    for (const id of ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'] as const) {
      if (!dialectoDisponible(id)) expect(() => cargarDialecto(id)).toThrow(/no está disponible todavía/);
    }
  });
});

describe('integridad de los dialectos registrados', () => {
  it('el registro solo contiene ids coherentes con su clave', () => {
    for (const [id, json] of Object.entries(REGISTRO)) expect(json.id).toBe(id);
  });

  for (const [id, json] of Object.entries(REGISTRO)) {
    it(`${id} cumple el esquema`, () => {
      expect(validarDialecto(json, idsDudas)).toEqual([]);
      expect(cargarDialecto(json.id).id).toBe(id);
    });
  }
});
