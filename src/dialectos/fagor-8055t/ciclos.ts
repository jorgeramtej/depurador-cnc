import { calcularArco } from '../../nucleo/arcos';
import type { ExpansionCiclo, ExpansorCiclo, OpcionesExpansor } from '../../nucleo/ciclos-tipos';
import type { EstadoModal, Posicion } from '../../nucleo/estado-modal';
import type { DatosArcoIncoherente, Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';
import type { Programa } from '../../nucleo/ast';
import {
  barrido, dentroDeRegion, desplazar, distancia, intervalosLibres, maximoEntre, partirMonotono, puntoDe, seguir,
  segmentoDentro, subirHasta, type Demasia, type TramoLibre, type Tramo,
} from '../../nucleo/geometria-perfil';
import { CONVENCION_ARCO_8055T } from './arcos';
import { leerPerfil, type TramoPerfil } from './perfil';
import { numeroEs } from '../../comun/formato';

/*
 * Expansión de los ciclos fijos del Fagor 8055T (manual de programación, cap. 9).
 *
 * Cada expansor recibe las letras del ciclo TAL COMO SE PROGRAMAN y devuelve los
 * tramos en unidades internas (mm; X en radio). La conversión depende de lo que el
 * manual dice de cada letra:
 * - X y Q: cotas absolutas «según las unidades activas, radios o diámetros».
 * - C (G81, G84), L, e I (G84, G85): «en radios», aunque las cotas vayan en diámetros.
 * - Z, R, M, K y las letras de G83 (I, B, D, H, C) son distancias según Z.
 * - D de G81-G85: el manual no dice si va en radios o en diámetros (D-014); se toma en
 *   radios, que es lo que hace geométrica la «retirada a 45°».
 * Todas pasan de pulgadas a mm con G70 (pág. 253).
 *
 * Estructura (para las Tareas 1.11 y 1.12): utilidades de unidades y de tramos
 * (`Trazado`), un expansor genérico de tramos (G81, G82, G84, G85), el de G83 y la
 * tabla `expansores`. Los ciclos nuevos se añaden como funciones y en la tabla.
 */

const MM_POR_PULGADA = 25.4;
/** Tolerancia de arcos por defecto del proyecto (mm), si el intérprete no da otra. */
const TOLERANCIA_ARCO = 0.01;
const EPS = 1e-9;
const DOS_PI = 2 * Math.PI;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

type Eje = 'x' | 'z';

// ---------------------------------------------------------------- unidades

/** Longitud programada → mm (G70 pulgadas, pág. 253). */
const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);

/** Cota X en las unidades activas (radios o diámetros) → radio en mm. */
const cotaX = (v: number, e: EstadoModal): number => aMm(e.cotaX === 'diametro' ? v / 2 : v, e);

// ---------------------------------------------------------------- resultados

const sinExpandir = (
  e: EstadoModal, tipo: TipoIncidencia, detalle: string, posicionFinal: Posicion = e.posicion, idDuda?: string,
): ExpansionCiclo => ({
  segmentos: [], incidencias: [idDuda ? { tipo, detalle, idDuda } : { tipo, detalle }], posicionFinal,
});

/** Ciclo que no se dibuja porque el manual no define el caso (duda `idDuda`). */
const noSimuladoPorDuda = (e: EstadoModal, idDuda: string, detalle: string, posicionFinal: Posicion = e.posicion): ExpansionCiclo =>
  sinExpandir(e, 'noSimulado', `${detalle} (${idDuda}). No se dibuja el ciclo. ${PENDIENTE}`, posicionFinal, idDuda);

/**
 * Aviso de que el dibujo aplica una lectura pendiente de validar (duda `idDuda`). El
 * validador lo convierte en aviso: el detalle lleva el id y el texto exigido.
 */
const lecturaPendiente = (idDuda: string, detalle: string): Incidencia => ({
  tipo: 'pendienteValidar', idDuda, detalle: `${detalle} (${idDuda}). ${PENDIENTE}`,
});

/** El plano de los ciclos es ZX (pág. 351); con otro plano el CNC reinterpreta los ejes y no se simula. */
function planoNoSimulado(e: EstadoModal, codigo: string): ExpansionCiclo | null {
  if (e.plano === 'ZX') return null;
  return sinExpandir(e, 'noSimulado', `El ciclo ${codigo} solo se simula en el plano ZX: en otro plano el CNC asigna sus parámetros a otros ejes (pág. 351). No se dibuja.`);
}

/** Acumula los tramos de un ciclo desde la posición de partida. Omite los tramos de longitud cero. */
class Trazado {
  readonly segmentos: Segmento[] = [];
  pos: Posicion;
  /** Dudas que afectan a TODOS los tramos (p. ej. la disposición, D-013). */
  readonly dudasGenerales = new Set<string>();
  /** Dudas que afectan a los tramos que se trazan ahora (ver `conDudas`). */
  private dudasTemporales: readonly string[] = [];
  /** Dudas que han marcado algún tramo: el ciclo da una incidencia por cada una. */
  readonly dudasUsadas = new Set<string>();

  constructor(private readonly e: EstadoModal, private readonly codigo: string) {
    this.pos = e.posicion;
  }

  private agrega(s: Omit<Segmento, 'desde' | 'herramienta' | 'indiceBloque' | 'deCiclo'>): void {
    if (Math.abs(s.hasta.x - this.pos.x) < EPS && Math.abs(s.hasta.z - this.pos.z) < EPS && Math.abs(s.hasta.y - this.pos.y) < EPS) return;
    // El intérprete pone `indiceBloque` (y vuelve a poner `deCiclo`).
    const ids = [...new Set([...this.dudasGenerales, ...this.dudasTemporales])];
    for (const id of ids) this.dudasUsadas.add(id);
    this.segmentos.push({
      ...s, desde: this.pos, herramienta: this.e.herramienta, indiceBloque: -1, deCiclo: this.codigo,
      ...(ids.length > 0 ? { idsDuda: ids } : {}),
    });
    this.pos = s.hasta;
  }

  /** Traza con `fn` marcando sus tramos con las dudas dadas (si `si` es verdadero). */
  conDudas(ids: readonly (string | false)[], fn: () => void): void {
    const antes = this.dudasTemporales;
    this.dudasTemporales = [...antes, ...ids.filter((x): x is string => x !== false)];
    try { fn(); } finally { this.dudasTemporales = antes; }
  }

  rapido(hasta: Posicion): void { this.agrega({ tipo: 'rapido', hasta }); }
  /** Avance lineal; `pasoRosca` (mm) solo en los tramos de roscado. */
  lineal(hasta: Posicion, pasoRosca?: number): void { this.agrega({ tipo: 'lineal', hasta, ...(pasoRosca !== undefined ? { pasoRosca } : {}) }); }
  arco(hasta: Posicion, centro: Posicion, sentido: 'horario' | 'antihorario'): void {
    this.agrega({ tipo: 'arco', hasta, centro, sentido, plano: 'ZX' });
  }
}

// ---------------------------------------------------------------- G81, G82, G84, G85

/** Datos de cada ciclo de tramos: eje de las pasadas y páginas del manual. */
interface DefTramos {
  codigo: string;
  /** Eje según el que se mueven las pasadas: Z en el torneado (G81, G84), X en el refrentado (G82, G85). */
  ejePasada: Eje;
  curvo: boolean;
  /** Página de los parámetros (C = 0 es error), de los de la segunda página, del funcionamiento y de las consideraciones. */
  pag: { parametros: number; parametros2: number; funcionamiento: number; consideraciones: number };
}

const TRAMOS: Record<'G81' | 'G82' | 'G84' | 'G85', DefTramos> = {
  G81: { codigo: 'G81', ejePasada: 'z', curvo: false, pag: { parametros: 376, parametros2: 377, funcionamiento: 378, consideraciones: 379 } },
  G82: { codigo: 'G82', ejePasada: 'x', curvo: false, pag: { parametros: 380, parametros2: 381, funcionamiento: 382, consideraciones: 383 } },
  G84: { codigo: 'G84', ejePasada: 'z', curvo: true, pag: { parametros: 386, parametros2: 387, funcionamiento: 388, consideraciones: 389 } },
  G85: { codigo: 'G85', ejePasada: 'x', curvo: true, pag: { parametros: 390, parametros2: 391, funcionamiento: 392, consideraciones: 393 } },
};

/** Punto en coordenadas del ciclo: `a` según el eje de las pasadas, `b` según el eje en que se profundiza. */
interface PuntoAB { a: number; b: number }

/** Arco del perfil en el plano ZX (Z abscisa, X ordenada; antihorario = de Z hacia X, como G03, pág. 294). */
interface ArcoPerfil { cz: number; cx: number; radio: number; angulo0: number; barrido: number; sentido: 'horario' | 'antihorario' }

const modulo2Pi = (v: number): number => ((v % DOS_PI) + DOS_PI) % DOS_PI;

/** Ángulo de un punto (z, x) visto desde el centro del arco. */
const anguloDe = (arco: ArcoPerfil, z: number, x: number): number => Math.atan2(x - arco.cx, z - arco.cz);

/** ¿El ángulo cae dentro del arco? `estricto`: sin contar los extremos. */
function enArco(arco: ArcoPerfil, angulo: number, estricto: boolean): boolean {
  const t = arco.sentido === 'antihorario' ? modulo2Pi(angulo - arco.angulo0) : modulo2Pi(arco.angulo0 - angulo);
  const margen = 1e-9;
  if (estricto) return t > margen && t < arco.barrido - margen;
  return t <= arco.barrido + margen || t >= DOS_PI - margen;
}

