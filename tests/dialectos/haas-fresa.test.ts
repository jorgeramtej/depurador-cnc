import { describe, expect, it } from 'vitest';
import { cargarDialecto, dialectoDisponible } from '../../src/dialectos/cargar';
import { aplicarCodigo, estadoInicial } from '../../src/nucleo/estado-modal';
import { paginaDe, referenciaDe } from '../../src/validador/paginas';

/**
 * Tests de muestreo de las tablas de la fresa Haas. Cada comprobación cita la página del PDF
 * (marca `<!-- pág. N -->` del Markdown de docs/manuales/md/HAAS-FRESA) donde se ha leído el dato.
 */
const cargar = () => cargarDialecto('haas-fresa');
const codigo = (c: string) => {
  const d = cargar().codigos.get(c);
  if (!d) throw new Error(`Falta ${c}`);
  return d;
};

describe('dialecto haas-fresa: registro', () => {
  it('está registrado y es de fresa', () => {
    expect(dialectoDisponible('haas-fresa')).toBe(true);
    expect(cargar().tipo).toBe('fresa');
  });

  it('tiene las funciones G y M de las listas del manual', () => {
    // Lista de códigos G, págs. 351-355 (111 funciones); lista M, págs. 467-469 (94).
    const codigos = [...cargar().codigos.keys()];
    expect(codigos.filter((c) => c.startsWith('G'))).toHaveLength(111);
    expect(codigos.filter((c) => c.startsWith('M'))).toHaveLength(94);
  });

  it('todos los códigos son de fresa y llevan referencia al manual HAAS-FRESA', () => {
    for (const c of cargar().codigos.values()) {
      expect(c.tipos, c.codigo).toEqual(['fresa']);
      expect(c.referencia.manual, c.codigo).toBe('HAAS-FRESA');
      expect(c.referencia.pagina, c.codigo).toBeGreaterThan(0);
    }
    for (const c of cargar().ciclos.values()) expect(c.referencia.manual, c.codigo).toBe('HAAS-FRESA');
  });
});

describe('dialecto haas-fresa: G81 y los ciclos fijos', () => {
  it('G81: Z, R y F obligatorios y el resto opcional (págs. 409 y 463)', () => {
    // Pág. 463 (7.4): «Las direcciones Z, R y F son datos obligatorios para todos los ciclos preprogramados».
    // Pág. 409 (G81): E, L, R, X, Y llevan asterisco de opcional; R se trata como obligatoria por la pág. 463 (D-051).
    const g81 = cargar().ciclos.get('G81');
    expect(g81?.parametros.filter((p) => p.obligatorio).map((p) => p.letra)).toEqual(['Z', 'R', 'F']);
    expect(g81?.parametros.filter((p) => !p.obligatorio).map((p) => p.letra).sort()).toEqual(['E', 'L', 'X', 'Y']);
    expect(g81?.referencia.pagina).toBe(409);
    expect(codigo('G81').parametros.obligatorios).toEqual(['Z', 'R', 'F']);
    expect(g81?.reglasCoherencia.map((r) => r.id)).toEqual(expect.arrayContaining(['modal', 'zrfObligatorios', 'planoDeRetroceso']));
  });

  it('el ciclo es modal y lo cancelan G80, G00 y G01 (págs. 409 y 463)', () => {
    // Pág. 463 (7.5): «Un ciclo preprogramado permanece activo hasta que G80, G00 o G01 lo cancelan».
    const d = cargar();
    expect(codigo('G81').grupoModal).toBe('ciclo');
    expect(codigo('G81').modal).toBe(true);
    expect(d.ciclos.get('G81')?.modal).toBe(true);
    expect(d.ciclos.get('G81')?.referenciaModal?.pagina).toBe(463);
    expect(d.estadoModal.cancelanCiclo.codigos).toEqual(['G80', 'G00', 'G01']);
    expect(d.estadoModal.cancelanCiclo.referencia.pagina).toBe(463);
    expect(codigo('G80').referencia.pagina).toBe(409);
  });

  it('G73, G81 a G86 y G89 se simulan con su tabla; G74 y los demás solo se reconocen', () => {
    // Págs. 403-418. G74 (pág. 405) no es G84 con el husillo invertido: se reconoce sin simular.
    const d = cargar();
    for (const c of ['G73', 'G81', 'G82', 'G83', 'G84', 'G85', 'G86', 'G89']) {
      expect(codigo(c).simulado, c).toBe(true);
      expect(d.ciclos.has(c), c).toBe(true);
      expect(codigo(c).grupoModal, c).toBe('ciclo');
    }
    for (const c of ['G74', 'G76', 'G77', 'G12', 'G13', 'G150', 'G156', 'G31', 'G35', 'G36', 'G37', 'G174', 'G184']) {
      expect(codigo(c).simulado, c).toBe(false);
      expect(d.ciclos.has(c), c).toBe(false);
    }
    expect(codigo('G74').notas).toContain('Solo se reconoce');
  });

  it('G83: Q incremental y el ajuste 52 (págs. 412, 413 y 515)', () => {
    // Pág. 412: Q «profundidad de picoteo, siempre incremental». Pág. 413: no se usa Q con I, J y K; el ajuste 52
    // fija la distancia por encima de R. Pág. 515: ajuste 52 «G83 Retraer por encima de R».
    const g83 = cargar().ciclos.get('G83');
    expect(g83?.referencia.pagina).toBe(412);
    expect(g83?.parametros.find((p) => p.letra === 'Q')?.significado).toContain('incremental');
    expect(g83?.reglasCoherencia.find((r) => r.id === 'ajuste52')?.descripcion).toContain('ajuste 52');
    expect(g83?.reglasCoherencia.find((r) => r.id === 'iJkOQ')?.descripcion).toContain('no se usa Q');
  });

  it('G82 y G89 llevan P en segundos y G84 no necesita M03 (págs. 411, 415 y 418)', () => {
    const d = cargar();
    expect(d.ciclos.get('G82')?.parametros.find((p) => p.letra === 'P')?.unidad).toBe('s');
    expect(d.ciclos.get('G89')?.parametros.find((p) => p.letra === 'P')?.unidad).toBe('s');
    expect(d.ciclos.get('G84')?.reglasCoherencia.map((r) => r.id)).toContain('husilloAutomatico');
  });

  it('lo que el manual no aclara está pendiente con su duda (págs. 403-404 y 416-418)', () => {
    // G73 con K y Q (D-053) y la salida de G85, G86 y G89, que solo está en las figuras (D-052).
    const d = cargar();
    expect(d.ciclos.get('G73')).toMatchObject({ estado: 'pendiente', idDuda: 'D-053' });
    for (const c of ['G85', 'G86', 'G89']) expect(d.ciclos.get(c), c).toMatchObject({ estado: 'pendiente', idDuda: 'D-052' });
    expect(d.ciclos.get('G81')?.estado).toBe('verificado');
  });
});

