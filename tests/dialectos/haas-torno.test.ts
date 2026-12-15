import { describe, expect, it } from 'vitest';
import { cargarDialecto, dialectoDisponible } from '../../src/dialectos/cargar';
import { aplicarCodigo, estadoInicial } from '../../src/nucleo/estado-modal';
import { paginaDe, referenciaDe } from '../../src/validador/paginas';

/**
 * Tests de muestreo de las tablas del torno Haas. Cada comprobación cita la página del PDF
 * (marca `<!-- pág. N -->` del Markdown de docs/manuales/md/HAAS-TORNO) donde se ha leído el dato.
 */
const cargar = () => cargarDialecto('haas-torno');
const codigo = (c: string) => {
  const d = cargar().codigos.get(c);
  if (!d) throw new Error(`Falta ${c}`);
  return d;
};

describe('dialecto haas-torno: registro', () => {
  it('está registrado y es de torno', () => {
    expect(dialectoDisponible('haas-torno')).toBe(true);
    expect(cargar().tipo).toBe('torno');
  });

  it('tiene las funciones G y M de las listas del manual', () => {
    // Lista de códigos G, págs. 349-354 (124 filas, G50 sale dos veces: una sola entrada); lista M, págs. 465-468 (110).
    const codigos = [...cargar().codigos.keys()];
    expect(codigos.filter((c) => c.startsWith('G'))).toHaveLength(123);
    expect(codigos.filter((c) => c.startsWith('M'))).toHaveLength(110);
  });

  it('todos los códigos son de torno y llevan referencia al manual HAAS-TORNO', () => {
    for (const c of cargar().codigos.values()) {
      expect(c.tipos, c.codigo).toEqual(['torno']);
      expect(c.referencia.manual, c.codigo).toBe('HAAS-TORNO');
      expect(c.referencia.pagina, c.codigo).toBeGreaterThan(0);
    }
  });
});

describe('dialecto haas-torno: G71, G72 y G70', () => {
  it('G71: P y Q obligatorias y el resto opcional (pág. 391)', () => {
    // Pág. 391: los parámetros con asterisco son opcionales: D, F, I, K, S, T, U, W; P y Q no lo llevan.
    const d = cargar();
    const g71 = d.ciclos.get('G71');
    expect(g71?.parametros.filter((p) => p.obligatorio).map((p) => p.letra)).toEqual(['P', 'Q']);
    expect(g71?.parametros.filter((p) => !p.obligatorio).map((p) => p.letra).sort()).toEqual(['D', 'F', 'I', 'K', 'S', 'T', 'U', 'W']);
    expect(g71?.referencia.pagina).toBe(391);
    expect(codigo('G71').parametros.obligatorios).toEqual(['P', 'Q']);
    expect(g71?.reglasCoherencia.map((r) => r.id)).toEqual(expect.arrayContaining(['planoG18', 'noModal', 'tipoDeDesbaste']));
  });

  it('G70, G71 y G72 son del grupo 00: no modales (págs. 389, 391, 393 y 463)', () => {
    // Pág. 463: «Los códigos del grupo 00 no son modales; los demás grupos sí lo son».
    for (const c of ['G70', 'G71', 'G72']) {
      expect(codigo(c).grupoModal, c).toBeNull();
      expect(codigo(c).modal, c).toBe(false);
      expect(cargar().ciclos.get(c)?.modal, c).toBeUndefined();
      expect(cargar().ciclos.get(c)?.parametros.filter((p) => p.obligatorio).map((p) => p.letra), c).toEqual(['P', 'Q']);
    }
    expect(codigo('G70').referencia.pagina).toBe(389);
    expect(codigo('G72').referencia.pagina).toBe(393);
  });

  it('G73, G95, G184 y G186 se reconocen sin simular', () => {
    // Págs. 397, 422 y 440: ciclos del torno que solo se reconocen (alcance acordado con el profesor).
    // G74, G75, G76, G90, G92 y G94 se simulan desde la fase 6 (tarea 6.3, tests/dialectos/haas-torno-ciclos-fijos.test.ts).
    for (const c of ['G73', 'G95', 'G184', 'G186']) {
      expect(codigo(c).simulado, c).toBe(false);
      expect(cargar().ciclos.has(c), c).toBe(false);
      expect(codigo(c).notas, c).toContain('No simulado');
    }
    expect(codigo('G112').simulado).toBe(false);
  });
});

