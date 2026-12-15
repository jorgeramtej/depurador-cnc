import type { Segmento } from '../nucleo/trayectoria';
import type { Traza } from '../nucleo/interprete';
import type { Bruto, Herramienta } from '../validador/regla';
import { crearFalta, type FaltaMaterial, type MotivoFaltaMaterial } from './falta';
import { compensarTraza, type PlanCompensado } from './compensacion';
import { PiezaFresa } from './fresa';
import { PiezaTorno } from './torno';

export type { FaltaMaterial, MotivoFaltaMaterial } from './falta';

/**
 * La pieza en un paso de la traza. `pieza` es una copia propia (la vista puede guardarla) y
 * `version` es la de la pieza: si no cambia entre dos estados, el material es el mismo y no hay
 * que rehacer la malla. `incierta`: un corte con posición desconocida detuvo la simulación.
 */
export type EstadoPieza =
  | { tipo: 'torno'; pieza: PiezaTorno; faltas: FaltaMaterial[]; incierta: boolean; version: number }
  | { tipo: 'fresa'; pieza: PiezaFresa; faltas: FaltaMaterial[]; incierta: boolean; version: number };

export interface SimulacionPieza {
  /** Número de pasos de la traza. */
  readonly pasos: number;
  /**
   * La pieza tras ejecutar el paso `paso` (índice en traza.pasos, incluido); null = todos; −1 =
   * el bruto sin tocar. Hacia delante avanza paso a paso desde donde está; hacia atrás parte
   * de la instantánea más cercana (una cada cierto número de pasos con corte; como mucho
   * INSTANTANEAS_MAX, la memoria está acotada) y vuelve a avanzar.
   */
  hasta(paso: number | null): EstadoPieza;
}

/** Instantáneas guardadas como mucho (sin contar la del bruto). */
export const INSTANTANEAS_MAX = 24;
/** Pasos con corte entre instantáneas al empezar; al llenarse se duplica. */
const CORTES_ENTRE_INSTANTANEAS = 8;

type Interno =
  | { tipo: 'torno'; pieza: PiezaTorno; faltas: FaltaMaterial[]; incierta: boolean }
  | { tipo: 'fresa'; pieza: PiezaFresa; faltas: FaltaMaterial[]; incierta: boolean };

function clonar(e: Interno): Interno {
  return e.tipo === 'torno'
    ? { tipo: 'torno', pieza: e.pieza.clonar(), faltas: e.faltas.slice(), incierta: e.incierta }
    : { tipo: 'fresa', pieza: e.pieza.clonar(), faltas: e.faltas.slice(), incierta: e.incierta };
}

function anotar(e: Interno, motivo: MotivoFaltaMaterial, herramienta: number | null): void {
  if (e.faltas.some((f) => f.motivo === motivo && f.herramienta === herramienta)) return;
  e.faltas.push(crearFalta(motivo, herramienta));
}

function aplicar(e: Interno, s: Segmento, tabla: Map<number, Herramienta>): void {
  if (s.tipo === 'rapido' || e.incierta) return;
  if (s.posicionIncierta) { e.incierta = true; return; }
  const h = s.herramienta === null ? undefined : tabla.get(s.herramienta);
  if (e.tipo === 'torno') {
    const falta = e.pieza.quitar(s, h);
    if (falta) anotar(e, falta, s.herramienta);
    return;
  }
  const d = h?.diametro;
  if (!(d !== undefined && d > 0)) { anotar(e, 'sinDiametro', s.herramienta); return; }
  e.pieza.quitar(s, d / 2);
}

/**
 * Simula el arranque de material de la traza. La pieza se calcula a partir de los tramos de
 * trabajo (los rápidos no quitan) con las herramientas de la tabla; lo que falta en la tabla
 * (diámetro, ancho, tipo) no se supone: ese corte no quita y sale en `faltas`.
 */
export function simularPieza(traza: Traza, bruto: Bruto, herramientas: Herramienta[]): SimulacionPieza {
  const tabla = new Map<number, Herramienta>();
  for (const h of herramientas) tabla.set(h.numero, h);
  const inicial: Interno = bruto.tipo === 'cilindro'
    ? { tipo: 'torno', pieza: new PiezaTorno(bruto), faltas: [], incierta: false }
    : { tipo: 'fresa', pieza: new PiezaFresa(bruto), faltas: [], incierta: false };

  const n = traza.pasos.length;
  // Fresa: el centro de la herramienta, con la compensación de radio aplicada (ver compensacion.ts).
  const plan: PlanCompensado | null = bruto.tipo === 'prisma' ? compensarTraza(traza, tabla) : null;
  let vivo: Interno = clonar(inicial);
  let cursor = -1;
  const instantaneas: { indice: number; estado: Interno }[] = [{ indice: -1, estado: inicial }];
  let cortesEntre = CORTES_ENTRE_INSTANTANEAS;
  let cortesDesde = 0;
  let ultimaGuardada = -1;
  let entregado: { cursor: number; version: number; estado: EstadoPieza } | null = null;

  const avanzar = (destino: number): void => {
    for (let i = cursor + 1; i <= destino; i++) {
      let corte = false;
      for (const s of plan ? plan.pasos[i]! : traza.pasos[i]!.segmentos) {
        if (s.tipo !== 'rapido') corte = true;
        aplicar(vivo, s, tabla);
      }
      if (plan && !vivo.incierta) for (const c of plan.noCabe[i] ?? []) anotar(vivo, 'noCabe', c.herramienta);
      cursor = i;
      if (corte && i > ultimaGuardada && ++cortesDesde >= cortesEntre) {
        cortesDesde = 0;
        ultimaGuardada = i;
        instantaneas.push({ indice: i, estado: clonar(vivo) });
        if (instantaneas.length > INSTANTANEAS_MAX + 1) {
          // Se queda con una de cada dos (siempre el bruto) y las siguientes serán más espaciadas.
          for (let k = instantaneas.length - 1; k >= 1; k--) if (k % 2 === 0) instantaneas.splice(k, 1);
          cortesEntre *= 2;
        }
      }
    }
  };

  return {
    pasos: n,
    hasta(paso: number | null): EstadoPieza {
      const destino = paso === null ? n - 1 : Math.max(-1, Math.min(n - 1, Math.floor(paso)));
      if (destino < cursor) {
        let k = instantaneas.length - 1;
        while (instantaneas[k]!.indice > destino) k--;
        vivo = clonar(instantaneas[k]!.estado);
        cursor = instantaneas[k]!.indice;
        cortesDesde = 0;
      }
      avanzar(destino);
      if (entregado && entregado.cursor === cursor && entregado.version === vivo.pieza.version
        && entregado.estado.faltas.length === vivo.faltas.length && entregado.estado.incierta === vivo.incierta) return entregado.estado;
      const c = clonar(vivo);
      const estado = { ...c, version: c.pieza.version } as EstadoPieza;
      entregado = { cursor, version: vivo.pieza.version, estado };
      return estado;
    },
  };
}