describe('dialecto haas-fresa: G98 y G99', () => {
  it('son el plano de retroceso de los ciclos, no el avance del torno (págs. 421 y 422)', () => {
    const d = cargar();
    expect(codigo('G98').grupoModal).toBe('planoRetroceso');
    expect(codigo('G99').grupoModal).toBe('planoRetroceso');
    expect(codigo('G98').referencia.pagina).toBe(421);
    expect(codigo('G99').referencia.pagina).toBe(422);
    expect(codigo('G98').incompatibleCon).toEqual(['G99']);
    // En el torno Haas (pág. 424 de HAAS-TORNO) son el avance por minuto y por vuelta.
    expect(cargarDialecto('haas-torno').codigos.get('G98')?.grupoModal).toBe('tipoAvance');
    // No tocan el avance: ese es G93, G94 y G95 (grupo 05, pág. 420).
    const e0 = estadoInicial(d, {});
    expect(aplicarCodigo(e0, codigo('G99'), []).estado.tipoAvance).toBe(e0.tipoAvance);
    expect(codigo('G95').grupoModal).toBe('tipoAvance');
    expect(aplicarCodigo(e0, codigo('G95'), []).estado.tipoAvance).toBe('porVuelta');
    expect(d.ciclos.get('G81')?.referenciaFin.pagina).toBe(421);
  });
});

describe('dialecto haas-fresa: G70, G71 y G72', () => {
  it('G70 es un círculo de agujeros, no el ciclo de acabado del torno (págs. 401 y 462)', () => {
    // Pág. 401: I radio, J ángulo inicial, L número de agujeros; grupo 00 (no modal); exige un ciclo fijo activo.
    const d = cargar();
    const g70 = codigo('G70');
    expect(g70.referencia.pagina).toBe(401);
    expect(g70.descripcion).toContain('agujeros');
    expect(g70.grupoModal).toBeNull();
    expect(g70.modal).toBe(false);
    expect(g70.parametros.obligatorios).toEqual(['I', 'L']);
    expect(g70.parametros.opcionales).toEqual(['J']);
    expect(g70.notas).toContain('NO es un ciclo de torno');
    expect(g70.notas).toContain('ciclo fijo activo');
    expect(d.ciclos.has('G70')).toBe(false);
    // En el torno Haas (pág. 389 de HAAS-TORNO) G70 es el ciclo de acabado, con P y Q.
    const torno = cargarDialecto('haas-torno').ciclos.get('G70');
    expect(torno?.parametros.map((p) => p.letra)).toEqual(['P', 'Q']);
  });

  it('G71 es un arco de agujeros y G72 una línea de agujeros (pág. 402)', () => {
    expect(codigo('G71').parametros.obligatorios).toEqual(['I', 'K', 'L']);
    expect(codigo('G72').parametros.obligatorios).toEqual(['I', 'L']);
    for (const c of ['G70', 'G71', 'G72']) {
      expect(codigo(c).simulado, c).toBe(false);
      expect(codigo(c).grupoModal, c).toBeNull();
    }
    expect(codigo('G71').referencia.pagina).toBe(402);
    expect(codigo('G72').referencia.pagina).toBe(402);
  });
});