/**
 * Ciclo de tramos (G81, G82, G84, G85). Lectura del manual que se implementa
 * (G81, págs. 376-379; G82, 380-383; G84, 386-389; G85, 390-393):
 * - Perfil: del punto inicial (X,Z) al final (R,Q), recto o, en G84/G85, en arco con
 *   centro en (X+I, Z+K). Tras el punto final el perfil sigue por el escalón hasta la
 *   cota de partida (figuras de las págs. 376 y 380: G81 sube según X por Z = R; G82
 *   sale según Z por X = Q).
 * - Pasadas (págs. 378, 382, 388, 392): todas con el mismo paso, igual o inferior a C,
 *   desde la cota de partida hasta el perfil desplazado por las demasías (L según X,
 *   M según Z). La última pasada queda a la demasía del punto inicial. Cada pasada:
 *   1-2 en rápido a la nueva cota, 2-3 en G01 hasta el perfil desplazado, 3-4 retirada
 *   y 4-5 retroceso en rápido hasta la cota de partida del eje de pasada.
 * - Retirada 3-4 (págs. 376-377 y equivalentes): D ≠ 0, en rápido a 45° hasta la
 *   distancia D; D = 0, la salida coincide con la entrada; sin D, en G01 siguiendo el
 *   perfil hasta la pasada anterior.
 * - F ≠ 0: pasada final de desbaste paralela al perfil, manteniendo L y M. H ≠ 0: pasada
 *   de acabado sobre el perfil (figuras de las págs. 377 y 379). Cómo se entra y se sale
 *   de ellas se lee en las figuras (D-018).
 * - El ciclo acaba siempre en el punto de llamada (págs. 379, 383, 389 y 393).
 * - Disposición: el punto de llamada está del lado del punto final (R,Q) según el eje de
 *   profundización y del lado del punto inicial (X,Z) según el eje de pasada, como en
 *   las figuras; otras disposiciones se resuelven por simetría (D-013).
 */
