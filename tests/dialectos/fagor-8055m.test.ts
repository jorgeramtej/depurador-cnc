import { describe, expect, it } from 'vitest';
import { cargarDialecto, dialectoDisponible } from '../../src/dialectos/cargar';
import { REGISTRO } from '../../src/dialectos/registro';

/**
 * Tests de muestreo de las tablas del Fagor 8055M. Cada comprobación cita la página del PDF
 * (marca `<!-- pág. N -->` del Markdown de docs/manuales/md/8055M) donde se ha leído el dato.
 */
const cargar = () => cargarDialecto('fagor-8055m');

describe('dialecto fagor-8055m: registro', () => {
  it('está registrado y es de fresa', () => {
    expect(dialectoDisponible('fagor-8055m')).toBe(true);
    expect(cargar().tipo).toBe('fresa');
  });

  it('tiene las funciones G y M de las listas del manual', () => {
    // Tabla de funciones G, págs. 62-64 (102 filas; no son códigos aparte «G28-G29», «G41 N», «G42 N»,
    // «G77S» ni «G78S»: quedan en las notas de G28, G41, G42, G77 y G78); funciones M, págs. 74-80.
    const codigos = [...cargar().codigos.keys()];
    expect(codigos.filter((c) => c.startsWith('G'))).toHaveLength(97);
    expect(codigos.filter((c) => c.startsWith('M'))).toHaveLength(14);
  });

  it('todos los códigos son de fresa y llevan referencia al manual 8055M', () => {
    for (const c of cargar().codigos.values()) {
      expect(c.tipos, c.codigo).toEqual(['fresa']);
      expect(c.referencia.manual, c.codigo).toBe('8055M');
      expect(c.referencia.pagina, c.codigo).toBeGreaterThan(0);
    }
  });
});

