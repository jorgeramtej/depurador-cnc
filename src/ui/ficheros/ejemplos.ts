import type { IdDialecto } from '../../nucleo/tipos';
import type { Bruto, Herramienta } from '../../validador/regla';
import ejeEscalonado from '../../ejemplos/fagor-8055t/eje-escalonado.nc?raw';
import ejeEscalonado_ctx from '../../ejemplos/fagor-8055t/eje-escalonado.contexto.json';
import roscaM20 from '../../ejemplos/fagor-8055t/rosca-m20.nc?raw';
import roscaM20_ctx from '../../ejemplos/fagor-8055t/rosca-m20.contexto.json';
import desbastePerfil from '../../ejemplos/fagor-8055t/desbaste-perfil-g68.nc?raw';
import desbastePerfil_ctx from '../../ejemplos/fagor-8055t/desbaste-perfil-g68.contexto.json';
import conFallos from '../../ejemplos/fagor-8055t/programa-con-fallos.nc?raw';
import conFallos_ctx from '../../ejemplos/fagor-8055t/programa-con-fallos.contexto.json';
import placaTaladros from '../../ejemplos/fagor-8055m/placa-taladros-g81.nc?raw';
import placaTaladros_ctx from '../../ejemplos/fagor-8055m/placa-taladros-g81.contexto.json';
import placaRoscada from '../../ejemplos/fagor-8055m/placa-roscada-g84.nc?raw';
import placaRoscada_ctx from '../../ejemplos/fagor-8055m/placa-roscada-g84.contexto.json';
import taladradoProfundo from '../../ejemplos/fagor-8055m/taladrado-profundo-g83.nc?raw';
import taladradoProfundo_ctx from '../../ejemplos/fagor-8055m/taladrado-profundo-g83.contexto.json';
import contornoG17 from '../../ejemplos/fagor-8055m/contorno-g17.nc?raw';
import contornoG17_ctx from '../../ejemplos/fagor-8055m/contorno-g17.contexto.json';
import cajerasM from '../../ejemplos/fagor-8055m/cajeras-g87-g88.nc?raw';
import cajerasM_ctx from '../../ejemplos/fagor-8055m/cajeras-g87-g88.contexto.json';
import conFallosM from '../../ejemplos/fagor-8055m/programa-con-fallos.nc?raw';
import conFallosM_ctx from '../../ejemplos/fagor-8055m/programa-con-fallos.contexto.json';
import haas_torno_refrentado_cilindrado_g96 from '../../ejemplos/haas-torno/refrentado-cilindrado-g96.nc?raw';
import haas_torno_refrentado_cilindrado_g96_ctx from '../../ejemplos/haas-torno/refrentado-cilindrado-g96.contexto.json';
import haas_torno_desbaste_acabado_g71_g70 from '../../ejemplos/haas-torno/desbaste-acabado-g71-g70.nc?raw';
import haas_torno_desbaste_acabado_g71_g70_ctx from '../../ejemplos/haas-torno/desbaste-acabado-g71-g70.contexto.json';
import haas_torno_refrentado_g72 from '../../ejemplos/haas-torno/refrentado-g72.nc?raw';
import haas_torno_refrentado_g72_ctx from '../../ejemplos/haas-torno/refrentado-g72.contexto.json';
import haas_torno_macro_pasadas_while from '../../ejemplos/haas-torno/macro-pasadas-while.nc?raw';
import haas_torno_macro_pasadas_while_ctx from '../../ejemplos/haas-torno/macro-pasadas-while.contexto.json';
import haas_torno_eje_roscado from '../../ejemplos/haas-torno/eje-roscado-g94-g90-g75-g76.nc?raw';
import haas_torno_eje_roscado_ctx from '../../ejemplos/haas-torno/eje-roscado-g94-g90-g75-g76.contexto.json';
import haas_torno_casquillo from '../../ejemplos/haas-torno/casquillo-g83-g90.nc?raw';
import haas_torno_casquillo_ctx from '../../ejemplos/haas-torno/casquillo-g83-g90.contexto.json';
import haas_torno_programa_con_fallos from '../../ejemplos/haas-torno/programa-con-fallos.nc?raw';
import haas_torno_programa_con_fallos_ctx from '../../ejemplos/haas-torno/programa-con-fallos.contexto.json';
import haas_fresa_placa_taladros_g81 from '../../ejemplos/haas-fresa/placa-taladros-g81.nc?raw';
import haas_fresa_placa_taladros_g81_ctx from '../../ejemplos/haas-fresa/placa-taladros-g81.contexto.json';
import haas_fresa_taladrado_profundo_g83 from '../../ejemplos/haas-fresa/taladrado-profundo-g83.nc?raw';
import haas_fresa_taladrado_profundo_g83_ctx from '../../ejemplos/haas-fresa/taladrado-profundo-g83.contexto.json';
import haas_fresa_placa_roscada_g84 from '../../ejemplos/haas-fresa/placa-roscada-g84.nc?raw';
import haas_fresa_placa_roscada_g84_ctx from '../../ejemplos/haas-fresa/placa-roscada-g84.contexto.json';
import haas_fresa_ranura_contorno_g03 from '../../ejemplos/haas-fresa/ranura-contorno-g03.nc?raw';
import haas_fresa_ranura_contorno_g03_ctx from '../../ejemplos/haas-fresa/ranura-contorno-g03.contexto.json';
import haas_fresa_cajeras from '../../ejemplos/haas-fresa/cajeras-circulares-g13.nc?raw';
import haas_fresa_cajeras_ctx from '../../ejemplos/haas-fresa/cajeras-circulares-g13.contexto.json';
import haas_fresa_programa_con_fallos from '../../ejemplos/haas-fresa/programa-con-fallos.nc?raw';
import haas_fresa_programa_con_fallos_ctx from '../../ejemplos/haas-fresa/programa-con-fallos.contexto.json';