function expandirTramos(t: DefTramos, e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const { codigo, pag } = t;
  const plano = planoNoSimulado(e, codigo);
  if (plano) return plano;

  // C = 0 es un error del CNC (págs. 376, 380, 386 y 390).
  if (p.C === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: el paso C no puede valer 0; el CNC da error (pág. ${pag.parametros}).`);
  // Valores negativos: el manual no dice qué hace el CNC (D-015). No se dibuja nada que pueda cortar el perfil.
  const negativos = (['C', 'D', 'L', 'M'] as const).filter((l) => p[l] !== undefined && p[l] < 0);
  if (negativos.length > 0) {
    return noSimuladoPorDuda(e, 'D-015', `${codigo}: ${negativos.join(', ')} con valor negativo; el manual no dice cómo lo trata el CNC`);
  }

  // Unidades (ver cabecera). L va «en radios» (pág. 377); M según Z.
  const paso = aMm(p.C, e);
  const distancia = p.D === undefined ? undefined : aMm(p.D, e);
  const demasia: Record<Eje, number> = { x: aMm(p.L ?? 0, e), z: aMm(p.M ?? 0, e) };
  const inicioPerfil = { z: aMm(p.Z, e), x: cotaX(p.X, e) };
  const finPerfil = { z: aMm(p.R, e), x: cotaX(p.Q, e) };

  // Arco del perfil (G84, G85): centro (X+I, Z+K), I en radios (págs. 387 y 391).
  let arco: ArcoPerfil | undefined;
  if (t.curvo) {
    const desde: Posicion = { x: inicioPerfil.x, y: e.posicion.y, z: inicioPerfil.z };
    const hasta: Posicion = { x: finPerfil.x, y: e.posicion.y, z: finPerfil.z };
    const r = calcularArco({
      desde, hasta, plano: 'ZX', sentido: 'antihorario',
      centro: { i: aMm(p.I, e), k: aMm(p.K, e) }, convencion: CONVENCION_ARCO_8055T,
    }, o?.toleranciaArco ?? TOLERANCIA_ARCO);
    if (!r.ok) {
      const detalle = r.motivo === 'puntoFueraCircunferencia'
        ? `el punto final (R,Q) no está en la circunferencia de centro (X+I, Z+K): radio inicial ${r.radioInicio === undefined ? '?' : numeroEs(r.radioInicio, 4)} mm, radio final ${r.radioFin === undefined ? '?' : numeroEs(r.radioFin, 4)} mm`
        : 'el centro coincide con el punto inicial';
      const x = sinExpandir(e, 'arcoIncoherente', `${codigo}: ${detalle} (I y K, pág. ${pag.parametros2}). No se dibuja el ciclo.`);
      const arco: DatosArcoIncoherente = {
        motivo: r.motivo, plano: 'ZX', tolerancia: o?.toleranciaArco ?? TOLERANCIA_ARCO,
        ...(r.radioInicio !== undefined ? { radioInicio: r.radioInicio } : {}),
        ...(r.radioFin !== undefined ? { radioFin: r.radioFin } : {}),
        ...(r.motivo === 'puntoFueraCircunferencia' && r.error !== undefined ? { diferencia: r.error } : {}),
      };
      return { ...x, incidencias: [{ ...x.incidencias[0], arco }] };
    }
    const base = { cz: r.centro.z, cx: r.centro.x, radio: r.radio };
    const angulo0 = Math.atan2(inicioPerfil.x - base.cx, inicioPerfil.z - base.cz);
    const giro = modulo2Pi(Math.atan2(finPerfil.x - base.cx, finPerfil.z - base.cz) - angulo0);
    // El manual no dice el sentido del arco (D-016): se toma el arco menor de 180°, que
    // es el de las figuras (págs. 386 y 390). Con 180° (o sin recorrido) no se decide.
    if (giro < 1e-6 || Math.abs(giro - Math.PI) < 1e-6) {
      return noSimuladoPorDuda(e, 'D-016', `${codigo}: el arco del perfil es una semicircunferencia (o no tiene recorrido) y el manual no dice en qué sentido se recorre`);
    }
    arco = giro < Math.PI
      ? { ...base, angulo0, barrido: giro, sentido: 'antihorario' }
      : { ...base, angulo0, barrido: DOS_PI - giro, sentido: 'horario' };
  }

  // Coordenadas del ciclo: `a` = eje de pasada, `b` = eje de profundización.
  const ea: Eje = t.ejePasada;
  const eb: Eje = ea === 'z' ? 'x' : 'z';
  const aAB = (q: { x: number; z: number }): PuntoAB => ({ a: q[ea], b: q[eb] });
  const aPos = (q: PuntoAB): Posicion => (ea === 'z' ? { x: q.b, y: e.posicion.y, z: q.a } : { x: q.a, y: e.posicion.y, z: q.b });
  const P0 = aAB(inicioPerfil);
  const P1 = aAB(finPerfil);
  const S = aAB(e.posicion);

  // Lado del punto de llamada (D-013): según b, hacia donde va el perfil de P0 a P1;
  // según a, hacia donde está P0 respecto a P1. Si el perfil no lo decide, el punto de llamada.
  const sb = Math.sign(P1.b - P0.b) || Math.sign(S.b - P0.b);
  const sa = Math.sign(P0.a - P1.a) || Math.sign(S.a - P0.a);
  if (sb === 0 || sa === 0) {
    return noSimuladoPorDuda(e, 'D-013', `${codigo}: el punto de llamada está sobre el perfil y no se puede saber hacia dónde mecanizar`);
  }
  const demA = demasia[ea];
  const demB = demasia[eb];
  const letraDem = (eje: Eje): string => (eje === 'x' ? 'L' : 'M');
  const nombre = (eje: Eje): string => eje.toUpperCase();

  // Consideraciones (págs. 379, 383, 389, 393): distancias mínimas del punto de partida;
  // si la posición no es correcta, el CNC da error.
  if ((S.b - P1.b) * sb < demB - EPS) {
    return sinExpandir(e, 'cicloInvalido', `${codigo}: la distancia según ${nombre(eb)} entre el punto de partida y el punto final (R,Q) debe ser igual o mayor que ${letraDem(eb)} y la herramienta debe quedar fuera del perfil; el CNC da error de posición (pág. ${pag.consideraciones}).`);
  }
  if ((S.a - P0.a) * sa < demA - EPS) {
    return sinExpandir(e, 'cicloInvalido', `${codigo}: la distancia según ${nombre(ea)} entre el punto de partida y el punto inicial (X,Z) debe ser igual o mayor que ${letraDem(ea)} y la herramienta debe quedar fuera del perfil; el CNC da error de posición (pág. ${pag.consideraciones}).`);
  }

  // Arco: no puede tener máximos ni mínimos según b dentro del recorrido (D-016), y no
  // puede sobresalir hacia el punto de llamada según a (posición incorrecta).
  if (arco) {
    const extremos = (eje: Eje): number[] => (eje === 'x' ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI]);
    if (extremos(eb).some((f) => enArco(arco!, f, true))) {
      return noSimuladoPorDuda(e, 'D-016', `${codigo}: el arco del perfil cambia de sentido según ${nombre(eb)}; las figuras del manual solo muestran arcos que no lo hacen y no se sabe cómo lo mecaniza el CNC`);
    }
    for (const f of extremos(ea).filter((g) => enArco(arco!, g, true))) {
      const q = aAB({ z: arco.cz + arco.radio * Math.cos(f), x: arco.cx + arco.radio * Math.sin(f) });
      if ((S.a - q.a) * sa < demA - EPS) {
        return sinExpandir(e, 'cicloInvalido', `${codigo}: el arco del perfil sobresale según ${nombre(ea)} más allá del punto de partida; el CNC da error de posición (pág. ${pag.consideraciones}).`);
      }
    }
  }

  // Perfil desplazado por las demasías hacia el punto de llamada.
  const desplazado = (q: PuntoAB, dA: number, dB: number): PuntoAB => ({ a: q.a + sa * dA, b: q.b + sb * dB });

  /** Perfil (real o desplazado) con su escalón: tramo P0-P1 y escalón desde P1 hasta la cota b de partida. */
  interface Perfil { p0: PuntoAB; p1: PuntoAB; arco?: ArcoPerfil }
  const perfilReal: Perfil = { p0: P0, p1: P1, arco };
  const perfilDesplazado: Perfil = {
    p0: desplazado(P0, demA, demB),
    p1: desplazado(P1, demA, demB),
    arco: arco && (() => {
      const c = desplazado(aAB({ z: arco!.cz, x: arco!.cx }), demA, demB);
      const cz = ea === 'z' ? c.a : c.b;
      const cx = ea === 'z' ? c.b : c.a;
      return { ...arco!, cz, cx };
    })(),
  };

  /** Punto del arco a la cota `b` (el arco es monótono según b: hay uno solo). */
  const puntoArco = (ar: ArcoPerfil, b: number): PuntoAB => {
    const candidatos = eb === 'x'
      ? (() => { const s = Math.asin(Math.max(-1, Math.min(1, (b - ar.cx) / ar.radio))); return [s, Math.PI - s]; })()
      : (() => { const c = Math.acos(Math.max(-1, Math.min(1, (b - ar.cz) / ar.radio))); return [c, -c]; })();
    const f = candidatos.find((g) => enArco(ar, g, false)) ?? candidatos[0];
    const q = aAB({ z: ar.cz + ar.radio * Math.cos(f), x: ar.cx + ar.radio * Math.sin(f) });
    // La cota b es la pedida (evita errores de redondeo en las comparaciones de niveles).
    return { a: q.a, b };
  };

  /** ¿La cota b está en el escalón (a la altura del punto final o más allá)? */
  const enEscalon = (pf: Perfil, b: number): boolean => (b - pf.p1.b) * sb >= -EPS;

  /** Cota a del perfil a la altura b: donde termina una pasada que llega desde el punto de llamada. */
  const aEnNivel = (pf: Perfil, b: number): number => {
    if (enEscalon(pf, b)) return pf.p1.a;
    if (pf.arco) return puntoArco(pf.arco, b).a;
    return pf.p0.a + ((pf.p1.a - pf.p0.a) * (b - pf.p0.b)) / (pf.p1.b - pf.p0.b);
  };

  const tr = new Trazado(e, codigo);
  const centro = (ar: ArcoPerfil): Posicion => ({ x: ar.cx, y: e.posicion.y, z: ar.cz });

  // Lecturas pendientes que aplica este dibujo (una incidencia por duda, al final).
  const detallesDuda = new Map<string, string>();
  // D-013: disposición distinta de la de las figuras (punto de llamada por encima y a la
  // derecha del perfil: sa = sb = +1 en los cuatro ciclos). Afecta a todo el ciclo.
  if (sa !== 1 || sb !== 1) {
    tr.dudasGenerales.add('D-013');
    detallesDuda.set('D-013', `${codigo}: la disposición del perfil y del punto de llamada no es la de las figuras del manual (págs. ${pag.parametros}-${pag.consideraciones}); se dibuja por simetría`);
  }
  // D-014: D distinta de 0 con cotas en diámetros se toma en radios.
  const dudaD = distancia !== undefined && distancia !== 0 && e.cotaX === 'diametro';
  if (dudaD) detallesDuda.set('D-014', `${codigo}: con cotas en diámetros, la distancia de seguridad D se toma en radios (pág. ${pag.parametros})`);
  // D-016: con demasías, el arco desplazado es el arco trasladado L según X y M según Z.
  const dudaArco = arco !== undefined && (demA !== 0 || demB !== 0);
  if (dudaArco) detallesDuda.set('D-016', `${codigo}: con demasías L y M, el desbaste llega al arco trasladado L según X y M según Z (pág. ${pag.parametros2})`);

  /** Sigue el perfil en G01 (o G02/G03) desde la cota b actual hasta la cota `hasta`, hacia el punto de llamada. */
  const seguirPerfil = (pf: Perfil, desdeB: number, hastaB: number): void => {
    if (!enEscalon(pf, desdeB)) {
      const llegaAlEscalon = enEscalon(pf, hastaB);
      const destino = llegaAlEscalon ? pf.p1 : (pf.arco ? puntoArco(pf.arco, hastaB) : { a: aEnNivel(pf, hastaB), b: hastaB });
      if (pf.arco) tr.arco(aPos(destino), centro(pf.arco), pf.arco.sentido);
      else tr.lineal(aPos(destino));
      if (!llegaAlEscalon) return;
    }
    tr.lineal(aPos({ a: pf.p1.a, b: hastaB }));
  };

  // Pasadas de desbaste: de la cota de partida hasta la demasía del punto inicial.
  const bFinal = perfilDesplazado.p0.b;
  const total = (S.b - bFinal) * sb;
  if (total > EPS) {
    const n = Math.ceil(total / paso - 1e-9);
    const pasoReal = total / n;
    let anterior = S.b;
    for (let k = 1; k <= n; k++) tr.conDudas([dudaArco && 'D-016'], () => {
      const b = k === n ? bFinal : S.b - sb * k * pasoReal;
      tr.rapido(aPos({ a: S.a, b }));                       // 1-2 en G00
      const aFin = aEnNivel(perfilDesplazado, b);
      tr.lineal(aPos({ a: aFin, b }));                       // 2-3 en G01
      if (distancia === undefined) {
        seguirPerfil(perfilDesplazado, b, anterior);         // 3-4 siguiendo el perfil hasta la pasada anterior
        tr.rapido(aPos({ a: S.a, b: anterior }));            // 4-5
      } else if (distancia === 0) {
        tr.rapido(aPos({ a: S.a, b }));                      // la salida coincide con la entrada
      } else {
        tr.conDudas([dudaD && 'D-014'], () => {
          tr.rapido(aPos({ a: aFin + sa * distancia, b: b + sb * distancia })); // 3-4 a 45°
          tr.rapido(aPos({ a: S.a, b: b + sb * distancia }));                    // 4-5
        });
      }
      anterior = b;
    });
  }

  /**
   * Pasada final (de desbaste con F, de acabado con H), leída de las figuras (D-018):
   * en rápido a la cota del punto inicial, en G01 hasta él, por el perfil hasta el punto
   * final, por el escalón hasta la cota de partida y en rápido al punto de llamada.
   */
  const pasadaFinal = (pf: Perfil): void => {
    tr.rapido(aPos({ a: S.a, b: pf.p0.b }));
    tr.lineal(aPos(pf.p0));
    if (pf.arco) tr.arco(aPos(pf.p1), centro(pf.arco), pf.arco.sentido);
    else tr.lineal(aPos(pf.p1));
    tr.lineal(aPos({ a: pf.p1.a, b: S.b }));
    tr.rapido(aPos(S));
  };
  const conF = p.F !== undefined && p.F !== 0;
  const conH = p.H !== undefined && p.H !== 0;
  // D-018: el camino de cada pasada final se ve en la figura de la pág. 379; con F y H a
  // la vez solo es dudoso el orden (se hace primero la de desbaste).
  const dudaOrden = conF && conH;
  if (dudaOrden) detallesDuda.set('D-018', `${codigo}: con F y H se hace primero la pasada final de desbaste y después la de acabado; el manual no dice el orden (pág. ${pag.parametros2})`);
  tr.conDudas([dudaOrden && 'D-018'], () => {
    if (conF) tr.conDudas([dudaArco && 'D-016'], () => pasadaFinal(perfilDesplazado));
    if (conH) pasadaFinal(perfilReal);
  });
  // Sin pasadas finales, vuelta al punto de llamada (figura derecha de la pág. 379).
  tr.rapido(aPos(S));

  // Una incidencia por duda aplicada de verdad (alguna marca algún tramo).
  const incidencias = [...detallesDuda].filter(([id]) => tr.dudasUsadas.has(id)).map(([id, texto]) => lecturaPendiente(id, texto));
  // Termina siempre en el punto de llamada (DefCiclo.terminaEn = 'puntoLlamada').
  return { segmentos: tr.segmentos, incidencias, posicionFinal: e.posicion };
}

// ---------------------------------------------------------------- G83

/**
 * G83, taladrado axial (B > 0) o roscado con macho (B = 0), págs. 384-385:
 * - 1: en rápido al punto de aproximación, a la distancia D del punto (X,Z) según Z.
 * - Taladrado: primer paso en G01 hasta D+B desde la aproximación; luego, hasta llegar
 *   a la profundidad I: retroceso en rápido H (o hasta la aproximación si H falta o es 0),
 *   acercamiento en rápido hasta C del paso anterior (C = 1 mm si falta) y nuevo paso de B
 *   en G01. Espera K (sin tramo) y retroceso en rápido a la aproximación.
 * - Roscado: en G01 hasta la profundidad I, inversión del cabezal (espera K, sin tramo) y
 *   retroceso en avance de trabajo a la aproximación (D-017).
 * - I > 0 taladra hacia Z negativo; I < 0, hacia Z positivo. Ningún paso pasa de I (D-017).
 * - Termina en el punto de aproximación (pág. 385).
 */
const expandirG83: ExpansorCiclo = (e, p) => {
  const plano = planoNoSimulado(e, 'G83');
  if (plano) return plano;
  if (p.I === 0) return sinExpandir(e, 'cicloInvalido', 'G83: la profundidad I no puede valer 0; el CNC da error (pág. 384).');

  const x = cotaX(p.X, e);
  const z = aMm(p.Z, e);
  const s = Math.sign(p.I); // +1: taladra hacia Z negativo.
  const d = aMm(p.D ?? 0, e);
  const aproximacion: Posicion = { x, y: e.posicion.y, z: z + s * d };

  // Lo que el manual no define (B, D, H o C negativos) no se dibuja; la posición final sí se conoce.
  const negativos = (['B', 'D', 'H', 'C'] as const).filter((l) => p[l] !== undefined && p[l] < 0);
  if (negativos.length > 0) {
    return noSimuladoPorDuda(e, 'D-017', `G83: ${negativos.join(', ')} con valor negativo; el manual solo define B = 0 (roscado) y B > 0 (taladrado) y no dice cómo trata el CNC los demás negativos (pág. 384). Termina en el punto de aproximación`, aproximacion);
  }

  const fondo = z - s * aMm(Math.abs(p.I), e);
  /** Cota que no pasa del fondo. */
  const limitada = (v: number): number => ((v - fondo) * s < 0 ? fondo : v);
  const tr = new Trazado(e, 'G83');
  tr.rapido(aproximacion);
  const en = (cota: number): Posicion => ({ x, y: e.posicion.y, z: cota });

  // «Unicamente se anulará la compensación de radio de herramienta si se encontraba activa,
  // continuando la ejecución del programa con la función G40» (pág. 385; también pág. 338).
  const codigosFinales = ['G40'];

  if (p.B === 0) {
    // Roscado con macho: el texto dice «hasta la profundidad incremental programada en D+B»
    // (pág. 385), que con B = 0 no entraría; la figura B=0 de la pág. 384 acota la entrada
    // con I, así que se entra hasta la profundidad I. El retroceso es «en avance de trabajo»
    // según el texto (pág. 385), aunque la figura lo dibuje discontinuo.
    tr.lineal(en(fondo));
    tr.lineal(en(aproximacion.z));
    return { segmentos: tr.segmentos, incidencias: [], posicionFinal: aproximacion, codigosFinales };
  }

  const b = aMm(p.B, e);
  const h = p.H === undefined || p.H === 0 ? undefined : aMm(p.H, e);
  // C: «Si no se programa, se tomará el valor 1 milímetro» (pág. 385): 1 mm también con G70.
  const c = p.C === undefined ? 1 : aMm(p.C, e);
  // Lecturas de D-017 que se aplican (una sola incidencia, con todos los motivos).
  const motivos = new Set<string>();
  /** Paso de taladrado en G01; si el paso de B pasa del fondo, se acorta (D-017). */
  const paso = (deseado: number): number => {
    const cota = limitada(deseado);
    const acortado = Math.abs(cota - deseado) > EPS;
    if (acortado) motivos.add(Math.abs(actual - z) < EPS ? 'B es mayor que la profundidad I: el primer paso se acorta' : 'B no divide a la profundidad I: el último paso se acorta');
    tr.conDudas([acortado && 'D-017'], () => tr.lineal(en(cota)));
    return cota;
  };
  let actual = z;
  actual = paso(z - s * b); // D+B desde la aproximación.
  while (Math.abs(actual - fondo) > EPS) {
    // 3.1: retroceso H; el manual no lo limita en el punto de aproximación (D-017).
    const retroceso = h === undefined ? aproximacion.z : actual + s * h;
    const pasaAproximacion = (retroceso - aproximacion.z) * s > EPS;
    if (pasaAproximacion) motivos.add('el retroceso H pasa del punto de aproximación');
    tr.conDudas([pasaAproximacion && 'D-017'], () => tr.rapido(en(retroceso)));
    // 3.2: con C ≥ H el «acercamiento» hasta C del paso anterior aleja la herramienta (D-017).
    const acercamiento = actual + s * c;
    const seAleja = (acercamiento - retroceso) * s > EPS;
    if (seAleja) motivos.add('con C ≥ H el acercamiento en rápido aleja la herramienta de la pieza');
    tr.conDudas([seAleja && 'D-017'], () => tr.rapido(en(acercamiento)));
    actual = paso(actual - s * b); // 3.3
  }
  tr.rapido(aproximacion); // 5
  const incidencias = motivos.size > 0 ? [lecturaPendiente('D-017', `G83: ${[...motivos].join('; ')} (pág. 385)`)] : [];
  return { segmentos: tr.segmentos, incidencias, posicionFinal: aproximacion, codigosFinales };
};

// ---------------------------------------------------------------- G86, G87

/** Datos de cada ciclo de roscado: eje de la rosca y páginas del manual. */
interface DefRoscado {
  codigo: string;
  /** Eje según el que avanza la rosca: Z en G86 (longitudinal), X en G87 (frontal). */
  ejeRosca: Eje;
  pag: { I: number; B: number; C: number; A: number; funcionamiento: number };
}

const ROSCADOS: Record<'G86' | 'G87', DefRoscado> = {
  G86: { codigo: 'G86', ejeRosca: 'z', pag: { I: 394, B: 395, C: 396, A: 396, funcionamiento: 397 } },
  G87: { codigo: 'G87', ejeRosca: 'x', pag: { I: 398, B: 399, C: 400, A: 400, funcionamiento: 402 } },
};

/**
 * Roscado longitudinal (G86, págs. 394-397) y frontal (G87, págs. 398-402).
 * - Rosca: recta del punto inicial (X,Z) al final (R,Q) (cilíndrica o cónica). La
 *   profundidad se mide según X en G86 y según Z en G87, hacia la pieza: el signo de I
 *   dice el lado (G86: positiva exterior, negativa interior; G87: positiva hacia Z−).
 * - Unidades: X y Q según `cotaX`; I, B, E, D y L de G86 «en radios» (págs. 394-395); en
 *   G87 van según Z; J de G87 «en radios» (pág. 400). Ninguna se divide entre dos.
 * - Punto de aproximación: a la distancia |D| del punto inicial según el eje de
 *   profundidad, fuera de la pieza (pág. 395 y 399). El signo de D solo elige arista
 *   matada (G05) o viva (G07) en el retroceso; la esquina se dibuja viva.
 * - Profundidades (págs. 395 y 398-399): B > 0, B·√n, con un incremento no menor que E;
 *   B < 0, n·|B|. Cuando la pasada pasaría de la cota de acabado I − L, se hace una
 *   pasada igual al material sobrante.
 * - Cada pasada (pág. 397 y 402): 2.1 en rápido desde la aproximación a la profundidad,
 *   «según el ángulo de penetración de herramienta (A)». En las figuras de las págs. 394 y
 *   398 la pasada más honda va del punto inicial al final y las menos hondas van
 *   trasladadas enteras (entrada, final y salida J) hacia fuera de (R,Q), en una recta
 *   paralela a la de trazos del ángulo A: al profundizar se acercan a (R,Q). Se toma una
 *   traslación (I − h)·tan|A| según el eje de la rosca, anclada en la profundidad I (D-019),
 *   así que ninguna pasada pasa de (R,Q) salvo las del flanco de (R,Q) en zig-zag. La
 *   entrada son las líneas de trazos de la figura: por la paralela a distancia D hasta encima
 *   de la entrada y caída radial (según X en G86, según Z en G87). 2.2 roscado en avance con
 *   la salida J (D-020); 2.3
 *   retroceso en rápido hasta la recta paralela a la rosca a la distancia D («La vuelta
 *   al punto inicial tras cada pasada de roscado se realiza manteniendo esta misma
 *   distancia (D) del tramo programado», pág. 395) y por ella al punto de aproximación.
 * - Acabado (pasos 3-5): a la profundidad I; L > 0 con el ángulo A, L < 0 radial, L = 0
 *   repite la pasada anterior.
 * - El paso C solo cambia la sincronización con el cabezal: no cambia la trayectoria
 *   (incluido el signo de C en roscas cónicas, pág. 519). K y W (repaso) tampoco.
 * - Termina en el punto de aproximación y anula la compensación de radio (G40, págs. 397 y 402).
 */
function expandirRoscado(t: DefRoscado, e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const { codigo, pag } = t;
  const plano = planoNoSimulado(e, codigo);
  if (plano) return plano;
  // Errores del CNC: I, B o C iguales a 0.
  if (p.I === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: la profundidad I no puede valer 0; el CNC da error (pág. ${pag.I}).`);
  if (p.B === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: B no puede valer 0; el CNC da error (pág. ${pag.B}).`);
  if (p.C === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: el paso de rosca C no puede valer 0; el CNC da error (pág. ${pag.C}).`);

  const ea: Eje = t.ejeRosca;
  const eb: Eje = ea === 'z' ? 'x' : 'z';
  const aAB = (q: { x: number; z: number }): PuntoAB => ({ a: q[ea], b: q[eb] });
  const aPos = (q: PuntoAB): Posicion => (ea === 'z' ? { x: q.b, y: e.posicion.y, z: q.a } : { x: q.a, y: e.posicion.y, z: q.b });
  const P0 = aAB({ z: aMm(p.Z, e), x: cotaX(p.X, e) });
  const P1 = aAB({ z: aMm(p.R, e), x: cotaX(p.Q, e) });
  const lado = Math.sign(p.I); // +1: la profundidad va hacia b negativo y la aproximación hacia b positivo.
  const d = Math.abs(aMm(p.D ?? 0, e));
  const aproximacion = aPos({ a: P0.a, b: P0.b + lado * d });

  const negativos = (['E', 'J'] as const).filter((l) => p[l] !== undefined && p[l] < 0);
  if (negativos.length > 0) {
    return noSimuladoPorDuda(e, 'D-015', `${codigo}: ${negativos.join(', ')} con valor negativo; el manual no dice cómo lo trata el CNC. Termina en el punto de aproximación`, aproximacion);
  }
  if (Math.abs(P1.a - P0.a) < EPS) {
    return sinExpandir(e, 'noSimulado', `${codigo}: el punto inicial y el final de la rosca están a la misma cota ${ea.toUpperCase()}; la rosca no tiene longitud y no se dibuja.`, aproximacion);
  }
  const anguloA = p.A ?? 30; // «si no se programa, se tomará el valor 30°» (pág. 396)
  if (Math.abs(anguloA) >= 90) {
    return noSimuladoPorDuda(e, 'D-019', `${codigo}: el ángulo de penetración A = ${numeroEs(anguloA)}° no permite penetrar en la pieza`, aproximacion);
  }
  const sa = Math.sign(P1.a - P0.a); // sentido de avance de la rosca
  const salida = aMm(p.J ?? 0, e);
  if (salida > Math.abs(P1.a - P0.a) + EPS) {
    return noSimuladoPorDuda(e, 'D-020', `${codigo}: la salida J es más larga que la rosca`, aproximacion);
  }

  /** Cota b de la recta de la rosca (prolongada) en la cota a. */
  const rosca = (a: number): number => P0.b + ((P1.b - P0.b) * (a - P0.a)) / (P1.a - P0.a);
  const profundidad = aMm(Math.abs(p.I), e);
  /** Paso de la rosca (C, mm): lo lleva cada pasada de roscado. */
  const pasoRosca = aMm(Math.abs(p.C), e);
  const demasia = aMm(p.L, e);
  const acabadoDesbaste = profundidad - Math.abs(demasia);

  // Profundidades de desbaste (pág. 395): B√n con incremento mínimo E, o n·|B|.
  const b = aMm(Math.abs(p.B), e);
  const minimo = aMm(p.E ?? 0, e);
  const profundidades: number[] = [];
  for (let n = 1, anterior = 0; anterior < acabadoDesbaste - EPS; n++) {
    let siguiente = p.B > 0 ? Math.max(b * Math.sqrt(n), anterior + minimo) : n * b;
    if (siguiente > acabadoDesbaste - EPS) siguiente = acabadoDesbaste; // pasada igual al material sobrante
    profundidades.push(siguiente);
    anterior = siguiente;
  }

  const tr = new Trazado(e, codigo);
  const detallesDuda = new Map<string, string>();
  const tanA = Math.tan((Math.abs(anguloA) * Math.PI) / 180);
  /**
   * Traslación de la pasada n (1, 2…) a la profundidad h según el eje de la rosca: la
   * pasada a I no se traslada y las menos hondas van (I − h)·tan|A| hacia fuera de (R,Q)
   * (figuras de las págs. 394 y 398; fórmula y anclaje, D-019). A < 0: zig-zag, alternando
   * el flanco (pág. 396); la primera pasada va como con A > 0 (D-019).
   */
  const desplazamiento = (n: number, h: number): number => {
    if (anguloA === 0) return 0;
    const flanco = anguloA > 0 || n % 2 === 1 ? 1 : -1;
    return -sa * flanco * (profundidad - h) * tanA;
  };
  if (anguloA !== 0) {
    detallesDuda.set('D-019', `${codigo}: cada pasada se traslada (I − h)·tan A según el eje de la rosca, hacia fuera de (R,Q), anclada en la pasada a la profundidad I (figuras de las págs. ${pag.I} y ${pag.A})`);
    if (codigo === 'G87') detallesDuda.set('D-010', 'G87: el texto refiere el ángulo A al eje X y la figura a la línea de penetración (pág. 400); se mide desde el eje de penetración Z, como en la figura');
  }
  if (salida > 0) detallesDuda.set('D-020', `${codigo}: la salida de rosca J se dibuja como una recta desde la pasada, a J del punto final, hasta la superficie de la rosca en el punto final (pág. ${pag.C})`);

  /** Una pasada completa a la profundidad h, trasladada δ: entrada, 2.1, 2.2, salida y 2.3. */
  const pasada = (h: number, delta: number): void => {
    const marcas = [delta !== 0 && 'D-019', delta !== 0 && codigo === 'G87' && 'D-010'];
    tr.conDudas(marcas, () => {
      const a0 = P0.a + delta;
      const a1 = P1.a + delta;
      tr.rapido(aPos({ a: a0, b: rosca(a0) + lado * d }));                       // por la paralela a D
      tr.rapido(aPos({ a: a0, b: rosca(a0) - lado * h }));                       // 2.1 caída radial
      let fin: PuntoAB;
      if (salida > 0) {
        const aj = P1.a - sa * salida + delta;
        tr.lineal(aPos({ a: aj, b: rosca(aj) - lado * h }), pasoRosca);          // 2.2 hasta la salida
        fin = { a: a1, b: rosca(a1) };
        tr.conDudas(['D-020'], () => tr.lineal(aPos(fin), pasoRosca));            // salida de rosca
      } else {
        fin = { a: a1, b: rosca(a1) - lado * h };
        tr.lineal(aPos(fin), pasoRosca);                                          // 2.2
      }
      tr.rapido(aPos({ a: fin.a, b: rosca(fin.a) + lado * d }));                  // 2.3 a la distancia D
      tr.rapido(aproximacion);                                                     // por la paralela a la rosca
    });
  };

  tr.rapido(aproximacion); // 1
  let ultimo = { h: 0, delta: 0 };
  profundidades.forEach((h, i) => {
    ultimo = { h, delta: desplazamiento(i + 1, h) };
    pasada(ultimo.h, ultimo.delta);
  });
  // Acabado (pasos 3-5): L = 0 repite la pasada anterior; L > 0 con el ángulo A; L < 0 radial.
  if (demasia === 0 && profundidades.length > 0) pasada(ultimo.h, ultimo.delta);
  else pasada(profundidad, demasia > 0 ? desplazamiento(profundidades.length + 1, profundidad) : 0);

  const incidencias = [...detallesDuda].filter(([id]) => tr.dudasUsadas.has(id)).map(([id, texto]) => lecturaPendiente(id, texto));
  // Termina en el punto de aproximación (DefCiclo.terminaEn = 'aproximacion') y anula la compensación.
  return { segmentos: tr.segmentos, incidencias, posicionFinal: aproximacion, codigosFinales: ['G40'] };
}

