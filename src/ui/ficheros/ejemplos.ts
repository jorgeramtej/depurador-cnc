import type { IdDialecto } from '../../nucleo/tipos';
import ejeEscalonado from '../../ejemplos/fagor-8055t/eje-escalonado.nc?raw';
import roscaM20 from '../../ejemplos/fagor-8055t/rosca-m20.nc?raw';
import desbastePerfil from '../../ejemplos/fagor-8055t/desbaste-perfil-g68.nc?raw';
import conFallos from '../../ejemplos/fagor-8055t/programa-con-fallos.nc?raw';
import placaTaladros from '../../ejemplos/fagor-8055m/placa-taladros-g81.nc?raw';
import placaRoscada from '../../ejemplos/fagor-8055m/placa-roscada-g84.nc?raw';
import taladradoProfundo from '../../ejemplos/fagor-8055m/taladrado-profundo-g83.nc?raw';
import contornoG17 from '../../ejemplos/fagor-8055m/contorno-g17.nc?raw';
import conFallosM from '../../ejemplos/fagor-8055m/programa-con-fallos.nc?raw';
import haas_torno_refrentado_cilindrado_g96 from '../../ejemplos/haas-torno/refrentado-cilindrado-g96.nc?raw';
import haas_torno_desbaste_acabado_g71_g70 from '../../ejemplos/haas-torno/desbaste-acabado-g71-g70.nc?raw';
import haas_torno_refrentado_g72 from '../../ejemplos/haas-torno/refrentado-g72.nc?raw';
import haas_torno_macro_pasadas_while from '../../ejemplos/haas-torno/macro-pasadas-while.nc?raw';
import haas_torno_programa_con_fallos from '../../ejemplos/haas-torno/programa-con-fallos.nc?raw';
import haas_fresa_placa_taladros_g81 from '../../ejemplos/haas-fresa/placa-taladros-g81.nc?raw';
import haas_fresa_taladrado_profundo_g83 from '../../ejemplos/haas-fresa/taladrado-profundo-g83.nc?raw';
import haas_fresa_placa_roscada_g84 from '../../ejemplos/haas-fresa/placa-roscada-g84.nc?raw';
import haas_fresa_ranura_contorno_g03 from '../../ejemplos/haas-fresa/ranura-contorno-g03.nc?raw';
import haas_fresa_programa_con_fallos from '../../ejemplos/haas-fresa/programa-con-fallos.nc?raw';

/**
 * Programas de ejemplo incluidos en el código (nada de `fetch`: la versión USB se abre
 * desde `file://`). Cada ejemplo limpio no da ningún error; los avisos que da los dice su
 * cabecera. El programa con fallos está hecho a propósito para comentarlo en clase.
 */
export interface Ejemplo {
  id: string;
  titulo: string;
  descripcion: string;
  dialecto: IdDialecto;
  fuente: string;
  conFallos?: boolean;
}

/** Los `?raw` conservan el fichero tal cual; se normaliza a LF por si Git lo sacó con CRLF. */
const lf = (s: string): string => s.replace(/\r\n?/g, '\n');

