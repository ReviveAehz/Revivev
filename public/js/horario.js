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

var Horario = {};

// Nombres completos y cortos de los días, en orden.
Horario.NOMBRES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
Horario.CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];


// ----------------------------------------------------------------------------
// Funciones de apoyo
// ----------------------------------------------------------------------------

// Regresa la lista de horas posibles: de 05:00 a 23:30, de 30 en 30 minutos.
Horario.listaDeHoras = function () {
  var lista = [];
  var hora;
  var minuto;
  var texto;

  for (hora = 5; hora <= 23; hora++) {
    for (minuto = 0; minuto < 60; minuto = minuto + 30) {
      texto = '';
      if (hora < 10) {
        texto = texto + '0';
      }
      texto = texto + hora + ':';
      if (minuto === 0) {
        texto = texto + '00';
      } else {
        texto = texto + '30';
      }
      lista.push(texto);
    }
  }
  return lista;
};

// Convierte "09:30" en minutos desde medianoche (570).
Horario.minutos = function (texto) {
  var partes = texto.split(':');
  return parseInt(partes[0], 10) * 60 + parseInt(partes[1], 10);
};

// Pone la primera letra en mayúscula: "lunes" → "Lunes".
Horario.capitalizar = function (palabra) {
  return palabra.charAt(0).toUpperCase() + palabra.substring(1);
};

// Regresa el número (0 a 6) de un día escrito, o -1 si no existe.
Horario.numeroDeDia = function (nombre) {
  var i;
  var buscado = nombre.trim().toLowerCase();
  for (i = 0; i < Horario.NOMBRES.length; i++) {
    if (Horario.NOMBRES[i].toLowerCase() === buscado) {
      return i;
    }
  }
  return -1;
};


// ----------------------------------------------------------------------------
// Convertir entre texto y datos
// ----------------------------------------------------------------------------

// Arma el texto del horario.
//   dias: arreglo de números de día (0 = lunes ... 6 = domingo)
//   abre y cierra: textos como "09:00"
Horario.formato = function (dias, abre, cierra) {
  var ordenados = dias.slice().sort(function (a, b) {
    return a - b;
  });
  var seguidos = true;
  var i;
  var textoDias = '';

  if (ordenados.length === 0) {
    return '';
  }

  // Se revisa si los días son consecutivos (por ejemplo lunes, martes, miércoles).
  for (i = 1; i < ordenados.length; i++) {
    if (ordenados[i] !== ordenados[i - 1] + 1) {
      seguidos = false;
    }
  }

  if (ordenados.length === 1) {
    textoDias = Horario.NOMBRES[ordenados[0]];
  } else if (seguidos && ordenados.length >= 3) {
    // Tres o más días seguidos se escriben como rango: "Lunes a viernes".
    textoDias = Horario.NOMBRES[ordenados[0]] + ' a ' + Horario.NOMBRES[ordenados[ordenados.length - 1]].toLowerCase();
  } else {
    // En otro caso se escriben todos: "Lunes, miércoles, sábado".
    textoDias = Horario.NOMBRES[ordenados[0]];
    for (i = 1; i < ordenados.length; i++) {
      textoDias = textoDias + ', ' + Horario.NOMBRES[ordenados[i]].toLowerCase();
    }
  }
  return textoDias + ', ' + abre + ' a ' + cierra;
};

// Separa un texto de horario en sus partes. Regresa null si no se entiende.
//   "Lunes a viernes, 09:00 a 17:00"  →  { dias: [0,1,2,3,4], abre: '09:00', cierra: '17:00' }
Horario.leer = function (texto) {
  var limpio;
  var posicion;
  var parteDias;
  var parteHoras;
  var horas;
  var dias = [];
  var rango;
  var primero;
  var ultimo;
  var lista;
  var numero;
  var i;

  if (typeof texto !== 'string' || texto.trim() === '') {
    return null;
  }
  limpio = texto.replace(/\s+/g, ' ').trim();
  posicion = limpio.lastIndexOf(',');
  if (posicion === -1) {
    return null;
  }
  parteDias = limpio.substring(0, posicion);
  parteHoras = limpio.substring(posicion + 1).trim();

  horas = parteHoras.split(' a ');
  if (horas.length !== 2) {
    return null;
  }

  if (parteDias.indexOf(' a ') !== -1) {
    // Rango de días: "Lunes a viernes".
    rango = parteDias.split(' a ');
    primero = Horario.numeroDeDia(rango[0]);
    ultimo = Horario.numeroDeDia(rango[1]);
    if (primero === -1 || ultimo === -1 || primero > ultimo) {
      return null;
    }
    for (i = primero; i <= ultimo; i++) {
      dias.push(i);
    }
  } else {
    // Lista de días: "Lunes, miércoles, sábado".
    lista = parteDias.split(',');
    for (i = 0; i < lista.length; i++) {
      numero = Horario.numeroDeDia(lista[i]);
      if (numero === -1) {
        return null;
      }
      dias.push(numero);
    }
  }

  return { dias: dias, abre: horas[0].trim(), cierra: horas[1].trim() };
};