// ---------------------------------------------------------------- G88, G89

/** Datos de cada ciclo de ranurado: eje de penetración y páginas del manual. */
interface DefRanurado {
  codigo: string;
  /** Eje según el que se profundiza: X en G88, Z en G89. */
  ejePenetracion: Eje;
  pag: { parametros: number; funcionamiento: number };
}

const RANURADOS: Record<'G88' | 'G89', DefRanurado> = {
  G88: { codigo: 'G88', ejePenetracion: 'x', pag: { parametros: 403, funcionamiento: 404 } },
  G89: { codigo: 'G89', ejePenetracion: 'z', pag: { parametros: 405, funcionamiento: 406 } },
};

/**
 * Ranurado en X (G88, págs. 403-404) y en Z (G89, págs. 405-406).
 * - Ranura de (X,Z) a (R,Q). Se profundiza según el eje del ciclo desde la distancia de
 *   seguridad D (fuera del punto inicial) hasta la cota del punto final, en penetraciones
 *   repartidas con el mismo paso, igual o inferior a C, del punto inicial al final.
 * - Cada paso: profundización en avance (F); espera K (sin tramo); retroceso y paso al
 *   siguiente punto en rápido. Fin en el punto de llamada y G40 (págs. 404 y 406).
 * - Figuras (págs. 403 y 405): entrada en rápido desde el punto de llamada al primer punto
 *   de penetración y salida en rápido desde el último retroceso al punto de llamada.
 * - Unidades: X y Q según `cotaX`; C de G89 y D de G88 «en radios»; C de G88 y D de G89 según Z.
 * - D de G88 es obligatorio (pág. 403, sin valor por omisión; D-009): si falta, el
 *   intérprete da `cicloIncompleto` antes de llamar al expansor. D de G89 vale 0 (pág. 405).
 * - La anchura de la cuchilla (NOSEW) no se simula. En las figuras de las págs. 403 y 405 la
 *   última penetración queda a esa anchura del punto final (R,Q); aquí las penetraciones
 *   llegan hasta (R,Q) y los tramos de la última llevan la marca D-021, con un aviso
 *   `pendienteValidar` por bloque. Sin C el paso es NOSEW: no se dibuja.
 */
