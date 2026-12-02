// ayudas.js
// Funciones pequeñas que usan varias páginas: crear elementos, dar formato a fechas y dinero,
// pestañas, ventanas (dialog) y mensajes de agradecimiento.
var Ayudas = {};

// Crea un elemento HTML. El texto se escribe con textContent, que NUNCA interpreta código HTML:
// así, aunque alguien guarde "<script>" en su nombre, en la página se ve como texto simple.
//   Ayudas.crear('p', 'meta', 'Hola')  ->  <p class="meta">Hola</p>
Ayudas.crear = function (etiqueta, clase, texto) {
  var elemento = document.createElement(etiqueta);
  if (clase) {
    elemento.className = clase;
  }
  if (texto !== undefined && texto !== null) {
    elemento.textContent = texto;
  }
  return elemento;
};

// Atajo para buscar un elemento por su id.
Ayudas.id = function (id) {
  return document.getElementById(id);
};

// Borra todo lo que hay dentro de un elemento.
Ayudas.vaciar = function (elemento) {
  while (elemento.firstChild) {
    elemento.removeChild(elemento.firstChild);
  }
};

// Menú del celular (botón "Menú").
Ayudas.activarMenu = function () {
  var boton = document.querySelector('.menu-btn');
  var menu = document.getElementById('menu');
  if (!boton || !menu) {
    return;
  }
  boton.addEventListener('click', function () {
    var abierto = menu.classList.toggle('abierto');
    boton.setAttribute('aria-expanded', abierto);
  });
};

// ---------- Formatos ----------
var MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
var MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
Ayudas.MESES_LARGOS = MESES_LARGOS;

// "2026-12-05" -> "5 dic 2026"
Ayudas.fecha = function (texto) {
  var partes = String(texto || '').substring(0, 10).split('-');
  if (partes.length !== 3) {
    return '—';
  }
  return parseInt(partes[2], 10) + ' ' + MESES_CORTOS[parseInt(partes[1], 10) - 1] + ' ' + partes[0];
};

// "10:30:00" -> "10:30"
Ayudas.hora = function (texto) {
  return String(texto || '').substring(0, 5);
};

// 1500 -> "$1,500.00"
Ayudas.dinero = function (numero) {
  return '$' + Number(numero).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// La fecha de hoy como "AAAA-MM-DD" (hora de la computadora).
Ayudas.hoy = function (sumarDias) {
  var d = new Date();
  d.setDate(d.getDate() + (sumarDias || 0));
  var mes = String(d.getMonth() + 1);
  var dia = String(d.getDate());
  if (mes.length < 2) { mes = '0' + mes; }
  if (dia.length < 2) { dia = '0' + dia; }
  return d.getFullYear() + '-' + mes + '-' + dia;
};

// "Ana María Pérez" -> "AM"
Ayudas.iniciales = function (nombre) {
  var palabras = String(nombre || '').trim().split(/\s+/);
  var texto = '';
  for (var i = 0; i < palabras.length && texto.length < 2; i++) {
    if (palabras[i] !== '') {
      texto = texto + palabras[i].charAt(0).toUpperCase();
    }
  }
  return texto || '?';
};

// Solo se aceptan enlaces que empiecen con http:// o https:// (nunca "javascript:...").
Ayudas.enlaceSeguro = function (direccion) {
  if (/^https?:\/\//i.test(direccion)) {
    return direccion;
  }
  return '';
};

// Dirección para mostrar un archivo guardado en la base de datos.
Ayudas.urlArchivo = function (id) {
  return '/api/archivos/' + id;
};

// ---------- Pestañas ----------
// Los botones con data-tab="p-algo" muestran el panel con ese id y esconden los demás.
//   alAbrir(idPanel): función opcional que se llama al abrir una pestaña.
Ayudas.activarTabs = function (alAbrir) {
  var botones = document.querySelectorAll('[data-tab]');
  var paneles = document.querySelectorAll('.panel');

  function abrir(idPanel) {
    var i;
    for (i = 0; i < botones.length; i++) {
      var activo = (botones[i].getAttribute('data-tab') === idPanel);
      botones[i].classList.toggle('activo', activo);
      botones[i].setAttribute('aria-selected', activo);
    }
    for (i = 0; i < paneles.length; i++) {
      paneles[i].hidden = (paneles[i].id !== idPanel);
    }
    if (alAbrir) {
      alAbrir(idPanel);
    }
  }

  for (var i = 0; i < botones.length; i++) {
    botones[i].addEventListener('click', function (evento) {
      abrir(evento.currentTarget.getAttribute('data-tab'));
    });
  }
};

// ---------- Ventanas ----------
// Funciones que se ejecutan justo antes de abrir una ventana: Ayudas.alAbrir['d-perfil'] = function () {...}
Ayudas.alAbrir = {};

Ayudas.abrir = function (idVentana) {
  if (Ayudas.alAbrir[idVentana]) {
    Ayudas.alAbrir[idVentana]();
  }
  document.getElementById(idVentana).showModal();
};

Ayudas.cerrar = function (idVentana) {
  document.getElementById(idVentana).close();
};

// Botones con data-dlg abren una ventana; botones con data-cerrar la cierran; clic en el fondo también.
Ayudas.activarVentanas = function () {
  var abridores = document.querySelectorAll('[data-dlg]');
  var i;
  for (i = 0; i < abridores.length; i++) {
    abridores[i].addEventListener('click', function (evento) {
      Ayudas.abrir(evento.currentTarget.getAttribute('data-dlg'));
    });
  }

  var cerradores = document.querySelectorAll('[data-cerrar]');
  for (i = 0; i < cerradores.length; i++) {
    cerradores[i].addEventListener('click', function (evento) {
      evento.currentTarget.closest('dialog').close();
    });
  }

  var ventanas = document.querySelectorAll('dialog');
  for (i = 0; i < ventanas.length; i++) {
    ventanas[i].addEventListener('click', function (evento) {
      if (evento.target === evento.currentTarget) {
        evento.currentTarget.close();
      }
    });
  }
};

// Muestra un mensaje breve (el cuadro con id="gracias") durante 4 segundos.
Ayudas.mensajeTemporal = function (texto) {
  var caja = document.getElementById('gracias');
  if (!caja) {
    return;
  }
  caja.textContent = texto;
  caja.hidden = false;
  setTimeout(function () {
    caja.hidden = true;
  }, 4000);
};

// Muestra un mensaje de error o de aviso en la franja principal de la página (id="aviso").
Ayudas.aviso = function (texto) {
  var caja = document.getElementById('aviso');
  if (!caja) {
    return;
  }
  caja.textContent = texto || '';
  caja.hidden = !texto;
};

// Cambia el estado de un botón mientras se espera la respuesta del servidor.
Ayudas.ocupado = function (boton, ocupado) {
  boton.disabled = ocupado;
};

// Revisa todos los campos de una lista [{ campo, revisar }] y muestra los errores.
// Devuelve true si todos están bien; si no, pone el cursor en el primer campo con error.
Ayudas.revisarCampos = function (lista) {
  var todoBien = true;
  var primero = null;
  for (var i = 0; i < lista.length; i++) {
    if (!Validar.probarCampo(lista[i].campo, lista[i].revisar)) {
      todoBien = false;
      if (primero === null) {
        primero = lista[i].campo;
      }
    }
  }
  if (primero !== null) {
    primero.focus();
  }
  return todoBien;
};

// Conecta cada campo de la lista para que se revise al escribir.
Ayudas.vigilarCampos = function (lista) {
  for (var i = 0; i < lista.length; i++) {
    Validar.vigilar(lista[i].campo, lista[i].revisar);
  }
};