describe('dialecto haas-torno: G98, G99, G96 y G90', () => {
  it('G98 y G99 son el avance por minuto y por vuelta, no el plano de retroceso (pág. 424)', () => {
    const d = cargar();
    for (const c of ['G98', 'G99']) {
      expect(codigo(c).grupoModal, c).toBe('tipoAvance');
      expect(codigo(c).referencia.pagina, c).toBe(424);
    }
    expect(Object.keys(d.estadoModal.grupos)).not.toContain('planoRetroceso');
    const e0 = estadoInicial(d, {});
    expect(aplicarCodigo(e0, codigo('G99'), []).estado.tipoAvance).toBe('porVuelta');
    expect(aplicarCodigo(e0, codigo('G98'), []).estado.tipoAvance).toBe('porMinuto');
  });

  it('G96 existe y activa la velocidad de corte constante; G97 la cancela (pág. 423)', () => {
    const d = cargar();
    expect(codigo('G96').grupoModal).toBe('velocidad');
    expect(codigo('G97').grupoModal).toBe('velocidad');
    const e0 = estadoInicial(d, {});
    expect(aplicarCodigo(e0, codigo('G96'), []).estado.velocidadConstante).toBe(true);
    expect(aplicarCodigo(aplicarCodigo(e0, codigo('G96'), []).estado, codigo('G97'), []).estado.velocidadConstante).toBe(false);
    // Pág. 383: G50 S limita las rpm.
    expect(d.estadoModal.destinoS.G50.destino).toBe('limiteRpm');
  });

  it('G90 es un ciclo de torneado del grupo 01, no el modo absoluto (págs. 418-419)', () => {
    const g90 = codigo('G90');
    expect(g90.descripcion).toContain('torneado');
    expect(g90.grupoModal).toBe('movimiento');
    expect(g90.simulado).toBe(true); // fase 6 (tarea 6.3)
    expect([...g90.parametros.obligatorios, ...g90.parametros.opcionales]).toEqual(expect.arrayContaining(['X', 'Z', 'U', 'W', 'I', 'F']));
    expect(codigo('G94').descripcion).toContain('refrentado');
    expect(codigo('G92').descripcion).toContain('roscado');
    expect(cargar().codigos.has('G91')).toBe(false);
  });

  it('absoluto e incremental: X y Z absolutas, U y W incrementales, y G390 / G391 (págs. 219 y 462)', () => {
    // Pág. 219 (5.26): X, Y, Z van respecto al origen y U, V, W respecto a la posición actual.
    // Pág. 462 (7.1.89): G390 absoluto y G391 incremental (grupo 03).
    const d = cargar();
    expect(codigo('G01').parametros.opcionales).toEqual(expect.arrayContaining(['X', 'Z', 'U', 'W']));
    expect(codigo('G390').grupoModal).toBe('cotas');
    expect(codigo('G391').grupoModal).toBe('cotas');
    const e0 = estadoInicial(d, {});
    expect(aplicarCodigo(e0, codigo('G391'), []).estado.cotas).toBe('incrementales');
    expect(aplicarCodigo(aplicarCodigo(e0, codigo('G391'), []).estado, codigo('G390'), []).estado.cotas).toBe('absolutas');
  });
});

describe('dialecto haas-torno: M30 y X en diámetros', () => {
  it('M30 termina el programa (pág. 472) y M02 también (pág. 469)', () => {
    expect(codigo('M30').finPrograma).toBe(true);
    expect(codigo('M30').referencia.pagina).toBe(472);
    expect(codigo('M02').finPrograma).toBe(true);
    expect(codigo('M99').simulado).toBe(false);
  });

  it('G171 y G172 cambian entre radio y diámetro, y el ajuste 285 da el valor por defecto (págs. 439 y 534)', () => {
    const d = cargar();
    expect(codigo('G171').grupoModal).toBe('modoDiametro');
    const k = d.configuracionMaquina.find((x) => x.clave === 'cotaX');
    expect(k?.porDefecto).toBe('diametro');
    expect(k?.referencia.pagina).toBe(534);
    expect(k?.estado).toBe('supuesto');
    const e0 = estadoInicial(d, {});
    expect(e0.cotaX).toBe('diametro');
    expect(aplicarCodigo(e0, codigo('G171'), []).estado.cotaX).toBe('radio');
    expect(aplicarCodigo(aplicarCodigo(e0, codigo('G171'), []).estado, codigo('G172'), []).estado.cotaX).toBe('diametro');
    expect(estadoInicial(d, { cotaX: 'radio' }).cotaX).toBe('radio');
  });

  it('G20 y G21 son las unidades y G00 el movimiento al encender (págs. 371 y 462)', () => {
    const d = cargar();
    expect(codigo('G21').grupoModal).toBe('unidades');
    const e0 = estadoInicial(d, {});
    expect(e0.unidades).toBe('mm');
    expect(e0.movimiento).toBe('G00');
    expect(aplicarCodigo(e0, codigo('G20'), []).estado.unidades).toBe('pulgadas');
  });

  it('las páginas de las reglas salen del manual del torno Haas', () => {
    const d = cargar();
    expect(referenciaDe(d, 'finPrograma')).toMatchObject({ manual: 'HAAS-TORNO', pagina: 472 });
    expect(paginaDe(d, 'tablaG')).toBe('págs. 349-354');
    // Sin página en el manual (sin respaldo): lanza, y la validación lo recoge como E000.
    expect(() => referenciaDe(d, 'g92')).toThrow('HAAS-TORNO');
  });

  it('la cabecera de seguridad cita el manual del torno Haas', () => {
    const c = cargar().cabeceraSeguridad ?? [];
    expect(c.length).toBeGreaterThan(0);
    for (const e of c) expect(e.referencia.manual).toBe('HAAS-TORNO');
  });
});
