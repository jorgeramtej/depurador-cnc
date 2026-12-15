import type { Regla } from '../regla';
import { E001 } from './E001-codigo-inexistente';
import { E002 } from './E002-direccion-no-valida';
import { E003 } from './E003-error-de-sintaxis';
import { E004 } from './E004-codigos-incompatibles';
import { E010 } from './E010-sin-avance';
import { E011 } from './E011-punto-fuera-circunferencia';
import { E012 } from './E012-radio-o-datos-del-arco';
import { E013 } from './E013-movimiento-indefinido';
import { E020 } from './E020-cabezal-parado';
import { E021 } from './E021-cabezal-sin-velocidad';
import { E022 } from './E022-velocidad-constante-sin-limite';
import { E030 } from './E030-sin-herramienta';
import { E031 } from './E031-herramienta-sin-corrector';
import { E032 } from './E032-herramienta-fuera-de-tabla';
import { E040 } from './E040-compensacion-sin-entrada';
import { E041 } from './E041-compensacion-sin-salida';
import { E042 } from './E042-compensacion-sin-radio-de-punta';
import { E050 } from './E050-ciclo-incompleto';
import { E051 } from './E051-ciclo-incoherente';
import { E052 } from './E052-ciclo-modal-sin-anular';
import { E060 } from './E060-rapido-en-el-bruto';
import { E061 } from './E061-x-negativa';
import { E062 } from './E062-zona-de-amarre';
import { E063 } from './E063-posicion-incierta';
import { E070 } from './E070-mezcla-absolutas-incrementales';
import { E080 } from './E080-sin-origen-de-pieza';
import { E081 } from './E081-sin-fin-de-programa';
import { E090 } from './E090-destino-inexistente';
import { E091 } from './E091-limite-de-ejecucion';
import { E100 } from './E100-sin-cabecera-de-seguridad';
import { E101 } from './E101-cambio-sin-retirada';
import { E102 } from './E102-sin-comentarios';
import { E110 } from './E110-no-simulado';
import { E111 } from './E111-variable-sin-valor';
import { E112 } from './E112-pendiente-de-validar';
import { E113 } from './E113-sin-compensacion-de-longitud';
import { E114 } from './E114-plano-de-referencia-incoherente';
import { E115 } from './E115-ciclo-con-arco-activo';

/**
 * Registro de reglas del validador, en el orden de desempate de los diagnósticos
 * que caen en la misma línea y columna.
 */
export const REGLAS: Regla[] = [E001, E002, E003, E004, E010, E011, E012, E013, E020, E021, E022, E030, E031, E032, E040, E041, E042, E050, E051, E052, E060, E061, E062, E063, E070, E080, E081, E090, E091, E100, E101, E102, E110, E111, E112, E113, E114, E115];