function expandirRanurado(t: DefRanurado, e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const { codigo, pag } = t;
  const plano = planoNoSimulado(e, codigo);
  if (plano) return plano;
  if (p.C === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: el paso C no puede valer 0; el CNC da error (pág. ${pag.parametros}).`);
  const negativos = (['C', 'D'] as const).filter((l) => p[l] !== undefined && p[l] < 0);
  if (negativos.length > 0) {
    return noSimuladoPorDuda(e, 'D-015', `${codigo}: ${negativos.join(', ')} con valor negativo; el manual no dice cómo lo trata el CNC`);
  }

  const eb: Eje = t.ejePenetracion;
  const ea: Eje = eb === 'x' ? 'z' : 'x';
  const aAB = (q: { x: number; z: number }): PuntoAB => ({ a: q[ea], b: q[eb] });
  const aPos = (q: PuntoAB): Posicion => (ea === 'z' ? { x: q.b, y: e.posicion.y, z: q.a } : { x: q.a, y: e.posicion.y, z: q.b });
  const P0 = aAB({ z: aMm(p.Z, e), x: cotaX(p.X, e) });
  const P1 = aAB({ z: aMm(p.R, e), x: cotaX(p.Q, e) });
  const S = aAB(e.posicion);
  if (Math.abs(P1.b - P0.b) < EPS) {
    return sinExpandir(e, 'cicloInvalido', `${codigo}: la profundidad de la ranura es nula; el CNC da error (pág. ${pag.funcionamiento}).`);
  }
  const sb = Math.sign(P0.b - P1.b); // hacia fuera de la pieza
  // G88: D obligatorio (D-009), lo comprueba el intérprete. G89: 0 si no se programa (pág. 405).
  const d = aMm(p.D ?? 0, e);
  if ((S.b - P0.b) * sb < d - EPS) {
    return sinExpandir(e, 'cicloInvalido', `${codigo}: la herramienta debe estar a una distancia de la pieza, según ${eb.toUpperCase()}, igual o mayor que la distancia de seguridad D (pág. ${pag.funcionamiento}).`);
  }
  const nosew = `${codigo}: la anchura de la cuchilla (NOSEW) de la tabla de herramientas no se simula`;
  if (p.C === undefined) {
    return sinExpandir(e, 'noSimulado', `${nosew}; sin C el paso es esa anchura (pág. ${pag.parametros}), así que la ranura no se dibuja.`);
  }

  const paso = aMm(p.C, e);
  const ancho = Math.abs(P1.a - P0.a);
  const sa = Math.sign(P1.a - P0.a);
  const n = ancho > EPS ? Math.ceil(ancho / paso - 1e-9) : 0;
  const bSeguridad = P0.b + sb * d;
  const tr = new Trazado(e, codigo);
  const penetracion = (a: number): void => {
    tr.rapido(aPos({ a, b: bSeguridad }));   // al punto de penetración
    tr.lineal(aPos({ a, b: P1.b }));         // profundización en avance (espera K sin tramo)
    tr.rapido(aPos({ a, b: bSeguridad }));   // retroceso
  };
  for (let k = 0; k < n; k++) penetracion(P0.a + (sa * k * ancho) / n);
  tr.conDudas(['D-021'], () => penetracion(P1.a)); // la última, hasta (R,Q): D-021
  tr.rapido(aPos(S));

  const incidencias = [lecturaPendiente('D-021', `${codigo}: en la figura (pág. ${pag.parametros}) la última penetración queda a la anchura de la cuchilla (NOSEW) del punto final; la anchura no se simula y se dibuja hasta (R,Q). Tampoco se comprueba el error «anchura de la ranura menor que NOSEW» (pág. ${pag.funcionamiento})`)];
  return { segmentos: tr.segmentos, incidencias, posicionFinal: e.posicion, codigosFinales: ['G40'] };
}

// ---------------------------------------------------------------- G66, G68, G69 (perfiles)

/*
 * Los ciclos de perfil trabajan en un plano canónico (a, b) del módulo `geometria-perfil`:
 * `a` es el eje según el que se mueven las pasadas y `b` el de la profundización.
 * - G68 (págs. 359-366): a = Z, b = X. Pasadas según Z, penetración en X.
 * - G69 (págs. 367-375): a = X, b = Z. Pasadas según X, penetración en Z.
 * - G66 (págs. 352-358): a = Z, b = X (solo para trazar; las pasadas siguen el perfil).
 * En las figuras el perfil va de P0 (abajo a la derecha: a máxima, b mínima) a Pn (arriba a
 * la izquierda) y el punto de llamada queda arriba a la derecha (+a, +b). Recorrido así, el
 * lado libre de material queda a la derecha del perfil, que es la convención del módulo.
 * Cambiar Z por X invierte el sentido de giro: un arco antihorario en ZX es `ccw` en G68 y
 * `!ccw` en G69.
 */
interface MarcoPerfil { ea: Eje; eb: Eje; ccwAntihorario: boolean }

const MARCO_ZX: MarcoPerfil = { ea: 'z', eb: 'x', ccwAntihorario: true };
const MARCO_XZ: MarcoPerfil = { ea: 'x', eb: 'z', ccwAntihorario: false };

const aAB = (m: MarcoPerfil, q: { x: number; z: number }): PuntoAB => ({ a: q[m.ea], b: q[m.eb] });
const dePuntoAB = (m: MarcoPerfil, e: EstadoModal, q: PuntoAB): Posicion =>
  m.ea === 'z' ? { x: q.b, y: e.posicion.y, z: q.a } : { x: q.a, y: e.posicion.y, z: q.b };

function aTramos(m: MarcoPerfil, ts: readonly TramoPerfil[]): Tramo[] {
  return ts.map((t): Tramo => {
    const p = aAB(m, t.desde);
    const q = aAB(m, t.hasta);
    if (t.tipo === 'recta') return { tipo: 'recta', p, q };
    const c = aAB(m, t.centro);
    return { tipo: 'arco', p, q, c, r: Math.hypot(p.a - c.a, p.b - c.b), ccw: (t.sentido === 'antihorario') === m.ccwAntihorario };
  });
}

/** Traza en avance (G01, G02/G03) unos tramos que empiezan en la posición actual. */
function trazarTramos(tr: Trazado, m: MarcoPerfil, e: EstadoModal, ts: readonly Tramo[]): void {
  for (const t of ts) {
    if (t.tipo === 'recta') tr.lineal(dePuntoAB(m, e, t.q));
    else tr.arco(dePuntoAB(m, e, t.q), dePuntoAB(m, e, t.c), t.ccw === m.ccwAntihorario ? 'antihorario' : 'horario');
  }
}

/** Puntos donde un contorno alcanza sus cotas extremas (extremos de los tramos y cuadrantes de los arcos). */
function puntosExtremos(ts: readonly Tramo[]): PuntoAB[] {
  const r: PuntoAB[] = [];
  for (const t of ts) {
    r.push(t.p, t.q);
    if (t.tipo !== 'arco') continue;
    const a0 = Math.atan2(t.p.b - t.c.b, t.p.a - t.c.a);
    const g = barrido(t);
    for (let k = 0; k < 4; k++) {
      const f = (k * Math.PI) / 2;
      const d = t.ccw ? modulo2Pi(f - a0) : modulo2Pi(a0 - f);
      if (d <= g) r.push({ a: t.c.a + t.r * Math.cos(f), b: t.c.b + t.r * Math.sin(f) });
    }
  }
  return r;
}

const recta = (p: PuntoAB, q: PuntoAB): Tramo => ({ tipo: 'recta', p, q });

/** Pieza: el perfil cerrado por debajo (b menor) hasta la cota `bBase`. */
function piezaDe(ts: readonly Tramo[], bBase: number): Tramo[] {
  const P0 = ts[0].p;
  const Pn = ts[ts.length - 1].q;
  const r = [...ts];
  const cierre = [Pn, { a: Pn.a, b: bBase }, { a: P0.a, b: bBase }, P0];
  for (let i = 0; i + 1 < cierre.length; i++) {
    if (Math.hypot(cierre[i + 1].a - cierre[i].a, cierre[i + 1].b - cierre[i].b) > 1e-9) r.push(recta(cierre[i], cierre[i + 1]));
  }
  return r;
}

/** ¿Algún rápido del trazado atraviesa la pieza? */
const rapidoPorLaPieza = (m: MarcoPerfil, segs: readonly Segmento[], pieza: readonly Tramo[]): boolean =>
  segs.some((s) => s.tipo === 'rapido' && segmentoDentro(pieza, aAB(m, s.desde), aAB(m, s.hasta)));

/** Lee el perfil y lo pasa al plano canónico; o la incidencia que impide dibujar el ciclo. */
function perfilDelCiclo(
  codigo: string, m: MarcoPerfil, e: EstadoModal, p: Record<string, number>, programa: Programa, pagPerfil: number, o?: OpcionesExpansor,
): { tramos: Tramo[]; completar: (x: ExpansionCiclo) => ExpansionCiclo } | { error: ExpansionCiclo } {
  if (p.Q !== undefined) {
    return { error: sinExpandir(e, 'noSimulado', `${codigo}: el perfil está en otro programa (Q${p.Q}); la herramienta solo lee perfiles del mismo programa, así que no se dibuja el ciclo (pág. ${pagPerfil}).`) };
  }
  const inicio = { z: aMm(p.Z, e), x: cotaX(p.X, e) };
  const l = leerPerfil(programa, e, p.S, p.E, inicio, codigo, pagPerfil, o?.toleranciaArco ?? TOLERANCIA_ARCO);
  if (!l.ok) {
      const x = sinExpandir(e, l.tipo, l.detalle);
      return { error: l.arco ? { ...x, incidencias: [{ ...x.incidencias[0], arco: l.arco }] } : x };
    }
  const extra: Incidencia[] = l.ignoradas.length === 0 ? [] : [lecturaPendiente('D-025',
    `${codigo}: ${l.ignoradas.join(', ')} no ${l.ignoradas.length === 1 ? 'está' : 'están'} entre las funciones que admite la definición del perfil (pág. ${pagPerfil}); el manual no dice que el CNC dé error y se ${l.ignoradas.length === 1 ? 'ignora' : 'ignoran'}`)];
  const bloquesLeidos = [{
    ...l.bloques, idDuda: 'D-022',
    detalle: `Este bloque es parte del perfil de un ${codigo} (pág. ${pagPerfil}). El manual no dice si el CNC salta los bloques del perfil cuando el programa llega a ellos; se ejecutan como movimientos normales. Lo habitual es poner el perfil tras M30 o saltarlo con GOTO (D-022). ${PENDIENTE}`,
  }];
  const completar = (x: ExpansionCiclo): ExpansionCiclo => ({ ...x, incidencias: [...x.incidencias, ...extra], bloquesLeidos });
  return { tramos: aTramos(m, l.tramos), completar };
}

/** Datos de G68 y G69: marco y páginas del manual. */
interface DefDesbaste {
  codigo: 'G68' | 'G69';
  marco: MarcoPerfil;
  pag: { parametros: number; canales: string; perfil: number; llamada: number };
}

const DESBASTES: Record<'G68' | 'G69', DefDesbaste> = {
  G68: { codigo: 'G68', marco: MARCO_ZX, pag: { parametros: 359, canales: '362-364', perfil: 365, llamada: 366 } },
  G69: { codigo: 'G69', marco: MARCO_XZ, pag: { parametros: 367, canales: '370-372', perfil: 374, llamada: 375 } },
};

/** Zona que se vacía con pasadas a niveles sucesivos: la principal (desde el punto de llamada) o un canal. */
interface Zona {
  pasadas: { k: number; iv: TramoLibre }[];
  hijas: Zona[];
  /** Tramo libre que queda inmediatamente a su derecha en el nivel en que aparece (canales). */
  vecino: TramoLibre | null;
}

/**
 * Desbastado en el eje X (G68, págs. 359-366) y en el eje Z (G69, págs. 367-375).
 *
 * Modelo (plano canónico; ver `MarcoPerfil`):
 * - El contorno que limita las pasadas es el perfil prolongado (por debajo de P0 hacia el
 *   punto de llamada y por encima de Pn) desplazado por las demasías: una caja ±M según Z y
 *   ±L según X, como en la figura de la pág. 360, o, sin M, la demasía L constante en todo el
 *   perfil (pág. 359).
 * - Pasadas (pág. 359): «todas las pasadas con este paso, excepto la última», a b = S − k·C y
 *   la última a la demasía sobre P0. Cada pasada va en G00 a su nivel por la vertical del
 *   punto de llamada y en G01 hasta el contorno. Retirada (pág. 359): con D ≠ 0 a 45° la
 *   distancia D y en rápido hacia atrás; con D0 por el mismo camino; sin D, siguiendo el
 *   contorno hasta la pasada anterior.
 * - Canales (págs. 362-364 y 370-372): el desbaste principal no entra en ellos; acabado, se
 *   vacían uno tras otro: G00 al punto 1 en que se dejó el perfil, G01 por el contorno hasta
 *   la primera pasada (2) y pasadas 2-3 en G01, 3-4 a 45° (o como diga D) y 4-5 en G00 por
 *   encima de 2. Cómo se llega a 1 y cómo se sale es lectura de la figura (D-023).
 * - Después, la pasada final de desbaste (F ≠ 0) por el contorno desplazado, vuelta al punto
 *   de llamada, el acabado (H ≠ 0) por el perfil y vuelta al punto de llamada (pág. 364).
 * - Asume G00, G40 y G90 (págs. 366 y 375). El avance activo tras el ciclo no se modela.
 */
function expandirDesbaste(t: DefDesbaste, e: EstadoModal, p: Record<string, number>, programa: Programa, o?: OpcionesExpansor): ExpansionCiclo {
  const { codigo, marco: m, pag } = t;
  const plano = planoNoSimulado(e, codigo);
  if (plano) return plano;
  if (p.C === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: el paso C no puede valer 0; el CNC da error (pág. ${pag.parametros}).`);
  const negativos = (['C', 'D'] as const).filter((l) => p[l] !== undefined && p[l] < 0);
  if (negativos.length > 0) {
    return noSimuladoPorDuda(e, 'D-015', `${codigo}: ${negativos.join(', ')} con valor negativo; el manual no dice cómo lo trata el CNC`);
  }
  const leido = perfilDelCiclo(codigo, m, e, p, programa, pag.perfil, o);
  if ('error' in leido) return leido.error;
  const perfil = leido.tramos;
  const S = aAB(m, e.posicion);
  const P0 = perfil[0].p;
  const Pn = perfil[perfil.length - 1].q;
  const extremos = puntosExtremos(perfil);
  const maxA = Math.max(...extremos.map((q) => q.a));
  const maxB = Math.max(...extremos.map((q) => q.b));
  const minA = Math.min(...extremos.map((q) => q.a));

  // Demasías (L en X, M en Z). Negativas: acabado en arista matada (G05); se toma su valor absoluto (D-022).
  const dudas = new Set<string>();
  if ((p.L ?? 0) < 0 || (p.M ?? 0) < 0) dudas.add('D-022');
  const L = aMm(Math.abs(p.L ?? 0), e);
  const M = p.M === undefined ? undefined : aMm(Math.abs(p.M), e);
  const demasia: Demasia = M === undefined ? { tipo: 'circulo', r: L } : m.ea === 'z' ? { tipo: 'caja', da: M, db: L } : { tipo: 'caja', da: L, db: M };
  const demA = demasia.tipo === 'caja' ? demasia.da : demasia.r;
  const demB = demasia.tipo === 'caja' ? demasia.db : demasia.r;

  // Disposición de las figuras: punto de llamada a +a, +b del perfil (otras, D-013).
  if (S.a <= minA || S.b <= P0.b) {
    return leido.completar(noSimuladoPorDuda(e, 'D-013', `${codigo}: el punto de llamada no queda por encima y a la derecha del perfil, como en las figuras (pág. ${pag.parametros}); otras disposiciones no se simulan`));
  }
  if (S.a - maxA <= demA + EPS || S.b - maxB <= demB + EPS) {
    return leido.completar(sinExpandir(e, 'cicloInvalido', `${codigo}: el punto de llamada debe estar fuera de la pieza, a una distancia del perfil mayor que la demasía según X y según Z; el CNC da error (pág. ${pag.llamada}).`));
  }
  if (extremos.some((q) => q.b < P0.b - 1e-7 || q.a < Pn.a - 1e-7)) {
    return leido.completar(noSimuladoPorDuda(e, 'D-022', `${codigo}: el perfil baja de su punto inicial o pasa a la izquierda de su punto final; el manual no dice cómo se desbasta ese material`));
  }

  // Contorno que limita las pasadas: perfil prolongado y desplazado por las demasías.
  const lejos = (S.a - minA) + (S.b - P0.b) + 10;
  const prolongado: Tramo[] = [recta({ a: S.a + lejos, b: P0.b }, P0), ...perfil, recta(Pn, { a: Pn.a, b: S.b + lejos })];
  let limite: Tramo[];
  if (demA === 0 && demB === 0) limite = prolongado;
  else {
    const d = desplazar(prolongado, demasia);
    if (!d.ok) return leido.completar(noSimuladoPorDuda(e, 'D-022', `${codigo}: no se puede calcular el contorno con las demasías: ${d.motivo}`));
    limite = d.tramos;
  }
  const cont = partirMonotono(limite);

  // Niveles de las pasadas (pág. 359).
  const paso = aMm(p.C, e);
  const bMin = P0.b + demB;
  const niveles: number[] = [];
  for (let k = 1; S.b - k * paso > bMin + 1e-7; k++) {
    niveles.push(S.b - k * paso);
    if (niveles.length > 10000) return leido.completar(sinExpandir(e, 'noSimulado', `${codigo}: el paso C es tan pequeño frente a la profundidad que el ciclo tendría más de 10000 pasadas; no se dibuja.`));
  }
  niveles.push(bMin);

  // Zonas: la principal y los canales que aparecen a cada nivel (D-023 para los canales).
  const principal: Zona = { pasadas: [], hijas: [], vecino: null };
  const virtual: TramoLibre = { b: S.b, l: { a: -Infinity, sube: true, pos: { i: 0, t: 0 } }, r: null };
  let activas: { zona: Zona; ultimo: TramoLibre }[] = [{ zona: principal, ultimo: virtual }];
  const derechaDe = (iv: TramoLibre): number => (iv.r ? iv.r.a : S.a);
  const solapan = (x: TramoLibre, y: TramoLibre): boolean => x.l.a < derechaDe(y) - 1e-9 && y.l.a < derechaDe(x) - 1e-9;
  for (let k = 0; k < niveles.length; k++) {
    const ivs = intervalosLibres(cont, niveles[k], S.a);
    if (!ivs) return leido.completar(noSimuladoPorDuda(e, 'D-022', `${codigo}: el contorno con las demasías se corta de forma ambigua a la altura de una pasada`));
    const siguientes: typeof activas = [];
    const usados = new Set<number>();
    for (const act of activas) {
      const mios = ivs.map((iv, j) => ({ iv, j })).filter(({ iv }) => solapan(iv, act.ultimo));
      for (const { j } of mios) {
        if (usados.has(j)) return leido.completar(noSimuladoPorDuda(e, 'D-023', `${codigo}: dos zonas de desbaste se unen por debajo; el manual no dice en qué orden se mecanizan`));
        usados.add(j);
      }
      mios.forEach(({ iv, j }, n) => {
        if (n === 0) {
          act.zona.pasadas.push({ k, iv });
          siguientes.push({ zona: act.zona, ultimo: iv });
        } else {
          const hija: Zona = { pasadas: [{ k, iv }], hijas: [], vecino: ivs[j - 1] };
          act.zona.hijas.push(hija);
          siguientes.push({ zona: hija, ultimo: iv });
        }
      });
    }
    if (usados.size !== ivs.length) {
      return leido.completar(noSimuladoPorDuda(e, 'D-023', `${codigo}: hay una zona por debajo del perfil a la que las pasadas no llegan desde arriba; el manual no dice cómo se mecaniza`));
    }
    activas = siguientes;
  }

  // Avance activo al acabar: «el último avance programado, el correspondiente a la operación
  // de desbaste (F) o acabado (H)» (págs. 366 y 375). Sin F ni H no cambia.
  const avanceFinal = (p.H ?? 0) !== 0 ? [{ letra: 'F', valor: p.H }] : (p.F ?? 0) !== 0 ? [{ letra: 'F', valor: p.F }] : [];
  const tr = new Trazado(e, codigo);
  for (const id of dudas) tr.dudasGenerales.add(id);
  const P = (q: PuntoAB): Posicion => dePuntoAB(m, e, q);
  const diametros = e.cotaX === 'diametro' && p.D !== undefined && p.D !== 0;
  const D = p.D === undefined ? undefined : aMm(p.D, e);

  /** Retirada tras una pasada que acaba en `iv.l`; `aVuelta` es la cota a en que empieza la pasada. */
  const retirada = (iv: TramoLibre, bAnterior: number, aVuelta: number): void => {
    const b = iv.b;
    if (D === undefined) {
      const s = subirHasta(cont, iv.l.pos, bAnterior);
      trazarTramos(tr, m, e, seguir(cont, iv.l.pos, s.pos));
      tr.rapido(P({ a: aVuelta, b: s.punto.b }));
    } else if (D === 0) {
      tr.rapido(P({ a: aVuelta, b }));
    } else {
      tr.conDudas([diametros && 'D-014'], () => tr.rapido(P({ a: iv.l.a + D, b: b + D })));
      tr.rapido(P({ a: aVuelta, b: b + D }));
    }
  };
  const nivelAnterior = (k: number): number => (k === 0 ? S.b : niveles[k - 1]);

  // Desbaste principal.
  for (const { k, iv } of principal.pasadas) {
    tr.rapido(P({ a: S.a, b: iv.b }));
    tr.lineal(P({ a: iv.l.a, b: iv.b }));
    retirada(iv, nivelAnterior(k), S.a);
  }

  // Canales, de derecha a izquierda. Punto 1: «el punto en que se interrumpió el mecanizado
  // del perfil» (pág. 363), es decir, el final de la pasada principal que el canal dejó
  // cortada (figuras de las págs. 362-363). Se llega a él por esa pasada, que ya está
  // mecanizada. Un canal junto a otro o dentro de otro no tiene pasada principal
  // interrumpida a su derecha: no se dibuja (D-023).
  const canal = (z: Zona): string | null => {
    const primero = z.pasadas[0].iv;
    if (!z.vecino || !primero.r) return 'un canal sin borde derecho';
    if (z.vecino.r !== null) return 'un canal junto a otro canal o dentro de él, sin una pasada del desbaste principal interrumpida a su derecha';
    const desde = z.vecino.l.pos;
    const hasta = primero.r.pos;
    if (desde.i > hasta.i || (desde.i === hasta.i && desde.t > hasta.t)) return 'un canal cuyo borde no sigue el orden del perfil';
    const p1 = { a: z.vecino.l.a, b: z.vecino.b };
    // Entrada (D-023): por la vertical del punto de llamada hasta el nivel de la pasada
    // interrumpida y por ella hasta 1; después, en avance por el contorno hasta 2 (1-2).
    tr.rapido(P({ a: S.a, b: p1.b }));
    tr.rapido(P(p1));
    trazarTramos(tr, m, e, seguir(cont, desde, hasta));
    let anterior: TramoLibre | null = null;
    for (const { k, iv } of z.pasadas) {
      if (anterior) {
        tr.rapido(P(puntoDe(cont, anterior.r!.pos)));
        trazarTramos(tr, m, e, seguir(cont, anterior.r!.pos, iv.r!.pos));
      }
      tr.lineal(P({ a: iv.l.a, b: iv.b }));
      retirada(iv, nivelAnterior(k), iv.r!.a);
      anterior = iv;
    }
    // Salida (D-023): al último 2, en avance por el contorno hasta 1 y en rápido por la
    // pasada interrumpida hasta la vertical del punto de llamada.
    tr.rapido(P(puntoDe(cont, anterior!.r!.pos)));
    trazarTramos(tr, m, e, seguir(cont, anterior!.r!.pos, desde));
    tr.rapido(P({ a: S.a, b: p1.b }));
    for (const h of z.hijas) {
      const fallo = canal(h);
      if (fallo) return fallo;
    }
    return null;
  };
  let falloCanal: string | null = null;
  tr.conDudas(['D-023'], () => {
    for (const z of principal.hijas) {
      falloCanal = canal(z);
      if (falloCanal) return;
    }
  });
  if (falloCanal) return leido.completar(noSimuladoPorDuda(e, 'D-023', `${codigo}: ${falloCanal}; el manual no dice cómo se mecaniza`));

  // Pasada final de desbaste (F), paralela al perfil con las demasías (pág. 360).
  if ((p.F ?? 0) !== 0) {
    const ini = cont[0];
    const fin = cont[cont.length - 1];
    const posIni = { i: 0, t: (ini.p.a - S.a) / (ini.p.a - ini.q.a) };
    const posFin = { i: cont.length - 1, t: (S.b - fin.p.b) / (fin.q.b - fin.p.b) };
    tr.rapido(P({ a: S.a, b: bMin }));
    trazarTramos(tr, m, e, seguir(cont, posIni, posFin));
  }
  tr.rapido(P(S));

  // Acabado (H) por el perfil (pág. 364): en rápido al punto inicial y del final al punto de llamada.
  const pieza = piezaDe(perfil, P0.b);
  if ((p.H ?? 0) !== 0) {
    const directo = (a: PuntoAB, b: PuntoAB): boolean => !segmentoDentro(pieza, a, b);
    if (directo(S, P0)) tr.rapido(P(P0));
    else tr.conDudas(['D-022'], () => { tr.rapido(P({ a: S.a, b: P0.b })); tr.rapido(P(P0)); });
    trazarTramos(tr, m, e, perfil);
    if (directo(Pn, S)) tr.rapido(P(S));
    else tr.conDudas(['D-022'], () => { tr.rapido(P({ a: Pn.a, b: S.b })); tr.rapido(P(S)); });
  }

  if (rapidoPorLaPieza(m, tr.segmentos, pieza)) {
    return leido.completar(noSimuladoPorDuda(e, 'D-022', `${codigo}: con esta lectura del ciclo algún desplazamiento en rápido atravesaría la pieza; el manual no dice qué camino sigue el CNC`));
  }
  return leido.completar({
    segmentos: tr.segmentos,
    incidencias: [...tr.dudasUsadas].sort().map((id) => lecturaPendiente(id, TEXTO_DUDA_PERFIL[id](codigo, pag.canales))),
    posicionFinal: e.posicion,
    codigosFinales: ['G00', 'G40', 'G90'],
    palabrasFinales: avanceFinal,
  });
}

