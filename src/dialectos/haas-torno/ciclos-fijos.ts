import type { ExpansionCiclo, ExpansorCiclo, OpcionesExpansor } from '../../nucleo/ciclos-tipos';
import type { EstadoModal, Posicion } from '../../nucleo/estado-modal';
import type { Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';

/*
 * Ciclos G74, G75, G76, G81, G82, G83, G90, G92 y G94 del torno Haas (manual HAAS-TORNO, págs. 399-413 y 418-422).
 *
 * El manual los describe con texto y figuras. Lo que se dibuja sigue el texto y las figuras F7.29, F7.32, F7.36,
 * F7.37, F7.39, F7.40, F7.42, F7.47 a F7.51 y F9.9; lo que no dicen va a docs/DUDAS.md (D-056 y D-060 a D-066) y los
 * tramos que se apoyan en una lectura llevan su marca (`idsDuda`) y un aviso `pendienteValidar`.
 *
 * Contrato con el intérprete (como los demás ciclos): `estado.posicion` es la posición de partida S (en el torno, X en
 * radio); `parametros` son las letras tal como se programan. G81, G82 y G83 son modales (el intérprete mueve X en
 * rápido y repite con L); G90, G92 y G94 también (grupo 01): cada bloque con X, Z, U o W repite el ciclo desde la misma S,
 * porque acaban donde empezaron. G74, G75 y G76 son del grupo 00 y no son modales.
 *
 * Las palabras F de los ciclos no son palabras de estado: el CNC la deja activa al acabar (`palabrasFinales`).
 */

const MM_POR_PULGADA = 25.4;
const EPS = 1e-9;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
/** Picoteos, pasadas o ciclos como máximo por llamada: protege de un valor diminuto. */
const MAX_PASOS = 10000;
/** Ajuste 99 (pág. 519): incremento mínimo de las pasadas de G76, 0,0010 pulgadas por defecto. */
const AJUSTE_99_MM = 0.001 * MM_POR_PULGADA;

const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);
/** Cota X en las unidades activas (radios o diámetros) → radio en mm. */
const radioDe = (v: number, e: EstadoModal): number => aMm(e.cotaX === 'diametro' ? v / 2 : v, e);
const signo = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** Frase de cada duda de docs/DUDAS.md que usan estos ciclos, para el aviso de lectura pendiente. */
const LECTURAS: Readonly<Record<string, string>> = {
  'D-056': 'el manual no da el valor de los ajustes 22 y 52 (págs. 507 y 510), ni describe cómo vuelve la herramienta al picoteo: sin ellos en la configuración valen 0',
  'D-060': 'el manual no dice a qué plano vuelve el ciclo (G98 y G99 son avances en el torno, pág. 424), ni qué picoteo hace G83 sin Q ni I (págs. 409-412)',
  'D-062': 'el texto de G94 dice que K se suma «al valor de X», pero el listado y la figura lo ponen en Z (págs. 421-422)',
  'D-063': 'el manual no describe con detalle el chaflán de salida de rosca (ajustes 95 y 96, págs. 406, 420 y 518), la salida en X ni la vuelta a S, ni el paso con G98',
  'D-064': 'el manual no dice el sentido del desplazamiento por flanco de A, el recorrido de P2 y P4, qué hace con P omitido ni el ajuste 86 (págs. 405-408)',
  'D-065': 'el manual no dice hacia dónde se separa D si no hay desplazamiento, ni dónde acaba el ciclo (págs. 399-404)',
};

// ---------------------------------------------------------------- resultados

const sinExpandir = (e: EstadoModal, tipo: TipoIncidencia, detalle: string, idDuda?: string): ExpansionCiclo => ({
  segmentos: [], incidencias: [idDuda ? { tipo, detalle, idDuda } : { tipo, detalle }], posicionFinal: e.posicion,
});
/** Ciclo que no se dibuja porque el manual no define el caso (duda `idDuda`). */
const noSimuladoPorDuda = (e: EstadoModal, idDuda: string, detalle: string): ExpansionCiclo =>
  sinExpandir(e, 'noSimulado', `${detalle} (${idDuda}). No se dibuja el ciclo. ${PENDIENTE}`, idDuda);