describe('dialecto fagor-8055m: muestreo de códigos', () => {
  it('G81: ciclo modal con I obligatorio y X, Y, Z, K opcionales', () => {
    // Pág. 158 (9.7): «G81 G98/G99 X Y Z I K»; X/Y opcionales, Z por defecto la posición actual,
    // K0 si no se programa. Pág. 145: el ciclo queda activo (zona de influencia).
    const d = cargar();
    const g81 = d.codigos.get('G81');
    expect(g81?.grupoModal).toBe('ciclo');
    expect(g81?.modal).toBe(true);
    expect(g81?.parametros.obligatorios).toEqual(['I']);
    expect(g81?.parametros.opcionales).toEqual(expect.arrayContaining(['X', 'Y', 'Z', 'K']));
    expect(g81?.referencia.pagina).toBe(158);
    const ciclo = d.ciclos.get('G81');
    expect(ciclo?.modal).toBe(true);
    expect(ciclo?.referenciaModal?.pagina).toBe(145);
    expect(ciclo?.parametros.filter((p) => p.obligatorio).map((p) => p.letra)).toEqual(['I']);
    expect(ciclo?.parametros.find((p) => p.letra === 'K')?.unidad).toBe('cs');
  });

  it('G82: K es obligatorio', () => {
    // Pág. 161: «Será obligatorio definirlo, si no se desea temporización se programará K0».
    const ciclo = cargar().ciclos.get('G82');
    expect(ciclo?.parametros.find((p) => p.letra === 'K')?.obligatorio).toBe(true);
  });

  it('G98 y G99 son modales del grupo de retroceso y G98 es el valor por defecto', () => {
    // Pág. 150 (9.5): G98 retrocede al plano de partida y G99 al de referencia. Apéndice A,
    // pág. 438: G98 lleva las marcas M y D (modal y por defecto); G99, M y V.
    const d = cargar();
    expect(d.codigos.get('G98')).toMatchObject({ grupoModal: 'planoRetroceso', modal: true, porDefecto: true });
    expect(d.codigos.get('G99')).toMatchObject({ grupoModal: 'planoRetroceso', modal: true });
    expect(d.codigos.get('G99')?.porDefecto).toBeUndefined();
    expect(d.codigos.get('G98')?.referencia.pagina).toBe(150);
  });

  it('G80 anula el ciclo fijo y es el valor por defecto', () => {
    // Pág. 148 (9.3): G80 anula el ciclo; apéndice A, pág. 438: M y D.
    const d = cargar();
    expect(d.codigos.get('G80')).toMatchObject({ grupoModal: 'ciclo', porDefecto: true });
    expect(d.estadoModal.cancelanCiclo.codigos).toEqual(['G80', 'G74']);
  });

  it('G43 y G44 son la compensación de longitud, grupo propio', () => {
    // Pág. 140 (8.2): G43 aplica la compensación longitudinal, G44 la anula; modal.
    const d = cargar();
    expect(d.codigos.get('G43')).toMatchObject({ grupoModal: 'compLongitud', modal: true });
    expect(d.codigos.get('G43')?.referencia.pagina).toBe(140);
    expect(d.estadoModal.grupos.compLongitud?.efectos).toEqual({ G43: { compLongitud: true }, G44: { compLongitud: false } });
  });

  it('G17 es el plano XY, grupo plano, y su valor inicial es un supuesto', () => {
    // Pág. 40 (3.2): G17 selecciona el plano XY y el eje longitudinal Z. Pág. 41: al encender se
    // asume el plano del parámetro máquina IPLANE (D-029).
    const d = cargar();
    expect(d.codigos.get('G17')).toMatchObject({ grupoModal: 'plano', modal: true });
    expect(d.estadoModal.grupos.plano?.efectos?.G17).toEqual({ plano: 'XY' });
    const plano = d.configuracionMaquina.find((k) => k.clave === 'plano');
    expect(plano).toMatchObject({ porDefecto: 'G17', estado: 'supuesto', idDuda: 'D-029' });
  });

  it('M30 termina el programa', () => {
    // Pág. 75 (5.7.4): final de programa con vuelta al comienzo, idéntica a M02.
    const m30 = cargar().codigos.get('M30');
    expect(m30?.finPrograma).toBe(true);
    expect(m30?.referencia.pagina).toBe(75);
  });

  it('G96 existe en la fresadora, pero como avance superficial y no como velocidad del cabezal', () => {
    // Pág. 68 (5.2.3): el manual del 8055M sí lista G96 («velocidad del punto de corte constante»),
    // pero lo define como avance F del punto de corte; G97 (pág. 69) es el avance del centro de la
    // herramienta y el valor por defecto. No cambia ningún campo del estado.
    const d = cargar();
    expect(d.codigos.get('G96')?.referencia.pagina).toBe(68);
    expect(d.codigos.get('G97')).toMatchObject({ porDefecto: true });
    expect(d.estadoModal.grupos.velocidad?.efectos).toEqual({ G96: {}, G97: {} });
  });

  it('los ciclos de mecanizado múltiple, cajeras y palpador solo se reconocen', () => {
    // Págs. 62-64: G60-G68, G75, G76 y G210-G212 existen en la lista (G87 y G88 se simulan desde la F6); el alcance acordado
    // con el profesor solo simula los ciclos de taladrado.
    const d = cargar();
    for (const c of ['G60', 'G61', 'G62', 'G63', 'G64', 'G65', 'G66', 'G67', 'G68', 'G75', 'G76', 'G210', 'G211', 'G212']) {
      expect(d.codigos.get(c)?.simulado, c).toBe(false);
      expect(d.ciclos.has(c), c).toBe(false);
    }
  });

  it('los ciclos simulados tienen su tabla de parámetros y son modales', () => {
    // Págs. 153-191: G69, G81-G89 (G87 y G88, cajeras). G79 y G80 son códigos (págs. 146 y 148).
    const d = cargar();
    expect([...d.ciclos.keys()].sort()).toEqual(['G69', 'G81', 'G82', 'G83', 'G84', 'G85', 'G86', 'G87', 'G88', 'G89']);
    for (const c of d.ciclos.values()) {
      expect(c.modal, c.codigo).toBe(true);
      expect(d.codigos.get(c.codigo)?.simulado, c.codigo).toBe(true);
      expect(c.reglasCoherencia.some((r) => r.id === 'zonaInfluencia'), c.codigo).toBe(true);
    }
    expect(d.codigos.get('G79')).toBeDefined();
    expect(d.codigos.get('G80')).toBeDefined();
  });

  it('los datos dudosos de los ciclos remiten a una duda', () => {
    // G83 (D-030), G69 (D-031), G86 (D-033) y G84 (D-035): ver docs/DUDAS.md.
    const d = cargar();
    expect(['G83', 'G69', 'G86', 'G84'].map((c) => d.ciclos.get(c)?.idDuda)).toEqual(['D-030', 'D-031', 'D-033', 'D-035']);
  });
});

describe('dialecto fagor-8055m: el 8055T no cambia', () => {
  it('el 8055T sigue registrado con ciclos no modales', () => {
    expect(REGISTRO['fagor-8055t']?.ciclos.some((c) => c.modal)).toBe(false);
  });
});
