import type { IdDialecto } from '../nucleo/tipos';
import type { DatosInterprete, DefCiclo, DefCodigo, DefConfiguracionMaquina, DialectoJSON, ReglasEstadoModal, SintaxisConReferencia } from './esquema';
import sintaxis8055t from './fagor-8055t/sintaxis.json';
import codigos8055t from './fagor-8055t/codigos.json';
import ciclos8055t from './fagor-8055t/ciclos.json';
import configuracion8055t from './fagor-8055t/configuracion.json';
import estadoModal8055t from './fagor-8055t/estado-modal.json';
import interprete8055t from './fagor-8055t/interprete.json';
import { CABECERA_8055T } from './fagor-8055t/cabecera';
import { CONVENCION_ARCO_8055T, CONVENCION_ARCO_8055T_G06 } from './fagor-8055t/arcos';
import { expansores as expansores8055t } from './fagor-8055t/ciclos';
import { expansores as expansores8055m } from './fagor-8055m/ciclos';
import sintaxis8055m from './fagor-8055m/sintaxis.json';
import codigos8055m from './fagor-8055m/codigos.json';
import ciclos8055m from './fagor-8055m/ciclos.json';
import configuracion8055m from './fagor-8055m/configuracion.json';
import estadoModal8055m from './fagor-8055m/estado-modal.json';
import interprete8055m from './fagor-8055m/interprete.json';
import { CABECERA_8055M } from './fagor-8055m/cabecera';
import { CONVENCION_ARCO_8055M, CONVENCION_ARCO_8055M_G06 } from './fagor-8055m/arcos';
import { sintaxisHaas } from './haas/sintaxis';
import codigosHaasTorno from './haas-torno/codigos.json';
import ciclosHaasTorno from './haas-torno/ciclos.json';
import configuracionHaasTorno from './haas-torno/configuracion.json';
import estadoModalHaasTorno from './haas-torno/estado-modal.json';
import interpreteHaasTorno from './haas-torno/interprete.json';
import { CABECERA_HAAS_TORNO } from './haas-torno/cabecera';
import { CONVENCION_ARCO_HAAS_TORNO } from './haas-torno/arcos';
import { expansores as expansoresHaasTorno } from './haas-torno/ciclos';
import codigosHaasFresa from './haas-fresa/codigos.json';
import ciclosHaasFresa from './haas-fresa/ciclos.json';
import configuracionHaasFresa from './haas-fresa/configuracion.json';
import estadoModalHaasFresa from './haas-fresa/estado-modal.json';
import interpreteHaasFresa from './haas-fresa/interprete.json';
import { expansores as expansoresHaasFresa } from './haas-fresa/ciclos';
import { CABECERA_HAAS_FRESA } from './haas-fresa/cabecera';
import { CONVENCION_ARCO_HAAS_FRESA } from './haas-fresa/arcos';

/**
 * Registro explícito de dialectos. Los JSON se importan de forma estática para
 * que Vite los empaquete (en el navegador no hay sistema de ficheros). Cada
 * dialecto se añade aquí cuando se crea (Tarea 1.6 en adelante).
 *
 * TypeScript infiere los JSON con tipos amplios (`string` en vez de las uniones
 * del esquema); la conversión es segura porque el test de integridad valida
 * cada dialecto registrado con `validarDialecto`.
 */
export const REGISTRO: Partial<Record<IdDialecto, DialectoJSON>> = {
  'fagor-8055t': {
    id: 'fagor-8055t',
    nombre: 'Fagor 8055T (torno)',
    tipo: 'torno',
    sintaxis: sintaxis8055t as SintaxisConReferencia,
    codigos: codigos8055t as DefCodigo[],
    ciclos: ciclos8055t as DefCiclo[],
    configuracionMaquina: configuracion8055t as DefConfiguracionMaquina[],
    estadoModal: estadoModal8055t as ReglasEstadoModal,
    interprete: interprete8055t as DatosInterprete,
    cabeceraSeguridad: CABECERA_8055T,
    convencionArco: CONVENCION_ARCO_8055T,
    convencionArcoCentroAbsoluto: CONVENCION_ARCO_8055T_G06,
    expansores: expansores8055t,
  },
  // Expansores de taladrado y macho (Tarea 3.3); los de cajeras y fresado de taladro llegan en la Tarea 3.4.
  'fagor-8055m': {
    id: 'fagor-8055m',
    nombre: 'Fagor 8055M (fresa)',
    tipo: 'fresa',
    sintaxis: sintaxis8055m as SintaxisConReferencia,
    codigos: codigos8055m as DefCodigo[],
    ciclos: ciclos8055m as DefCiclo[],
    configuracionMaquina: configuracion8055m as DefConfiguracionMaquina[],
    estadoModal: estadoModal8055m as ReglasEstadoModal,
    interprete: interprete8055m as DatosInterprete,
    cabeceraSeguridad: CABECERA_8055M,
    convencionArco: CONVENCION_ARCO_8055M,
    convencionArcoCentroAbsoluto: CONVENCION_ARCO_8055M_G06,
    expansores: expansores8055m,
  },
  // Torno Haas (Tareas 4.1 y 4.3): expansores de G70, G71 y G72.
  'haas-torno': {
    id: 'haas-torno',
    nombre: 'Haas torno',
    tipo: 'torno',
    sintaxis: sintaxisHaas('HAAS-TORNO'),
    codigos: codigosHaasTorno as DefCodigo[],
    ciclos: ciclosHaasTorno as DefCiclo[],
    configuracionMaquina: configuracionHaasTorno as DefConfiguracionMaquina[],
    estadoModal: estadoModalHaasTorno as ReglasEstadoModal,
    interprete: interpreteHaasTorno as DatosInterprete,
    cabeceraSeguridad: CABECERA_HAAS_TORNO,
    convencionArco: CONVENCION_ARCO_HAAS_TORNO,
    expansores: expansoresHaasTorno,
  },
  // Fresa Haas (Tareas 4.2 y 4.4): expansores de G73 y G81 a G89.
  'haas-fresa': {
    id: 'haas-fresa',
    nombre: 'Haas fresa',
    tipo: 'fresa',
    sintaxis: sintaxisHaas('HAAS-FRESA'),
    codigos: codigosHaasFresa as DefCodigo[],
    ciclos: ciclosHaasFresa as DefCiclo[],
    configuracionMaquina: configuracionHaasFresa as DefConfiguracionMaquina[],
    estadoModal: estadoModalHaasFresa as ReglasEstadoModal,
    interprete: interpreteHaasFresa as DatosInterprete,
    cabeceraSeguridad: CABECERA_HAAS_FRESA,
    expansores: expansoresHaasFresa,
    convencionArco: CONVENCION_ARCO_HAAS_FRESA,
  },
};