const invalido = (e: EstadoModal, codigo: string, que: string): ExpansionCiclo => sinExpandir(e, 'cicloInvalido', `${codigo}: ${que}.`);

/** El plano de estos ciclos es ZX (G18): en otro plano el CNC reinterpreta los ejes y no se simula. */
function planoNoSimulado(e: EstadoModal, codigo: string, pagina: number): ExpansionCiclo | null {
  if (e.plano === 'ZX') return null;
  return sinExpandir(e, 'noSimulado', `El ciclo ${codigo} solo se simula en el plano G18 (ZX), el del torno (pág. ${pagina}). No se dibuja.`);
}

/** Acumula los tramos de un ciclo (X en radio, Z) desde la posición de partida; omite los de longitud cero. */
class Trazado {
  readonly segmentos: Segmento[] = [];
  pos: Posicion;
  readonly dudasUsadas = new Set<string>();

  constructor(private readonly e: EstadoModal, private readonly codigo: string) { this.pos = e.posicion; }

  private agrega(tipo: 'rapido' | 'lineal', x: number, z: number, dudas: readonly string[], pasoRosca?: number): void {
    if (Math.abs(x - this.pos.x) < EPS && Math.abs(z - this.pos.z) < EPS) return;
    for (const id of dudas) this.dudasUsadas.add(id);
    const hasta = { x, y: this.pos.y, z };
    this.segmentos.push({
      tipo, desde: this.pos, hasta, herramienta: this.e.herramienta, indiceBloque: -1, deCiclo: this.codigo,
      ...(pasoRosca !== undefined ? { pasoRosca } : {}),
      ...(dudas.length > 0 ? { idsDuda: [...new Set(dudas)] } : {}),
    });
    this.pos = hasta;
  }

  rapido(x: number, z: number, ...dudas: string[]): void { this.agrega('rapido', x, z, dudas); }
  lineal(x: number, z: number, ...dudas: string[]): void { this.agrega('lineal', x, z, dudas); }
  /** Tramo de roscado: el paso (mm) se conoce solo con avance por vuelta (G99). */
  rosca(x: number, z: number, paso: number | undefined, ...dudas: string[]): void { this.agrega('lineal', x, z, dudas, paso); }

  resultado(p: Record<string, number>, posicionFinal: Posicion = this.pos): ExpansionCiclo {
    const incidencias: Incidencia[] = [...this.dudasUsadas].sort().map((id) => ({
      tipo: 'pendienteValidar', idDuda: id, detalle: `${this.codigo}: ${LECTURAS[id]} (${id}). ${PENDIENTE}`,
    }));
    return {
      segmentos: this.segmentos, incidencias, posicionFinal,
      ...(p.F !== undefined ? { palabrasFinales: [{ letra: 'F', valor: p.F }] } : {}),
    };
  }
}

/** Ajuste numérico dado por la configuración (`ajuste22`…); sin valor válido, `defecto`. */
function ajusteNumero(o: OpcionesExpansor | undefined, clave: string, defecto: number): number {
  const t = o?.config?.[clave];
  const v = t === undefined || t.trim() === '' ? NaN : Number(t);
  return Number.isFinite(v) && v >= 0 ? v : defecto;
}
/** Ajuste que es una longitud (en las unidades del programa) → mm. */
const ajusteLongitud = (o: OpcionesExpansor | undefined, clave: string, e: EstadoModal, defectoMm: number): number => {
  const t = o?.config?.[clave];
  const v = t === undefined || t.trim() === '' ? NaN : Number(t);
  return Number.isFinite(v) && v >= 0 ? aMm(v, e) : defectoMm;
};

/** Destino en X (radio) y en Z de las cotas absolutas X y Z o de las incrementales U y W desde S. */
const destinoX = (e: EstadoModal, p: Record<string, number>): number =>
  p.X !== undefined ? radioDe(p.X, e) : p.U !== undefined ? e.posicion.x + radioDe(p.U, e) : e.posicion.x;