/**
 * Programas de ejemplo incluidos en el código (nada de `fetch`: la versión USB se abre
 * desde `file://`). Cada ejemplo limpio no da ningún error; los avisos que da los dice su
 * cabecera. El programa con fallos está hecho a propósito para comentarlo en clase.
 */
export interface ContextoEjemplo { bruto: Bruto; herramientas: Herramienta[] }

export interface Ejemplo {
  id: string;
  titulo: string;
  descripcion: string;
  dialecto: IdDialecto;
  fuente: string;
  /** Bruto y herramientas con los que está pensado (los de su `.contexto.json`): al abrirlo se cargan también. */
  contexto: ContextoEjemplo;
  conFallos?: boolean;
}

/** Los `?raw` conservan el fichero tal cual; se normaliza a LF por si Git lo sacó con CRLF. */
const lf = (s: string): string => s.replace(/\r\n?/g, '\n');

/** TypeScript lee los `tipo` de un JSON como texto: los tests comprueban que cada contexto tiene la forma esperada. */
const ctx = (json: unknown): ContextoEjemplo => json as ContextoEjemplo;

export const EJEMPLOS: Ejemplo[] = [
  { id: 'eje-escalonado', titulo: 'Eje escalonado', descripcion: 'Refrentado, desbaste con G81 y acabado con G42/G40.', dialecto: 'fagor-8055t', fuente: lf(ejeEscalonado), contexto: ctx(ejeEscalonado_ctx) },
  { id: 'rosca-m20', titulo: 'Tornillo M20 × 2,5', descripcion: 'Cilindrado y rosca exterior con G86.', dialecto: 'fagor-8055t', fuente: lf(roscaM20), contexto: ctx(roscaM20_ctx) },
  { id: 'desbaste-perfil-g68', titulo: 'Bulón con radio', descripcion: 'Desbaste del perfil con G68 y repaso compensado.', dialecto: 'fagor-8055t', fuente: lf(desbastePerfil), contexto: ctx(desbastePerfil_ctx) },
  { id: 'programa-con-fallos', titulo: 'Programa con fallos', descripcion: 'Errores, avisos y consejos puestos a propósito.', dialecto: 'fagor-8055t', fuente: lf(conFallos), contexto: ctx(conFallos_ctx), conFallos: true },
  { id: 'placa-taladros-g81', titulo: 'Placa con taladros', descripcion: 'Taladrado con G81, G98 y G99, y compensación de longitud.', dialecto: 'fagor-8055m', fuente: lf(placaTaladros), contexto: ctx(placaTaladros_ctx) },
  { id: 'placa-roscada-g84', titulo: 'Placa roscada', descripcion: 'Centrado con G81 y roscado M6 con macho (G84).', dialecto: 'fagor-8055m', fuente: lf(placaRoscada), contexto: ctx(placaRoscada_ctx) },
  { id: 'taladrado-profundo-g83', titulo: 'Taladrado profundo', descripcion: 'Agujeros de 16 mm de profundidad con G83 en tres pasos.', dialecto: 'fagor-8055m', fuente: lf(taladradoProfundo), contexto: ctx(taladradoProfundo_ctx) },
  { id: 'contorno-g17', titulo: 'Contorno en el plano XY', descripcion: 'Rectángulo con esquinas redondeadas (G01 y G03) en G17.', dialecto: 'fagor-8055m', fuente: lf(contornoG17), contexto: ctx(contornoG17_ctx) },
  { id: 'cajeras-g87-g88', titulo: 'Placa con dos cajeras', descripcion: 'Cajera rectangular con G87 y circular con G88, con pasada de acabado.', dialecto: 'fagor-8055m', fuente: lf(cajerasM), contexto: ctx(cajerasM_ctx) },
  { id: 'programa-con-fallos-8055m', titulo: 'Programa con fallos (fresa)', descripcion: 'Sin G43, rápido en el bruto, sin F, ciclo con G03 activa y plano incoherente.', dialecto: 'fagor-8055m', fuente: lf(conFallosM), contexto: ctx(conFallosM_ctx), conFallos: true },
  { id: 'haas-refrentado-cilindrado-g96', titulo: 'Refrentado y cilindrado', descripcion: 'Refrentado y cilindrado con G01, velocidad de corte constante (G96) y avance por vuelta (G99).', dialecto: 'haas-torno', fuente: lf(haas_torno_refrentado_cilindrado_g96), contexto: ctx(haas_torno_refrentado_cilindrado_g96_ctx) },
  { id: 'haas-desbaste-acabado-g71-g70', titulo: 'Desbaste G71 y acabado G70', descripcion: 'Desbaste con G71 entre dos bloques N y pasada de acabado con G70.', dialecto: 'haas-torno', fuente: lf(haas_torno_desbaste_acabado_g71_g70), contexto: ctx(haas_torno_desbaste_acabado_g71_g70_ctx) },
  { id: 'haas-refrentado-g72', titulo: 'Desbaste en la cara con G72', descripcion: 'Eliminación de material en la cara con G72 y acabado con G70.', dialecto: 'haas-torno', fuente: lf(haas_torno_refrentado_g72), contexto: ctx(haas_torno_refrentado_g72_ctx) },
  { id: 'haas-macro-pasadas-while', titulo: 'Pasadas con variables y WHILE', descripcion: 'Cilindrado en pasadas con variables # y un bucle WHILE.', dialecto: 'haas-torno', fuente: lf(haas_torno_macro_pasadas_while), contexto: ctx(haas_torno_macro_pasadas_while_ctx) },
  { id: 'haas-eje-roscado', titulo: 'Eje roscado M20 × 2,5', descripcion: 'Refrentado G94, cilindrado G90, garganta G75 y rosca G76.', dialecto: 'haas-torno', fuente: lf(haas_torno_eje_roscado), contexto: ctx(haas_torno_eje_roscado_ctx) },
  { id: 'haas-casquillo', titulo: 'Casquillo', descripcion: 'Taladrado con G83 y mandrinado interior con G90.', dialecto: 'haas-torno', fuente: lf(haas_torno_casquillo), contexto: ctx(haas_torno_casquillo_ctx) },
  { id: 'haas-torno-con-fallos', titulo: 'Programa con fallos (torno Haas)', descripcion: 'Sin F, rápido en el bruto, cabezal parado, G90 como absoluto y U y W confundidos.', dialecto: 'haas-torno', fuente: lf(haas_torno_programa_con_fallos), contexto: ctx(haas_torno_programa_con_fallos_ctx), conFallos: true },
  { id: 'haas-placa-taladros-g81', titulo: 'Placa con taladros', descripcion: 'Taladrado con G81, G98 y G99, y corrector de longitud con G43 H.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_placa_taladros_g81), contexto: ctx(haas_fresa_placa_taladros_g81_ctx) },
  { id: 'haas-taladrado-profundo-g83', titulo: 'Taladrado profundo', descripcion: 'Agujeros de 16 mm de profundidad con G83 y picoteo Q.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_taladrado_profundo_g83), contexto: ctx(haas_fresa_taladrado_profundo_g83_ctx) },
  { id: 'haas-placa-roscada-g84', titulo: 'Placa roscada', descripcion: 'Centrado con G81 y roscado M6 con macho (G84).', dialecto: 'haas-fresa', fuente: lf(haas_fresa_placa_roscada_g84), contexto: ctx(haas_fresa_placa_roscada_g84_ctx) },
  { id: 'haas-ranura-contorno-g03', titulo: 'Ranura con esquinas redondeadas', descripcion: 'Contorno rectangular con G01 y G03 y compensación de longitud.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_ranura_contorno_g03), contexto: ctx(haas_fresa_ranura_contorno_g03_ctx) },
  { id: 'haas-cajeras-circulares', titulo: 'Cajeras circulares', descripcion: 'Dos cajeras con G13 y G12, con varias vueltas.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_cajeras), contexto: ctx(haas_fresa_cajeras_ctx) },
  { id: 'haas-fresa-con-fallos', titulo: 'Programa con fallos (fresa Haas)', descripcion: 'Sin G43, rápido en el bruto, G81 sin R (aviso pendiente de validar) y un G71 de torno.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_programa_con_fallos), contexto: ctx(haas_fresa_programa_con_fallos_ctx), conFallos: true },
];

export const ejemplosDe = (d: IdDialecto): Ejemplo[] => EJEMPLOS.filter((e) => e.dialecto === d);