describe('dialecto haas-fresa: G43, H y G90/G91', () => {
  it('G43 exige H distinto de cero y G49 cancela la compensación de longitud (págs. 380 y 387)', () => {
    // Pág. 380: «Se debe introducir una dirección H distinta de cero». Pág. 387: G49 cancela G43, G44 y G143.
    const d = cargar();
    expect(codigo('G43').grupoModal).toBe('compLongitud');
    expect(codigo('G43').parametros.obligatorios).toEqual(['H']);
    expect(codigo('G43').referencia.pagina).toBe(380);
    expect(codigo('G49').referencia.pagina).toBe(387);
    const e0 = estadoInicial(d, {});
    expect(e0.compLongitud).toBe(false);
    const e1 = aplicarCodigo(e0, codigo('G43'), []).estado;
    expect(e1.compLongitud).toBe(true);
    expect(aplicarCodigo(e1, codigo('G49'), []).estado.compLongitud).toBe(false);
    expect(referenciaDe(d, 'corrector')).toMatchObject({ manual: 'HAAS-FRESA', pagina: 380 });
    expect(referenciaDe(d, 'correctorVacio')).toMatchObject({ pagina: 380 });
  });

  it('G90 y G91 son absoluto e incremental, a diferencia del torno Haas (pág. 419)', () => {
    const d = cargar();
    expect(codigo('G90').grupoModal).toBe('cotas');
    expect(codigo('G91').grupoModal).toBe('cotas');
    const e0 = estadoInicial(d, {});
    expect(aplicarCodigo(e0, codigo('G91'), []).estado.cotas).toBe('incrementales');
    expect(aplicarCodigo(aplicarCodigo(e0, codigo('G91'), []).estado, codigo('G90'), []).estado.cotas).toBe('absolutas');
    expect(cargarDialecto('haas-torno').codigos.has('G91')).toBe(false);
  });
});

describe('dialecto haas-fresa: M30 y valores al encender', () => {
  it('M30 termina el programa (pág. 476) y M02 también (pág. 470)', () => {
    expect(codigo('M30').finPrograma).toBe(true);
    expect(codigo('M30').referencia.pagina).toBe(476);
    expect(codigo('M02').finPrograma).toBe(true);
    expect(codigo('M02').referencia.pagina).toBe(470);
    expect(referenciaDe(cargar(), 'finPrograma')).toMatchObject({ manual: 'HAAS-FRESA', pagina: 476 });
    expect(codigo('M99').simulado).toBe(false);
  });

  it('los valores al encender llevan página o duda (págs. 249, 368, 419, 420 y 508)', () => {
    const d = cargar();
    for (const k of d.configuracionMaquina) {
      expect(k.referencia.manual, k.clave).toBe('HAAS-FRESA');
      expect(k.idDuda, k.clave).toBe('D-049');
    }
    expect(d.configuracionMaquina.find((k) => k.clave === 'unidades')?.referencia.pagina).toBe(508);
    expect(d.configuracionMaquina.find((k) => k.clave === 'movimientoInicial')?.estado).toBe('pendiente');
    // Pág. 249: G40 es la configuración al encender y se marca como valor fijo.
    expect(codigo('G40').porDefecto).toBe(true);
    const e0 = estadoInicial(d, {});
    expect(e0).toMatchObject({ plano: 'XY', cotas: 'absolutas', unidades: 'mm', compRadio: 'ninguna', tipoAvance: 'porMinuto', movimiento: null });
  });

  it('G20 y G21 son las unidades (pág. 371)', () => {
    const e0 = estadoInicial(cargar(), {});
    expect(aplicarCodigo(e0, codigo('G20'), []).estado.unidades).toBe('pulgadas');
  });

  it('las páginas de las reglas salen del manual de la fresa Haas', () => {
    const d = cargar();
    expect(paginaDe(d, 'tablaG')).toBe('págs. 351-355');
    expect(paginaDe(d, 'funcionM')).toBe('págs. 467-469');
    // Sin página en el manual (sin respaldo): lanza, y la validación lo recoge como E000.
    expect(() => referenciaDe(d, 'movimientoInicial')).toThrow('HAAS-FRESA');
  });

  it('la cabecera de seguridad cita el manual de la fresa Haas', () => {
    const c = cargar().cabeceraSeguridad ?? [];
    expect(c.length).toBeGreaterThan(0);
    for (const e of c) expect(e.referencia.manual).toBe('HAAS-FRESA');
  });
});