const destinoZ = (e: EstadoModal, p: Record<string, number>): number =>
  p.Z !== undefined ? aMm(p.Z, e) : p.W !== undefined ? e.posicion.z + aMm(p.W, e) : e.posicion.z;

// ---------------------------------------------------------------- G81, G82 y G83

/**
 * Cotas del fondo de cada picoteo, desde R (págs. 411-412): con Q, picoteos iguales; con I, J y K, el primero I, cada
 * uno J menos y nunca menos de K. Devuelve el error si los datos no valen.
 */
function picoteos(e: EstadoModal, p: Record<string, number>, ref: number, fondo: number): number[] | ExpansionCiclo {
  const sentido = signo(fondo - ref);
  const total = Math.abs(fondo - ref);
  const usaIJK = p.I !== undefined || p.J !== undefined || p.K !== undefined;
  const mal = (que: string): ExpansionCiclo => invalido(e, 'G83', `${que}. No se dibuja el ciclo`);
  if (p.Q !== undefined && usaIJK) return mal('no se debe programar Q con I, J y K (pág. 412)');
  const cotas: number[] = [];
  let hecho = 0;
  if (p.Q !== undefined) {
    const q = aMm(p.Q, e);
    if (!(q > EPS)) return mal(`Q debe ser positivo (págs. 411-412); se programó Q${p.Q}`);
    if (total / q > MAX_PASOS) return mal(`con Q${p.Q} haría más de ${MAX_PASOS} picoteos`);
    while (hecho < total - EPS) { hecho = Math.min(hecho + q, total); cotas.push(ref + sentido * hecho); }
    return cotas;
  }
  if (p.I === undefined) {
    return noSimuladoPorDuda(e, 'D-060', 'G83 sin Q ni I: el manual no dice qué profundidad de picoteo usa (págs. 411-412)');
  }
  const I = aMm(p.I, e);
  const J = p.J === undefined ? 0 : aMm(p.J, e);
  if (!(I > EPS) || J < 0 || (p.K !== undefined && !(p.K > 0))) return mal('I y K deben ser positivos y J no negativa (págs. 411-412)');
  if (J > EPS && p.K === undefined) {
    return sinExpandir(e, 'cicloIncompleto', 'Con I y J, al ciclo G83 le falta K, la profundidad mínima de corte (pág. 412). No se dibuja el ciclo.');
  }
  const K = p.K === undefined ? I : aMm(p.K, e);
  for (let n = 0; hecho < total - EPS; n++) {
    if (n >= MAX_PASOS) return mal(`haría más de ${MAX_PASOS} picoteos`);
    hecho = Math.min(hecho + Math.max(I - n * J, K), total);
    cotas.push(ref + sentido * hecho);
  }
  return cotas;
}

/**
 * G81 y G82 (págs. 409-410, F7.39 y F7.40): desde S, rápido en Z hasta el plano R, avance hasta el fondo Z y rápido de
 * vuelta al plano inicial (la Z de S). La pausa P de G82 no mueve ningún eje. G83 (págs. 411-413, F7.42): picoteos desde R;
 * tras cada uno sube en rápido hasta R más el ajuste 52 y baja en rápido hasta la profundidad anterior más el ajuste 22,
 * como G83 de la fresa (D-056). Con C o Y es de herramienta motorizada y el intérprete no llega a llamar al expansor.
 */
