// ============================================================================
// horario.js
// Selector de horario con botones.
//
// En lugar de escribir el horario a mano, el centro elige:
//   - Los días con botones (Lun, Mar, Mié, Jue, Vie, Sáb, Dom).
//   - La hora de apertura y la de cierre con dos menús.
//
// El resultado se guarda como TEXTO dentro de un <input type="hidden" data-horario>.
// Ejemplos del texto que se genera:
//   "Lunes a viernes, 09:00 a 17:00"
//   "Lunes, miércoles, sábado, 10:00 a 14:00"
//   "Sábado, 10:00 a 14:00"
//
// Así el resto del sistema (formularios, servidor y base de datos) sigue
// trabajando con un texto normal. validaciones.js revisa que el formato sea correcto.
//
// Cómo se usa en el HTML:
//   <label id="rc-horario-l">Horario de recepción</label>
//   <input id="rc-horario" name="horario" type="hidden" data-horario>
// Este archivo busca todos los inputs con el atributo data-horario y les arma
// los botones automáticamente.
//
// Funciones que se pueden usar desde otros archivos:
//   Horario.cargar(idInput, texto)  → pone un horario ya guardado en los botones.
//   Horario.leer(texto)             → separa un texto en { dias, abre, cierra }.
//   Horario.mensaje(idInput)        → regresa el error del horario ('' si está bien).
//   Horario.limpiar(idInput)        → deja el selector vacío.
// ============================================================================