export const EJEMPLOS: Ejemplo[] = [
  { id: 'eje-escalonado', titulo: 'Eje escalonado', descripcion: 'Refrentado, desbaste con G81 y acabado con G42/G40.', dialecto: 'fagor-8055t', fuente: lf(ejeEscalonado) },
  { id: 'rosca-m20', titulo: 'Tornillo M20 × 2,5', descripcion: 'Cilindrado y rosca exterior con G86.', dialecto: 'fagor-8055t', fuente: lf(roscaM20) },
  { id: 'desbaste-perfil-g68', titulo: 'Bulón con radio', descripcion: 'Desbaste del perfil con G68 y repaso compensado.', dialecto: 'fagor-8055t', fuente: lf(desbastePerfil) },
  { id: 'programa-con-fallos', titulo: 'Programa con fallos', descripcion: 'Errores, avisos y consejos puestos a propósito.', dialecto: 'fagor-8055t', fuente: lf(conFallos), conFallos: true },
  { id: 'placa-taladros-g81', titulo: 'Placa con taladros', descripcion: 'Taladrado con G81, G98 y G99, y compensación de longitud.', dialecto: 'fagor-8055m', fuente: lf(placaTaladros) },
  { id: 'placa-roscada-g84', titulo: 'Placa roscada', descripcion: 'Centrado con G81 y roscado M6 con macho (G84).', dialecto: 'fagor-8055m', fuente: lf(placaRoscada) },
  { id: 'taladrado-profundo-g83', titulo: 'Taladrado profundo', descripcion: 'Agujeros de 16 mm de profundidad con G83 en tres pasos.', dialecto: 'fagor-8055m', fuente: lf(taladradoProfundo) },
  { id: 'contorno-g17', titulo: 'Contorno en el plano XY', descripcion: 'Rectángulo con esquinas redondeadas (G01 y G03) en G17.', dialecto: 'fagor-8055m', fuente: lf(contornoG17) },
  { id: 'programa-con-fallos-8055m', titulo: 'Programa con fallos (fresa)', descripcion: 'Sin G43, rápido en el bruto, sin F, ciclo con G03 activa y plano incoherente.', dialecto: 'fagor-8055m', fuente: lf(conFallosM), conFallos: true },
  { id: 'haas-refrentado-cilindrado-g96', titulo: 'Refrentado y cilindrado', descripcion: 'Refrentado y cilindrado con G01, velocidad de corte constante (G96) y avance por vuelta (G99).', dialecto: 'haas-torno', fuente: lf(haas_torno_refrentado_cilindrado_g96) },
  { id: 'haas-desbaste-acabado-g71-g70', titulo: 'Desbaste G71 y acabado G70', descripcion: 'Desbaste con G71 entre dos bloques N y pasada de acabado con G70.', dialecto: 'haas-torno', fuente: lf(haas_torno_desbaste_acabado_g71_g70) },
  { id: 'haas-refrentado-g72', titulo: 'Desbaste en la cara con G72', descripcion: 'Eliminación de material en la cara con G72 y acabado con G70.', dialecto: 'haas-torno', fuente: lf(haas_torno_refrentado_g72) },
  { id: 'haas-macro-pasadas-while', titulo: 'Pasadas con variables y WHILE', descripcion: 'Cilindrado en pasadas con variables # y un bucle WHILE.', dialecto: 'haas-torno', fuente: lf(haas_torno_macro_pasadas_while) },
  { id: 'haas-torno-con-fallos', titulo: 'Programa con fallos (torno Haas)', descripcion: 'Sin F, rápido en el bruto, cabezal parado, G90 como absoluto y U y W confundidos.', dialecto: 'haas-torno', fuente: lf(haas_torno_programa_con_fallos), conFallos: true },
  { id: 'haas-placa-taladros-g81', titulo: 'Placa con taladros', descripcion: 'Taladrado con G81, G98 y G99, y corrector de longitud con G43 H.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_placa_taladros_g81) },
  { id: 'haas-taladrado-profundo-g83', titulo: 'Taladrado profundo', descripcion: 'Agujeros de 16 mm de profundidad con G83 y picoteo Q.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_taladrado_profundo_g83) },
  { id: 'haas-placa-roscada-g84', titulo: 'Placa roscada', descripcion: 'Centrado con G81 y roscado M6 con macho (G84).', dialecto: 'haas-fresa', fuente: lf(haas_fresa_placa_roscada_g84) },
  { id: 'haas-ranura-contorno-g03', titulo: 'Ranura con esquinas redondeadas', descripcion: 'Contorno rectangular con G01 y G03 y compensación de longitud.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_ranura_contorno_g03) },
  { id: 'haas-fresa-con-fallos', titulo: 'Programa con fallos (fresa Haas)', descripcion: 'Sin G43, rápido en el bruto, G81 sin R (aviso pendiente de validar) y un G71 de torno.', dialecto: 'haas-fresa', fuente: lf(haas_fresa_programa_con_fallos), conFallos: true },
];

export const ejemplosDe = (d: IdDialecto): Ejemplo[] => EJEMPLOS.filter((e) => e.dialecto === d);