function expandirTaladro(codigo: 'G81' | 'G82' | 'G83', e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const plano = planoNoSimulado(e, codigo, 409);
  if (plano) return plano;
  const S = e.posicion;
  // R y Z son cotas absolutas de Z (págs. 409-411). Sin R (solo G83 lo marca opcional) se parte de la Z inicial.
  const ref = p.R !== undefined ? aMm(p.R, e) : S.z;
  const fondo = aMm(p.Z, e);
  const t = new Trazado(e, codigo);
  const dudasR = p.R === undefined ? ['D-060'] : [];
  if (Math.abs(fondo - ref) < EPS) return sinExpandir(e, 'noSimulado', `${codigo}: el fondo Z coincide con el plano R; el ciclo no tiene recorrido. No se dibuja.`);
  if (codigo !== 'G83') {
    t.rapido(S.x, ref, ...dudasR);
    t.lineal(S.x, fondo, ...dudasR);
    t.rapido(S.x, S.z, ...dudasR);
    return t.resultado(p);
  }
  const cotas = picoteos(e, p, ref, fondo);
  if (!Array.isArray(cotas)) return cotas;
  const sentido = signo(fondo - ref);
  const s52 = ajusteLongitud(o, 'ajuste52', e, 0);
  const s22 = ajusteLongitud(o, 'ajuste22', e, 0);
  t.rapido(S.x, ref, ...dudasR);
  const alto = ref - sentido * s52;
  cotas.forEach((z, k) => {
    if (k > 0) {
      const previa = cotas[k - 1];
      t.rapido(S.x, alto, 'D-056');
      const entrada = previa - sentido * s22;
      t.rapido(S.x, (entrada - alto) * sentido < 0 ? alto : entrada, 'D-056');
    }
    t.lineal(S.x, z);
  });
  t.rapido(S.x, S.z);
  return t.resultado(p);
}

// ---------------------------------------------------------------- G90, G92 y G94

/**
 * G90 (págs. 418-419, F7.47 y F7.48): desde S, rápido en X hasta la X del objetivo más I, avance hasta el objetivo (recto
 * o cónico: «se suma I al valor de X en el objetivo»), avance en X hasta la X de S y rápido en Z hasta S.
 */
function expandirG90(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const plano = planoNoSimulado(e, 'G90', 419);
  if (plano) return plano;
  const S = e.posicion;
  const xObj = destinoX(e, p);
  const zObj = destinoZ(e, p);
  const conicidad = aMm(p.I ?? 0, e);
  const t = new Trazado(e, 'G90');
  t.rapido(xObj + conicidad, S.z);
  t.lineal(xObj, zObj);
  t.lineal(S.x, zObj);
  t.rapido(S.x, S.z);
  return t.resultado(p);
}

/**
 * G94 (págs. 421-422, F7.50 y F7.51): desde S, rápido en Z hasta la Z del objetivo más K, avance hasta el objetivo (recto
 * o cónico), avance en Z hasta la Z de S y rápido en X hasta S. El texto dice que K se suma «al valor de X»; el listado y la
 * figura lo ponen en Z, y es lo que se dibuja (D-062).
 */
function expandirG94(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const plano = planoNoSimulado(e, 'G94', 421);
  if (plano) return plano;
  const S = e.posicion;
  const xObj = destinoX(e, p);
  const zObj = destinoZ(e, p);
  const conicidad = aMm(p.K ?? 0, e);
  const dudas = p.K !== undefined && p.K !== 0 ? ['D-062'] : [];
  const t = new Trazado(e, 'G94');
  t.rapido(S.x, zObj + conicidad, ...dudas);
  t.lineal(xObj, zObj, ...dudas);
  t.lineal(xObj, S.z);
  t.rapido(S.x, S.z);
  return t.resultado(p);
}

/** Paso de la rosca (mm): F es el paso solo con avance por vuelta (G99); con G98 es un avance por minuto. */
const pasoDeRosca = (e: EstadoModal, p: Record<string, number>): number | undefined =>
  e.tipoAvance === 'porVuelta' && p.F !== undefined && p.F > 0 ? aMm(p.F, e) : undefined;

/** ¿Está activo el chaflán de salida de rosca? M23 es el valor al encender y M24 lo desactiva (pág. 472). */
const conChaflan = (e: EstadoModal): boolean => e.modalesActivos.get('chaflanRosca') !== 'M24';

/**
 * Chaflán de salida de rosca (págs. 406 y 518, ajustes 95 y 96): el tamaño es el ajuste 95 por el paso (1,000 por defecto)
 * y el ángulo el ajuste 96 (45° por defecto). Devuelve la longitud en Z del chaflán y lo que se aparta de la rosca hacia
 * fuera, o null si no se hace (M24, ajuste 95 a 0 o paso desconocido). D-063.
 */