// ----------------------------------------------------------------------------
// Armar el selector en la página
// ----------------------------------------------------------------------------

// Busca la caja del selector de un input oculto.
Horario.caja = function (idInput) {
  return document.getElementById(idInput + '-caja');
};

// Lee lo que está elegido en pantalla y actualiza el input oculto con el texto.
Horario.actualizar = function (idInput) {
  var oculto = document.getElementById(idInput);
  var caja = Horario.caja(idInput);
  var botones = caja.querySelectorAll('.dia-btn');
  var menuAbre = document.getElementById(idInput + '-abre');
  var menuCierra = document.getElementById(idInput + '-cierra');
  var resumen = document.getElementById(idInput + '-resumen');
  var dias = [];
  var i;
  var texto;

  for (i = 0; i < botones.length; i++) {
    if (botones[i].classList.contains('activo')) {
      dias.push(i);
    }
  }

  // Si falta algo, el input oculto queda vacío para que la validación avise.
  if (dias.length === 0 || menuAbre.value === '' || menuCierra.value === '') {
    oculto.value = '';
    resumen.textContent = 'Elige los días y las horas de atención.';
    return;
  }
  if (Horario.minutos(menuAbre.value) >= Horario.minutos(menuCierra.value)) {
    oculto.value = '';
    resumen.textContent = 'La hora de apertura debe ser anterior a la de cierre.';
    return;
  }
  texto = Horario.formato(dias, menuAbre.value, menuCierra.value);
  oculto.value = texto;
  resumen.textContent = 'Horario: ' + texto;
};

// Arma los botones y los menús para un input oculto.
Horario.montar = function (idInput) {
  var oculto = document.getElementById(idInput);
  var caja;
  var filaDias;
  var filaHoras;
  var boton;
  var i;
  var horas = Horario.listaDeHoras();

  if (!oculto || document.getElementById(idInput + '-caja')) {
    return; // no existe el input, o ya estaba armado
  }

  caja = document.createElement('div');
  caja.className = 'horario-caja';
  caja.id = idInput + '-caja';

  // --- Botones de los días ---
  filaDias = document.createElement('div');
  filaDias.className = 'horario-dias';
  filaDias.setAttribute('role', 'group');
  filaDias.setAttribute('aria-label', 'Días de atención');
  for (i = 0; i < Horario.NOMBRES.length; i++) {
    boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'dia-btn';
    boton.textContent = Horario.CORTOS[i];
    boton.setAttribute('aria-label', Horario.NOMBRES[i]);
    boton.setAttribute('aria-pressed', 'false');
    boton.addEventListener('click', function () {
      // "this" es el botón que se presionó: se prende o se apaga.
      if (this.classList.contains('activo')) {
        this.classList.remove('activo');
        this.setAttribute('aria-pressed', 'false');
      } else {
        this.classList.add('activo');
        this.setAttribute('aria-pressed', 'true');
      }
      Horario.actualizar(idInput);
    });
    filaDias.appendChild(boton);
  }
  caja.appendChild(filaDias);

  // --- Menús de hora ---
  filaHoras = document.createElement('div');
  filaHoras.className = 'horario-horas';
  filaHoras.appendChild(Horario.crearMenu(idInput + '-abre', 'Abre', horas, idInput));
  filaHoras.appendChild(Horario.crearMenu(idInput + '-cierra', 'Cierra', horas, idInput));
  caja.appendChild(filaHoras);

  // --- Resumen ---
  var resumen = document.createElement('p');
  resumen.className = 'horario-resumen';
  resumen.id = idInput + '-resumen';
  resumen.setAttribute('aria-live', 'polite');
  resumen.textContent = 'Elige los días y las horas de atención.';
  caja.appendChild(resumen);

  // La caja se coloca justo después del input oculto.
  oculto.parentNode.insertBefore(caja, oculto.nextSibling);

  // Si el input ya traía un valor, se muestra en los botones.
  if (oculto.value !== '') {
    Horario.cargar(idInput, oculto.value);
  }
};

