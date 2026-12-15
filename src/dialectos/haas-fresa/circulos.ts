import type { ExpansionCiclo, OpcionesExpansor } from '../../nucleo/ciclos-tipos';
import type { EstadoModal, Posicion } from '../../nucleo/estado-modal';
import type { Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';

/*
 * Fresado de cavidades circulares de la fresa Haas: G12 (horario) y G13 (antihorario), manual HAAS-FRESA págs. 368-370
 * (grupo 00, no modales, plano XY, sin G41 ni G42 programados).
 *
 * Lo que dice el manual: el control sitúa la herramienta en el centro (lo programa el alumno en rápido); Z es la profundidad
 * (o el incremento con G91, que con L repite el ciclo); I es el radio del primer círculo (el de acabado si no hay K), mayor
 * que el radio de la herramienta y menor que K; con K y Q se hacen círculos desde I, aumentando Q, hasta K; Q solo con K;
 * D elige el tamaño de la herramienta con el que se corrige el radio programado (D0, sin corrección; sin D, el último D).
 * Lo que no dice (D-070, D-071): la entrada y la salida del círculo (la figura F7.7 solo dibuja círculos), la vuelta al
 * centro, dónde acaba, K sin Q, L0 y el valor de D (radio o diámetro). Aquí: baja en el centro, va recto al primer círculo
 * por +X, pasa recto de un círculo al siguiente por +X, vuelve recto al centro y acaba allí. El radio de la herramienta es
 * el diámetro de la tabla del alumno entre 2.
 */

const MM_POR_PULGADA = 25.4;
const EPS = 1e-9;
const MAX_CIRCULOS = 10000;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);
const r2 = (v: number): number => Math.round(v * 1e4) / 1e4;

const sinExpandir = (e: EstadoModal, tipo: TipoIncidencia, detalle: string, idDuda?: string): ExpansionCiclo => ({
  segmentos: [], incidencias: [{ tipo, detalle, ...(idDuda ? { idDuda } : {}) }], posicionFinal: e.posicion,
});

export function expandirCirculo(codigo: 'G12' | 'G13', e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  if (e.plano !== 'XY') {
    return sinExpandir(e, 'noSimulado', `${codigo} se simula solo con el plano G17 (el manual los dibuja siempre en XY pero con G18 o G19 activo no dice qué hacen, pág. 371; D-071). No se dibuja.`, 'D-071');
  }
  const invalido = (que: string): ExpansionCiclo => sinExpandir(e, 'cicloInvalido', `En ${codigo}, ${que}. No se dibuja el ciclo.`);
  const horario = codigo === 'G12';
  // D: el del bloque o el último programado (pág. 368).
  const d = p.D ?? e.corrector;
  if (d === null || d === undefined) {
    return sinExpandir(e, 'noSimulado', `${codigo} sin ningún D programado: el manual dice que usa el último D, pero no hay ninguno (pág. 368; D-070). Programa D (D0 para no compensar). No se dibuja.`, 'D-070');
  }
  let r = 0;
  if (d !== 0) {
    const dia = e.herramienta === null ? undefined : o?.herramientas?.find((h) => h.numero === e.herramienta)?.diametro;
    if (!(dia !== undefined && dia > 0)) {
      const t = e.herramienta === null ? 'la herramienta' : `T${e.herramienta}`;
      return sinExpandir(e, 'noSimulado', `Añade el diámetro de ${t} en la tabla de herramientas para dibujar la cajera circular ${codigo}: el radio programado se corrige con la herramienta D${d} (aquí se usa el diámetro de la tabla, entre 2).`);
    }
    r = dia / 2;
  }
  const I = aMm(p.I ?? 0, e);
  if (!(I > EPS)) return invalido(`I debe ser positivo (pág. 368); se programó I${p.I}`);
  if (d !== 0 && !(I > r + EPS)) return invalido(`I debe ser mayor que el radio de la herramienta (${r2(r)} mm), pág. 368; se programó I${p.I}`);
  const radios = [I];
  if (p.Q !== undefined && p.K === undefined) return invalido('Q debe usarse con K (pág. 368)');
  if (p.K !== undefined) {
    const K = aMm(p.K, e);
    if (p.Q === undefined) {
      return sinExpandir(e, 'noSimulado', `${codigo} con K y sin Q: el manual no dice qué paso lateral usa (pág. 368; D-071). No se dibuja.`, 'D-071');
    }
    const Q = aMm(p.Q, e);
    if (!(Q > EPS)) return invalido(`Q debe ser positivo (pág. 368); se programó Q${p.Q}`);
    if (!(K > I + EPS)) return invalido(`I debe ser menor que K (pág. 368); se programó I${p.I} y K${p.K}`);
    if ((K - I) / Q > MAX_CIRCULOS) return invalido(`con Q${p.Q} haría más de ${MAX_CIRCULOS} círculos`);
    for (let rr = I + Q; rr < K - EPS; rr += Q) radios.push(rr);
    radios.push(K);
  }
  const veces = p.L === undefined ? 1 : p.L;
  if (!Number.isInteger(veces) || veces < 1) {
    return sinExpandir(e, 'noSimulado', `${codigo} con L${veces}: el manual no dice qué hace (pág. 368; D-071). No se dibuja.`, 'D-071');
  }
  const incremental = e.cotas === 'incrementales';
  const sentido = horario ? 'horario' : 'antihorario';
  const cx = e.posicion.x, cy = e.posicion.y;
  const segmentos: Segmento[] = [];
  let pos: Posicion = e.posicion;
  const marca = { idsDuda: ['D-070'] };
  const va = (tipo: 'lineal' | 'arco', hasta: Posicion, centro?: Posicion): void => {
    segmentos.push({
      tipo, desde: pos, hasta, ...(centro ? { centro, sentido, plano: 'XY' as const } : {}),
      herramienta: e.herramienta, indiceBloque: -1, deCiclo: codigo, ...marca,
    });
    pos = hasta;
  };
  for (let k = 0; k < veces; k++) {
    const z = incremental ? pos.z + aMm(p.Z ?? 0, e) : aMm(p.Z ?? 0, e);
    // Bajada en el centro; recto al primer círculo; círculos; recto al centro.
    if (Math.abs(z - pos.z) > EPS) va('lineal', { x: cx, y: cy, z });
    for (const rad of radios) {
      const rt = rad - r;
      va('lineal', { x: cx + rt, y: cy, z });
      const centro = { x: cx, y: cy, z };
      // Horario desde +X: primero por −Y; antihorario, por +Y. Dos semicircunferencias.
      va('arco', { x: cx - rt, y: cy, z }, centro);
      va('arco', { x: cx + rt, y: cy, z }, centro);
    }
    va('lineal', { x: cx, y: cy, z });
  }
  const palabrasFinales = [
    ...(p.F !== undefined ? [{ letra: 'F', valor: p.F }] : []),
    ...(p.D !== undefined ? [{ letra: 'D', valor: p.D }] : []),
  ];
  const aviso: Incidencia = {
    tipo: 'pendienteValidar', idDuda: 'D-070',
    detalle: `${codigo}: la entrada recta al primer círculo, el paso recto entre círculos y la vuelta recta al centro no vienen en el manual (la figura F7.7 solo dibuja los círculos; pág. 369), y el valor de D puede ser radio o diámetro (D-070). ${PENDIENTE}`,
  };
  return { segmentos, incidencias: [aviso], posicionFinal: pos, ...(palabrasFinales.length > 0 ? { palabrasFinales } : {}) };
}