function chaflanDeSalida(e: EstadoModal, paso: number | undefined, longitudRosca: number, o?: OpcionesExpansor): { z: number; x: number } | null {
  if (!conChaflan(e) || paso === undefined) return null;
  const veces = ajusteNumero(o, 'ajuste95', 1);
  let angulo = ajusteNumero(o, 'ajuste96', 45);
  if (!(angulo > 0 && angulo < 90)) angulo = 45;
  const z = Math.min(veces * paso, longitudRosca);
  if (!(z > EPS)) return null;
  return { z, x: z * Math.tan((angulo * Math.PI) / 180) };
}

/**
 * G92 (págs. 420-421, F7.49): como G90, pero el avance al objetivo es una pasada de roscado de paso F (en G99). Con M23
 * activo la rosca acaba antes del objetivo con un chaflán de salida (ajustes 95 y 96); después, rápido en X hasta la X de
 * S y rápido en Z hasta S. El texto no concreta el chaflán ni la salida (D-063).
 */
function expandirG92(e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const plano = planoNoSimulado(e, 'G92', 420);
  if (plano) return plano;
  const S = e.posicion;
  const xObj = destinoX(e, p);
  const zObj = destinoZ(e, p);
  const largo = Math.abs(zObj - S.z);
  if (largo < EPS) return sinExpandir(e, 'noSimulado', 'G92: el objetivo Z coincide con la Z de partida; la rosca no tiene longitud. No se dibuja el ciclo.');
  const conicidad = aMm(p.I ?? 0, e);
  const paso = pasoDeRosca(e, p);
  const lado = S.x >= xObj ? 1 : -1;
  const dirZ = signo(zObj - S.z);
  const t = new Trazado(e, 'G92');
  t.rapido(xObj + conicidad, S.z);
  const chaflan = chaflanDeSalida(e, paso, largo, o);
  if (chaflan) {
    // Recta de la rosca: X(z) = X objetivo + I · (z − Z objetivo) / (Z de S − Z objetivo).
    const xEn = (z: number): number => xObj + (conicidad * (z - zObj)) / (S.z - zObj);
    const zInicio = zObj - dirZ * chaflan.z;
    t.rosca(xEn(zInicio), zInicio, paso);
    t.rosca(xObj + lado * chaflan.x, zObj, paso, 'D-063');
  } else {
    t.rosca(xObj, zObj, paso);
  }
  // Salida y vuelta: rápido en X hasta la X de S y en Z hasta S (el texto no las concreta: D-063).
  t.rapido(S.x, zObj, 'D-063');
  t.rapido(S.x, S.z, 'D-063');
  return t.resultado(p);
}

// ---------------------------------------------------------------- G76

/**
 * G76 (págs. 405-408, F7.35 a F7.38): cada pasada va de S en rápido hasta la profundidad de la pasada, roscado hasta Z (con
 * conicidad I), chaflán de salida con M23, rápido en X hasta la X de S y rápido en Z hasta S. X es el diámetro del fondo; la
 * cresta está K más allá (exterior si la X de S es mayor que X, interior si es menor).
 * - Pasada N a profundidad D·√N (P1 y P2: cantidad de corte constante) o N·D (P3 y P4: profundidad constante), sin que el
 *   incremento baje del ajuste 99, hasta K menos el margen de acabado (ajuste 86; la lista de ajustes da el 289); con
 *   margen, una última pasada a K. Con A, la punta entra por el flanco: la pasada se desplaza en Z h·tan(A/2) (D-064).
 * - P omitido se toma como P1 (el listado lo describe como «corte de un solo filo (carga constante)», pág. 405); P2 y P4
 *   (doble filo) se dibujan como pasadas radiales porque el manual no describe su recorrido (D-064).
 */