/** Texto del aviso de cada lectura pendiente de los ciclos de perfil. */
const TEXTO_DUDA_PERFIL: Record<string, (codigo: string, paginas: string) => string> = {
  'D-014': (c) => `${c}: con cotas en diámetros, la distancia de retroceso D se toma en radios`,
  'D-022': (c) => `${c}: lectura del perfil y de las demasías que el manual no detalla (demasía negativa o camino de vuelta del acabado)`,
  'D-023': (c, pags) => `${c}: el camino de entrada y salida de los canales y su orden se toman de las figuras (págs. ${pags})`,
  'D-024': (c) => `${c}: las pasadas equidistantes de seguimiento de perfil y su vuelta al punto de llamada se toman de las figuras (págs. 354-356)`,
};

/**
 * Seguimiento de perfil (G66, págs. 352-358). Solo el caso sin M: «las pasadas son
 * equidistantes» a la distancia C (pág. 353). El sobrante I se reparte en pasadas paralelas
 * al perfil a I − C, I − 2C… y la última a la demasía L. Cada pasada (figura de la pág. 355):
 * 1-2 en G00 desde el punto de llamada, 2-3 por el perfil desplazado y 3-1 en G00; si en
 * 3-1 hubiera choque, 3-4 y 4-1 (4 a la altura del punto de llamada, pág. 356). Después el
 * acabado H por el perfil y el ciclo acaba en el punto de llamada con G00, G40 y G90
 * (pág. 358). Todo es lectura de las figuras: cada tramo lleva la marca D-024.
 */