// Crea un menú desplegable de horas con su etiqueta.
Horario.crearMenu = function (idMenu, titulo, horas, idInput) {
  var contenedor = document.createElement('div');
  var etiqueta = document.createElement('label');
  var menu = document.createElement('select');
  var opcion;
  var i;

  etiqueta.setAttribute('for', idMenu);
  etiqueta.textContent = titulo;

  menu.id = idMenu;
  opcion = document.createElement('option');
  opcion.value = '';
  opcion.textContent = 'Selecciona';
  menu.appendChild(opcion);
  for (i = 0; i < horas.length; i++) {
    opcion = document.createElement('option');
    opcion.value = horas[i];
    opcion.textContent = horas[i];
    menu.appendChild(opcion);
  }
  menu.addEventListener('change', function () {
    Horario.actualizar(idInput);
  });

  contenedor.appendChild(etiqueta);
  contenedor.appendChild(menu);
  return contenedor;
};

// Pone un horario guardado (texto) en los botones y menús.
Horario.cargar = function (idInput, texto) {
  var datos = Horario.leer(texto);
  var caja = Horario.caja(idInput);
  var botones;
  var i;
  var j;
  var esta;

  if (!caja) {
    Horario.montar(idInput);
    caja = Horario.caja(idInput);
  }
  Horario.limpiar(idInput);
  if (datos === null) {
    return;
  }
  botones = caja.querySelectorAll('.dia-btn');
  for (i = 0; i < botones.length; i++) {
    esta = false;
    for (j = 0; j < datos.dias.length; j++) {
      if (datos.dias[j] === i) {
        esta = true;
      }
    }
    if (esta) {
      botones[i].classList.add('activo');
      botones[i].setAttribute('aria-pressed', 'true');
    }
  }
  document.getElementById(idInput + '-abre').value = datos.abre;
  document.getElementById(idInput + '-cierra').value = datos.cierra;
  Horario.actualizar(idInput);
};

// Deja el selector sin nada elegido.
Horario.limpiar = function (idInput) {
  var caja = Horario.caja(idInput);
  var botones;
  var i;

  if (!caja) {
    return;
  }
  botones = caja.querySelectorAll('.dia-btn');
  for (i = 0; i < botones.length; i++) {
    botones[i].classList.remove('activo');
    botones[i].setAttribute('aria-pressed', 'false');
  }
  document.getElementById(idInput + '-abre').value = '';
  document.getElementById(idInput + '-cierra').value = '';
  Horario.actualizar(idInput);
};

// Regresa el mensaje de error del horario ('' si está bien).
// Usa las mismas reglas que el servidor (Validar.horario en validaciones.js).
Horario.mensaje = function (idInput, obligatorio) {
  var oculto = document.getElementById(idInput);
  var caja = Horario.caja(idInput);
  var botones;
  var hayDia = false;
  var i;
  var menuAbre;
  var menuCierra;

  if (!oculto || !caja) {
    return '';
  }
  botones = caja.querySelectorAll('.dia-btn');
  for (i = 0; i < botones.length; i++) {
    if (botones[i].classList.contains('activo')) {
      hayDia = true;
    }
  }
  menuAbre = document.getElementById(idInput + '-abre');
  menuCierra = document.getElementById(idInput + '-cierra');

  // Si no se eligió nada y el horario no es obligatorio, está bien.
  if (!hayDia && menuAbre.value === '' && menuCierra.value === '' && obligatorio !== true) {
    return '';
  }
  if (!hayDia) {
    return 'Elige al menos un día de atención.';
  }
  if (menuAbre.value === '') {
    return 'Elige la hora de apertura.';
  }
  if (menuCierra.value === '') {
    return 'Elige la hora de cierre.';
  }
  if (Horario.minutos(menuAbre.value) >= Horario.minutos(menuCierra.value)) {
    return 'La hora de apertura debe ser anterior a la de cierre.';
  }
  if (typeof Validar !== 'undefined') {
    return Validar.horario(oculto.value, obligatorio);
  }
  return '';
};


// ----------------------------------------------------------------------------
// Arranque: arma el selector en todos los inputs con data-horario
// ----------------------------------------------------------------------------
Horario.montarTodos = function () {
  var inputs = document.querySelectorAll('input[data-horario]');
  var i;
  for (i = 0; i < inputs.length; i++) {
    Horario.montar(inputs[i].id);
  }
};

if (typeof document !== 'undefined') {
  Horario.montarTodos();
}

// Para poder probarlo con Node.js.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Horario;
}