function expandirG76(e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const plano = planoNoSimulado(e, 'G76', 405);
  if (plano) return plano;
  const mal = (que: string): ExpansionCiclo => invalido(e, 'G76', `${que}. No se dibuja el ciclo`);
  if (!(p.D > 0)) return mal(`la profundidad de la primera pasada D debe ser positiva (pág. 405); se programó D${p.D}`);
  if (!(p.K > 0)) return mal(`la altura de la rosca K debe ser positiva (pág. 405); se programó K${p.K}`);
  if (!(p.F > 0)) return mal(`el avance F, que es el paso de la rosca, debe ser positivo (pág. 405); se programó F${p.F}`);
  // Sin P, o con P fuera de 1 a 4, el control usa el ajuste 232 (pág. 526); si no se conoce, se toma P1 y se avisa (D-064).
  const pValida = p.P !== undefined && [1, 2, 3, 4].includes(p.P);
  const ajuste232 = ajusteNumero(o, 'ajuste232', 0);
  const conocido232 = [1, 2, 3, 4].includes(ajuste232);
  const modo = pValida ? p.P! : conocido232 ? ajuste232 : 1;
  if (p.A !== undefined && !(p.A >= 0 && p.A <= 120)) return mal(`el ángulo de la punta A va de 0 a 120 grados (pág. 405); se programó A${p.A}`);
  if (p.X === undefined && p.U === undefined) {
    return noSimuladoPorDuda(e, 'D-064', 'G76 sin X ni U: el listado marca X y U como opcionales (pág. 405), pero sin ellas no hay diámetro del fondo de la rosca');
  }
  if (p.Z === undefined && p.W === undefined) {
    return noSimuladoPorDuda(e, 'D-064', 'G76 sin Z ni W: el listado marca Z y W como opcionales (pág. 405), pero sin ellas no hay longitud de rosca');
  }
  const S = e.posicion;
  const xFondo = destinoX(e, p);
  const zFin = destinoZ(e, p);
  const largo = Math.abs(zFin - S.z);
  if (largo < EPS) return sinExpandir(e, 'noSimulado', 'G76: el objetivo Z coincide con la Z de partida; la rosca no tiene longitud. No se dibuja el ciclo.');
  if (Math.abs(S.x - xFondo) < EPS) {
    return sinExpandir(e, 'noSimulado', 'G76: la X de partida es igual a X; no se sabe si la rosca es exterior o interior (págs. 405-406). No se dibuja el ciclo.');
  }
  const lado = signo(S.x - xFondo); // 1: exterior (la cresta está por encima del fondo); -1: interior
  const dirZ = signo(zFin - S.z);
  const altura = aMm(p.K, e);
  const primera = aMm(p.D, e);
  const conicidad = aMm(p.I ?? 0, e);
  const margen = ajusteLongitud(o, 'ajuste86', e, 0);
  const minimo = ajusteLongitud(o, 'ajuste99', e, AJUSTE_99_MM);
  const util = altura - margen;
  if (!(util > EPS)) return sinExpandir(e, 'noSimulado', 'G76: el margen de acabado (ajuste 86) es mayor o igual que la altura de la rosca K; no queda profundidad que roscar. No se dibuja el ciclo.');

  // Profundidades acumuladas de cada pasada (pág. 407): D·√N o N·D, con incremento mínimo y hasta la profundidad útil.
  const profundidades: number[] = [];
  for (let n = 1, previa = 0; previa < util - EPS; n++) {
    if (n > MAX_PASOS) return sinExpandir(e, 'noSimulado', `G76: la profundidad D es tan pequeña que el ciclo tendría más de ${MAX_PASOS} pasadas; no se dibuja.`);
    const h = Math.min(Math.max(modo <= 2 ? primera * Math.sqrt(n) : primera * n, previa + minimo), util);
    profundidades.push(h);
    previa = h;
  }
  if (margen > EPS) profundidades.push(altura); // pasada de acabado a la profundidad K

  const paso = pasoDeRosca(e, p);
  const chaflan = chaflanDeSalida(e, paso, largo, o);
  const tanFlanco = Math.tan(((p.A ?? 0) * Math.PI) / 360);
  const flanco = (modo === 1 || modo === 3) && (p.A ?? 0) > 0;
  const dudasPasada = flanco || modo === 2 || modo === 4 || (!pValida && !conocido232) ? ['D-064'] : [];
  const t = new Trazado(e, 'G76');
  // Recta del fondo de la rosca: X(z) = X + I · (z − Z) / (Z de S − Z).
  const fondoEn = (z: number): number => xFondo + (conicidad * (z - zFin)) / (S.z - zFin);
  for (const h of profundidades) {
    // Corta el borde delantero (pág. 407): cada pasada más honda avanza h·tan(A/2) en el sentido del roscado y el flanco
    // trasero no se toca. La última pasada acaba en la Z programada (D-064).
    const desplazamiento = flanco ? -dirZ * (altura - h) * tanFlanco : 0;
    const x = (z: number): number => fondoEn(z) + lado * (altura - h);
    const z0 = S.z + desplazamiento;
    const z1 = zFin + desplazamiento;
    t.rapido(x(z0), z0, ...dudasPasada);
    if (chaflan) {
      const zInicio = z1 - dirZ * chaflan.z;
      t.rosca(x(zInicio), zInicio, paso, ...dudasPasada);
      t.rosca(x(z1) + lado * chaflan.x, z1, paso, 'D-063', ...dudasPasada);
    } else {
      t.rosca(x(z1), z1, paso, ...dudasPasada);
    }
    t.rapido(S.x, z1, 'D-063', ...dudasPasada);
    t.rapido(S.x, S.z, 'D-063', ...dudasPasada);
  }
  return t.resultado(p);
}