function expandirG66(e: EstadoModal, p: Record<string, number>, programa: Programa, o?: OpcionesExpansor): ExpansionCiclo {
  const codigo = 'G66';
  const m = MARCO_ZX;
  const plano = planoNoSimulado(e, codigo);
  if (plano) return plano;
  if (p.C === 0) return sinExpandir(e, 'cicloInvalido', `${codigo}: el paso C no puede valer 0; el CNC da error (pág. 352).`);
  const negativos = (['C', 'I'] as const).filter((l) => p[l] < 0);
  if (negativos.length > 0) {
    return noSimuladoPorDuda(e, 'D-015', `${codigo}: ${negativos.join(', ')} con valor negativo; el manual no dice cómo lo trata el CNC`);
  }
  if (p.M !== undefined) {
    return noSimuladoPorDuda(e, 'D-024', `${codigo}: con M las pasadas no son equidistantes y el manual no dice cómo se reparten (pág. 353)`);
  }
  const leido = perfilDelCiclo(codigo, m, e, p, programa, 357, o);
  if ('error' in leido) return leido.error;
  const perfil = leido.tramos;
  const S = aAB(m, e.posicion);
  const P0 = perfil[0].p;
  const Pn = perfil[perfil.length - 1].q;
  const extremos = puntosExtremos(perfil);
  const maxA = Math.max(...extremos.map((q) => q.a));
  const maxB = Math.max(...extremos.map((q) => q.b));
  const minB = Math.min(...extremos.map((q) => q.b));
  if (S.a <= maxA || S.b <= maxB) {
    return leido.completar(noSimuladoPorDuda(e, 'D-013', `${codigo}: el punto de llamada no queda por encima y a la derecha del perfil, como en las figuras (pág. 355); otras disposiciones no se simulan`));
  }
  const I = aMm(p.I, e);
  const fuera = p.A === 1 ? S.a - maxA : S.b - maxB;
  if (p.A !== undefined && fuera <= I + EPS) {
    return leido.completar(sinExpandir(e, 'cicloInvalido', `${codigo}: el punto de llamada debe estar fuera de la pieza, a una distancia mayor que el sobrante I del perfil más exterior; el CNC da error (pág. 358).`));
  }
  const dudas = new Set(['D-024']);
  if ((p.L ?? 0) < 0) dudas.add('D-022');
  const L = aMm(Math.abs(p.L ?? 0), e);
  const paso = aMm(p.C, e);
  const distancias: number[] = [];
  if (I > L + EPS) {
    for (let k = 1; I - k * paso > L + 1e-7; k++) {
      distancias.push(I - k * paso);
      if (distancias.length > 10000) return leido.completar(sinExpandir(e, 'noSimulado', `${codigo}: el paso C es tan pequeño frente al sobrante que el ciclo tendría más de 10000 pasadas; no se dibuja.`));
    }
    distancias.push(L);
  }
  if ((p.H ?? 0) !== 0) distancias.push(0);

  // Avance activo al acabar: el último programado (pág. 358); G66 solo tiene el de acabado H.
  const avanceFinal = (p.H ?? 0) !== 0 ? [{ letra: 'F', valor: p.H }] : [];
  const tr = new Trazado(e, codigo);
  for (const id of dudas) tr.dudasGenerales.add(id);
  const P = (q: PuntoAB): Posicion => dePuntoAB(m, e, q);
  const pieza = piezaDe(perfil, minB - 1);
  for (const d of distancias) {
    let pasada = perfil;
    if (d > 0) {
      const r = desplazar(perfil, { tipo: 'circulo', r: d });
      if (!r.ok) return leido.completar(noSimuladoPorDuda(e, 'D-024', `${codigo}: no se puede calcular la pasada paralela al perfil a ${numeroEs(d)} mm: ${r.motivo}`));
      pasada = r.tramos;
    }
    tr.rapido(P(pasada[0].p));
    trazarTramos(tr, m, e, pasada);
    // Choque en la vuelta 3-1: el rápido pasaría por la pieza o por el material que aún queda (a menos de d del perfil).
    const fin = pasada[pasada.length - 1].q;
    let choca = false;
    for (let k = 1; k < 64 && !choca; k++) {
      const q = { a: fin.a + ((S.a - fin.a) * k) / 64, b: fin.b + ((S.b - fin.b) * k) / 64 };
      choca = dentroDeRegion(pieza, q) || perfil.some((t) => distancia(t, q) < d - 1e-6);
    }
    if (choca) tr.rapido(P({ a: fin.a, b: S.b }));
    tr.rapido(P(S));
  }
  if (rapidoPorLaPieza(m, tr.segmentos, pieza)) {
    return leido.completar(noSimuladoPorDuda(e, 'D-024', `${codigo}: con esta lectura del ciclo algún desplazamiento en rápido atravesaría la pieza; el manual no dice qué camino sigue el CNC`));
  }
  const sinA = p.A === undefined
    ? '; sin A el eje principal lo deciden las dimensiones de la herramienta, que no se simulan, y no se comprueba la distancia del punto de llamada (pág. 358)'
    : '';
  const incidencias = [...tr.dudasUsadas].sort().map((id) => lecturaPendiente(id, TEXTO_DUDA_PERFIL[id](codigo, '354-356') + (id === 'D-024' ? sinA : '')));
  return leido.completar({ segmentos: tr.segmentos, incidencias, posicionFinal: e.posicion, codigosFinales: ['G00', 'G40', 'G90'], palabrasFinales: avanceFinal });
}

// ---------------------------------------------------------------- tabla

/** Expansores de los ciclos fijos del 8055T. */
export const expansores: Record<string, ExpansorCiclo> = {
  G66: (e, p, prog, _def, o) => expandirG66(e, p, prog, o),
  G68: (e, p, prog, _def, o) => expandirDesbaste(DESBASTES.G68, e, p, prog, o),
  G69: (e, p, prog, _def, o) => expandirDesbaste(DESBASTES.G69, e, p, prog, o),
  G81: (e, p, _prog, _def, o) => expandirTramos(TRAMOS.G81, e, p, o),
  G82: (e, p, _prog, _def, o) => expandirTramos(TRAMOS.G82, e, p, o),
  G83: expandirG83,
  G84: (e, p, _prog, _def, o) => expandirTramos(TRAMOS.G84, e, p, o),
  G85: (e, p, _prog, _def, o) => expandirTramos(TRAMOS.G85, e, p, o),
  G86: (e, p) => expandirRoscado(ROSCADOS.G86, e, p),
  G87: (e, p) => expandirRoscado(ROSCADOS.G87, e, p),
  G88: (e, p) => expandirRanurado(RANURADOS.G88, e, p),
  G89: (e, p) => expandirRanurado(RANURADOS.G89, e, p),
};