// ---------------------------------------------------------------- G74 y G75

/**
 * G74 (págs. 399-401, F7.29) y G75 (págs. 402-404, F7.32): picoteo según un eje y desplazamiento según el otro.
 * G74 pica en Z (paso K) y se desplaza en X (paso I, en diámetro: «diámetro positivo», pág. 399); G75 pica en X (paso I, en
 * radio, pág. 402) y se desplaza en Z (paso K).
 * Cada ciclo: picoteo desde el plano de S hasta el fondo, con retroceso rápido del ajuste 22 tras cada picoteo (sin K o I no
 * hay picoteo); en el fondo, si hay D, la herramienta se separa D en rápido, alejándose del sentido del avance, y vuelve en
 * rápido al plano de S. Después se desplaza el paso en rápido hasta la posición de otro ciclo, hasta la cota final (el último
 * intervalo es menor); sin X o U (G74) o sin Z o W (G75), un solo ciclo. Con X y sin paso, dos ciclos: el de S y el final.
 * Al acabar vuelve a S (D-065).
 */
function expandirRanurado(codigo: 'G74' | 'G75', e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const pag = codigo === 'G74' ? 399 : 402;
  const plano = planoNoSimulado(e, codigo, pag);
  if (plano) return plano;
  const mal = (que: string): ExpansionCiclo => invalido(e, codigo, `${que}. No se dibuja el ciclo`);
  for (const l of ['D', 'I', 'K']) {
    if (p[l] !== undefined && !(p[l] > 0)) return mal(`${l} debe ser positivo (pág. ${pag}); se programó ${l}${p[l]}`);
  }
  const S = e.posicion;
  const xObj = destinoX(e, p);
  const zObj = destinoZ(e, p);
  // Eje del picoteo (p) y del desplazamiento (q): G74 pica en Z y se desplaza en X; G75, al revés.
  const picaEnZ = codigo === 'G74';
  const posicion = (q: number, pic: number): { x: number; z: number } => (picaEnZ ? { x: q, z: pic } : { x: pic, z: q });
  const sPic = picaEnZ ? S.z : S.x;
  const sDes = picaEnZ ? S.x : S.z;
  const finPic = picaEnZ ? zObj : xObj;
  const finDes = picaEnZ ? xObj : zObj;
  const pasoPic = picaEnZ ? (p.K === undefined ? undefined : aMm(p.K, e)) : (p.I === undefined ? undefined : aMm(p.I, e));
  const pasoDes = picaEnZ ? (p.I === undefined ? undefined : radioDe(p.I, e)) : (p.K === undefined ? undefined : aMm(p.K, e));
  const separacion = p.D === undefined ? 0 : aMm(p.D, e);

  const hondo = Math.abs(finPic - sPic);
  if (hondo < EPS) return sinExpandir(e, 'noSimulado', `${codigo}: la cota final ${picaEnZ ? 'Z' : 'X'} coincide con la de partida; el ciclo no tiene recorrido. No se dibuja.`);
  const sentidoPic = signo(finPic - sPic);

  // Fondo de cada picoteo y posición de cada ciclo, a partir de S (el último intervalo es menor que el paso).
  const escalones = (desde: number, hasta: number, paso: number | undefined): number[] | null => {
    const total = Math.abs(hasta - desde);
    const sentido = signo(hasta - desde);
    if (paso === undefined) return [hasta];
    if (total / paso > MAX_PASOS) return null;
    const r: number[] = [];
    for (let hecho = 0; hecho < total - EPS;) { hecho = Math.min(hecho + paso, total); r.push(desde + sentido * hecho); }
    return r;
  };
  const fondos = escalones(sPic, finPic, pasoPic);
  const sinCiclosExtra = Math.abs(finDes - sDes) < EPS;
  const desplazamientos = sinCiclosExtra ? [] : escalones(sDes, finDes, pasoDes);
  if (!fondos || desplazamientos === null) {
    return sinExpandir(e, 'noSimulado', `${codigo}: el paso es tan pequeño que el ciclo tendría más de ${MAX_PASOS} picoteos o ciclos; no se dibuja.`);
  }
  const posiciones = [sDes, ...desplazamientos];
  // D se separa «alejándose del sentido en que avanza» el desplazamiento; con un solo ciclo no hay sentido y se toma hacia fuera (D-065).
  const sentidoDes = signo(finDes - sDes);
  const separa = sinCiclosExtra ? 1 : -sentidoDes;
  const s22 = ajusteLongitud(o, 'ajuste22', e, 0);

  const t = new Trazado(e, codigo);
  const ir = (rapido: boolean, q: number, pic: number, ...dudas: string[]): void => {
    const d = posicion(q, pic);
    if (rapido) t.rapido(d.x, d.z, ...dudas); else t.lineal(d.x, d.z, ...dudas);
  };
  for (const q of posiciones) {
    ir(true, q, sPic);
    fondos.forEach((f, k) => {
      if (k > 0) {
        // Retroceso rápido del ajuste 22 (F7.29); nunca más allá del plano de S.
        const sube = fondos[k - 1] - sentidoPic * s22;
        ir(true, q, (sube - sPic) * sentidoPic < 0 ? sPic : sube, 'D-056');
      }
      ir(false, q, f);
    });
    if (separacion > 0) ir(true, q + separa * separacion, finPic, 'D-065');
    ir(true, q + (separacion > 0 ? separa * separacion : 0), sPic);
  }
  // Al acabar vuelve a la posición de partida (D-065).
  ir(true, sDes, sPic, 'D-065');
  return t.resultado(p, S);
}

// ---------------------------------------------------------------- tabla

/** Expansores de los ciclos fijos del torno Haas que no son de perfil (G70, G71 y G72 están en `ciclos.ts`). */
export const expansoresFijos: Record<string, ExpansorCiclo> = {
  G74: (e, p, _prog, _def, o) => expandirRanurado('G74', e, p, o),
  G75: (e, p, _prog, _def, o) => expandirRanurado('G75', e, p, o),
  G76: (e, p, _prog, _def, o) => expandirG76(e, p, o),
  G81: (e, p, _prog, _def, o) => expandirTaladro('G81', e, p, o),
  G82: (e, p, _prog, _def, o) => expandirTaladro('G82', e, p, o),
  G83: (e, p, _prog, _def, o) => expandirTaladro('G83', e, p, o),
  G90: (e, p) => expandirG90(e, p),
  G92: (e, p, _prog, _def, o) => expandirG92(e, p, o),
  G94: (e, p) => expandirG94(e, p),
};
