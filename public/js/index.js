// index.js
// Página de inicio: menú, ventanas (inicio de sesión, registro de donante y de centro),
// formulario de contacto, categorías y animaciones.
// Los formularios se validan aquí (con validaciones.js) y otra vez en el servidor.

// ----------------------------------------------------------------------------
// 1. Menú del celular
// ----------------------------------------------------------------------------
var botonMenu = document.querySelector('.menu-btn');
var menu = document.getElementById('menu');

botonMenu.addEventListener('click', function () {
  var abierto = menu.classList.toggle('abierto');
  botonMenu.setAttribute('aria-expanded', abierto);
});

// Al elegir una opción del menú, el menú se cierra.
menu.addEventListener('click', function (evento) {
  if (evento.target.tagName === 'A') {
    menu.classList.remove('abierto');
    botonMenu.setAttribute('aria-expanded', 'false');
  }
});

// ----------------------------------------------------------------------------
// 2. Ventanas (dialog)
// ----------------------------------------------------------------------------
var ventanaLogin = document.getElementById('login');
var ventanaRegistro = document.getElementById('registro');
var ventanaCentro = document.getElementById('registro-centro');
var formCentro = document.getElementById('form-centro');
var centroOk = document.getElementById('centro-ok');

// Conecta todos los elementos que tengan un atributo (por ejemplo data-abrir-login) con una acción.
function alHacerClic(atributo, accion) {
  var elementos = document.querySelectorAll('[' + atributo + ']');
  for (var i = 0; i < elementos.length; i++) {
    elementos[i].addEventListener('click', accion);
  }
}

// Si ya hay sesión, "Iniciar sesión" lleva al panel en lugar de abrir la ventana.
alHacerClic('data-abrir-login', function () {
  if (Sesion.usuario !== null) {
    location.href = Sesion.paginaDe(Sesion.usuario.rol);
    return;
  }
  ventanaLogin.showModal();
});
alHacerClic('data-cerrar-login', function () { ventanaLogin.close(); });
alHacerClic('data-abrir-registro', function () { ventanaRegistro.showModal(); });
alHacerClic('data-cerrar-registro', function () { ventanaRegistro.close(); });
alHacerClic('data-abrir-registro-centro', function () { ventanaCentro.showModal(); });
alHacerClic('data-cerrar-centro', function () { ventanaCentro.close(); });

// Clic en el fondo oscuro cierra la ventana.
var ventanas = [ventanaLogin, ventanaRegistro, ventanaCentro];
for (var v = 0; v < ventanas.length; v++) {
  ventanas[v].addEventListener('click', function (evento) {
    if (evento.target === evento.currentTarget) {
      evento.currentTarget.close();
    }
  });
}

// Enlaces dentro de la ventana de inicio de sesión.
document.getElementById('abrir-registro').addEventListener('click', function (evento) {
  evento.preventDefault();
  ventanaLogin.close();
  ventanaRegistro.showModal();
});
document.getElementById('abrir-registro-centro').addEventListener('click', function (evento) {
  evento.preventDefault();
  ventanaLogin.close();
  ventanaCentro.showModal();
});

// Al cerrar la ventana del centro se limpia el formulario.
ventanaCentro.addEventListener('close', function () {
  formCentro.reset();
  Horario.limpiar('rc-horario');
  Validar.limpiarErrores(formCentro);
  Sesion.aviso(formCentro, '');
  formCentro.hidden = false;
  centroOk.hidden = true;
});
ventanaRegistro.addEventListener('close', function () {
  var formulario = document.getElementById('form-registro');
  formulario.reset();
  Validar.limpiarErrores(formulario);
  Sesion.aviso(formulario, '');
});

// ----------------------------------------------------------------------------
// 3. ¿Ya hay una sesión abierta?
// ----------------------------------------------------------------------------
Sesion.consultar(function (usuario) {
  if (usuario === null) {
    return;
  }
  // Los botones "Iniciar sesión" de la barra pasan a decir "Mi panel".
  var botones = document.querySelectorAll('.nav-acciones [data-abrir-login]');
  for (var i = 0; i < botones.length; i++) {
    botones[i].textContent = 'Mi panel';
  }
});

// ----------------------------------------------------------------------------
// 4. Catálogos (los tipos de centro vienen de la base de datos)
// ----------------------------------------------------------------------------
var selectTipo = document.getElementById('rc-tipo');

Catalogos.cargar(function (error) {
  if (error) {
    selectTipo.innerHTML = '';
    selectTipo.appendChild(Catalogos.crearOpcion('', 'No se pudieron cargar los tipos'));
    return;
  }
  Catalogos.llenarTiposCentro(selectTipo);
});

// ----------------------------------------------------------------------------
// 5. Inicio de sesión
// ----------------------------------------------------------------------------
var formLogin = document.getElementById('form-login');
var campoLoginCorreo = formLogin.querySelector('[name=correo]');
var campoLoginClave = formLogin.querySelector('[name=password]');

function revisarLoginCorreo() { return Validar.correo(campoLoginCorreo.value); }
function revisarLoginClave() {
  if (campoLoginClave.value === '') {
    return 'Contraseña: es obligatoria.';
  }
  return '';
}
Validar.vigilar(campoLoginCorreo, revisarLoginCorreo);
Validar.vigilar(campoLoginClave, revisarLoginClave);

formLogin.addEventListener('submit', function (evento) {
  evento.preventDefault();
  var boton = formLogin.querySelector('button[type=submit]');
  Sesion.aviso(formLogin, '');

  var bien1 = Validar.probarCampo(campoLoginCorreo, revisarLoginCorreo);
  var bien2 = Validar.probarCampo(campoLoginClave, revisarLoginClave);
  if (!bien1 || !bien2) {
    return;
  }

  boton.disabled = true;
  Sesion.pedir('POST', '/api/login', {
    correo: campoLoginCorreo.value,
    password: campoLoginClave.value,
    rol: formLogin.rol.value
  }, function (error, datos) {
    boton.disabled = false;
    if (error) {
      Sesion.aviso(formLogin, error);
      return;
    }
    location.href = Sesion.paginaDe(datos.rol);
  });
});

// ----------------------------------------------------------------------------
// 6. Registro de donante
// ----------------------------------------------------------------------------
var formRegistro = document.getElementById('form-registro');

// Cada campo se revisa con la función de validaciones.js que le corresponde.
var camposDonante = [
  { campo: document.getElementById('r-nombre'), revisar: function () { return Validar.nombrePersona(document.getElementById('r-nombre').value, 'Nombre', 80); } },
  { campo: document.getElementById('r-ap'), revisar: function () { return Validar.nombrePersona(document.getElementById('r-ap').value, 'Apellido paterno', 80); } },
  { campo: document.getElementById('r-am'), revisar: function () { return Validar.nombrePersona(document.getElementById('r-am').value, 'Apellido materno', 80); } },
  { campo: document.getElementById('r-fecha'), revisar: function () { return Validar.fechaNacimiento(document.getElementById('r-fecha').value); } },
  { campo: document.getElementById('r-correo'), revisar: function () { return Validar.correo(document.getElementById('r-correo').value); } },
  { campo: document.getElementById('r-ubic'), revisar: function () { return Validar.ubicacion(document.getElementById('r-ubic').value, 'Ubicación', 150); } },
  { campo: document.getElementById('r-tel'), revisar: function () { return Validar.telefono(document.getElementById('r-tel').value, false); } },
  { campo: document.getElementById('r-pass'), revisar: function () { return Validar.contrasena(document.getElementById('r-pass').value); } },
  { campo: document.getElementById('r-pass2'), revisar: function () { return Validar.confirmacion(document.getElementById('r-pass').value, document.getElementById('r-pass2').value); } }
];

// Revisa la foto opcional: tipo, tamaño y los primeros bytes del archivo.
var campoFoto = document.getElementById('r-foto');
var mensajeFoto = '';
campoFoto.addEventListener('change', function () {
  Validar.revisarArchivo(campoFoto.files[0], Validar.TIPOS_IMAGEN, false, function (mensaje) {
    mensajeFoto = mensaje;
    Validar.mostrarError(campoFoto, mensaje);
  });
});

for (var a = 0; a < camposDonante.length; a++) {
  Validar.vigilar(camposDonante[a].campo, camposDonante[a].revisar);
}
// Si cambia la contraseña también se vuelve a revisar la confirmación.
document.getElementById('r-pass').addEventListener('input', function () {
  Validar.probarCampo(camposDonante[8].campo, camposDonante[8].revisar);
});

formRegistro.addEventListener('submit', function (evento) {
  evento.preventDefault();
  var boton = formRegistro.querySelector('button[type=submit]');
  Sesion.aviso(formRegistro, '');

  // Se revisan TODOS los campos (no solo hasta el primer error) para mostrar todos los avisos.
  var todoBien = true;
  var primerError = null;
  for (var i = 0; i < camposDonante.length; i++) {
    if (!Validar.probarCampo(camposDonante[i].campo, camposDonante[i].revisar)) {
      todoBien = false;
      if (primerError === null) {
        primerError = camposDonante[i].campo;
      }
    }
  }
  if (mensajeFoto !== '') {
    todoBien = false;
  }
  if (!todoBien) {
    if (primerError !== null) {
      primerError.focus();
    }
    return;
  }

  boton.disabled = true;
  Sesion.pedir('POST', '/api/registro/donante', {
    nombre: document.getElementById('r-nombre').value,
    apellido_paterno: document.getElementById('r-ap').value,
    apellido_materno: document.getElementById('r-am').value,
    fecha_nacimiento: document.getElementById('r-fecha').value,
    correo: document.getElementById('r-correo').value,
    ubicacion: document.getElementById('r-ubic').value,
    telefono: document.getElementById('r-tel').value,
    password: document.getElementById('r-pass').value,
    password2: document.getElementById('r-pass2').value
  }, function (error) {
    if (error) {
      boton.disabled = false;
      Sesion.aviso(formRegistro, error);
      return;
    }
    // La cuenta ya existe y la sesión está abierta. Ahora se sube la foto (si eligió una).
    // Si la foto falla no se pierde la cuenta: se puede agregar después desde el perfil.
    Sesion.subirArchivo('foto_donante', campoFoto.files[0], function () {
      location.href = 'donante.html';
    });
  });
});

// ----------------------------------------------------------------------------
// 7. Registro de centro
// ----------------------------------------------------------------------------
function valorDe(id) {
  return document.getElementById(id).value;
}

var camposCentro = [
  { campo: document.getElementById('rc-nombre'), revisar: function () { return Validar.nombreEstablecimiento(valorDe('rc-nombre')); } },
  { campo: document.getElementById('rc-tipo'), revisar: function () { return Validar.idNumerico(valorDe('rc-tipo'), 'Tipo de centro'); } },
  { campo: document.getElementById('rc-ubic'), revisar: function () { return Validar.ubicacion(valorDe('rc-ubic'), 'Ubicación', 255); } },
  { campo: document.getElementById('rc-desc'), revisar: function () { return Validar.textoLibre(valorDe('rc-desc'), { etiqueta: 'Descripción', maximo: 500, obligatorio: false, maxPalabras: 500 }); } },
  { campo: document.getElementById('rc-resp'), revisar: function () { return Validar.nombrePersona(valorDe('rc-resp'), 'Responsable', 120); } },
  { campo: document.getElementById('rc-tel'), revisar: function () { return Validar.telefono(valorDe('rc-tel'), true); } },
  { campo: document.getElementById('rc-correo'), revisar: function () { return Validar.correo(valorDe('rc-correo')); } },
  { campo: document.getElementById('rc-banco'), revisar: function () { return revisarBanco('banco'); } },
  { campo: document.getElementById('rc-titular'), revisar: function () { return revisarBanco('titular'); } },
  { campo: document.getElementById('rc-clabe'), revisar: function () { return revisarBanco('clabe'); } },
  { campo: document.getElementById('rc-pass'), revisar: function () { return Validar.contrasena(valorDe('rc-pass')); } },
  { campo: document.getElementById('rc-pass2'), revisar: function () { return Validar.confirmacion(valorDe('rc-pass'), valorDe('rc-pass2')); } }
];

// Banco, titular y CLABE: o los tres vacíos, o los tres llenos.
function revisarBanco(cual) {
  var banco = valorDe('rc-banco').trim();
  var titular = valorDe('rc-titular').trim();
  var clabe = valorDe('rc-clabe').trim();
  var llenos = 0;
  if (banco !== '') { llenos = llenos + 1; }
  if (titular !== '') { llenos = llenos + 1; }
  if (clabe !== '') { llenos = llenos + 1; }

  if (llenos === 0) {
    return '';
  }
  if (llenos < 3) {
    if (cual === 'banco' && banco === '') { return 'Banco: llena banco, titular y CLABE, o deja los tres vacíos.'; }
    if (cual === 'titular' && titular === '') { return 'Titular: llena banco, titular y CLABE, o deja los tres vacíos.'; }
    if (cual === 'clabe' && clabe === '') { return 'CLABE: llena banco, titular y CLABE, o deja los tres vacíos.'; }
    return '';
  }
  if (cual === 'banco') { return Validar.nombreCorto(banco, 'Banco', 60, true); }
  if (cual === 'titular') { return Validar.nombreCorto(titular, 'Titular', 120, true); }
  return Validar.clabe(clabe, true);
}

for (var b = 0; b < camposCentro.length; b++) {
  Validar.vigilar(camposCentro[b].campo, camposCentro[b].revisar);
}
document.getElementById('rc-pass').addEventListener('input', function () {
  Validar.probarCampo(camposCentro[11].campo, camposCentro[11].revisar);
});
// Al escribir en un dato de banco se vuelven a revisar los otros dos.
var idsBanco = ['rc-banco', 'rc-titular', 'rc-clabe'];
for (var k = 0; k < idsBanco.length; k++) {
  document.getElementById(idsBanco[k]).addEventListener('input', function () {
    for (var j = 7; j <= 9; j++) {
      Validar.probarCampo(camposCentro[j].campo, camposCentro[j].revisar);
    }
  });
}

// Archivos del centro: logo (opcional), comprobante de domicilio e identificación (obligatorios).
var archivosCentro = [
  { campo: document.getElementById('rc-logo'), tipos: Validar.TIPOS_IMAGEN, obligatorio: false, mensaje: '' },
  { campo: document.getElementById('rc-domicilio'), tipos: Validar.TIPOS_DOCUMENTO, obligatorio: true, mensaje: '' },
  { campo: document.getElementById('rc-ine'), tipos: Validar.TIPOS_DOCUMENTO, obligatorio: true, mensaje: '' }
];

function vigilarArchivo(indice) {
  var datos = archivosCentro[indice];
  datos.campo.addEventListener('change', function () {
    Validar.revisarArchivo(datos.campo.files[0], datos.tipos, datos.obligatorio, function (mensaje) {
      datos.mensaje = mensaje;
      Validar.mostrarError(datos.campo, mensaje);
    });
  });
}
for (var f = 0; f < archivosCentro.length; f++) {
  vigilarArchivo(f);
}

// Sube los tres archivos uno después de otro. alTerminar(error)
function subirArchivosCentro(alTerminar) {
  var lista = [
    { proposito: 'comprobante_domicilio', archivo: document.getElementById('rc-domicilio').files[0] },
    { proposito: 'identificacion', archivo: document.getElementById('rc-ine').files[0] },
    { proposito: 'logo_centro', archivo: document.getElementById('rc-logo').files[0] }
  ];
  var posicion = 0;

  function siguiente() {
    if (posicion >= lista.length) {
      alTerminar(null);
      return;
    }
    var actual = lista[posicion];
    posicion = posicion + 1;
    Sesion.subirArchivo(actual.proposito, actual.archivo, function (error) {
      if (error) {
        alTerminar(error);
        return;
      }
      siguiente();
    });
  }
  siguiente();
}

formCentro.addEventListener('submit', function (evento) {
  evento.preventDefault();
  var boton = formCentro.querySelector('button[type=submit]');
  Sesion.aviso(formCentro, '');

  var todoBien = true;
  var primerError = null;

  for (var i = 0; i < camposCentro.length; i++) {
    if (!Validar.probarCampo(camposCentro[i].campo, camposCentro[i].revisar)) {
      todoBien = false;
      if (primerError === null) {
        primerError = camposCentro[i].campo;
      }
    }
  }

  // El horario se revisa aparte porque su campo está oculto (lo arman los botones).
  var mensajeHorario = Horario.mensaje('rc-horario', true);
  if (mensajeHorario !== '') {
    todoBien = false;
    Sesion.aviso(formCentro, mensajeHorario);
  }

  // Los archivos: se vuelve a revisar que los obligatorios existan.
  for (var j = 0; j < archivosCentro.length; j++) {
    var dato = archivosCentro[j];
    var falta = '';
    if (dato.obligatorio && !dato.campo.files[0]) {
      falta = 'Debes elegir un archivo.';
      Validar.mostrarError(dato.campo, falta);
    }
    if (falta !== '' || dato.mensaje !== '') {
      todoBien = false;
    }
  }

  if (!todoBien) {
    if (primerError !== null) {
      primerError.focus();
    }
    return;
  }

  boton.disabled = true;
  Sesion.pedir('POST', '/api/registro/centro', {
    establecimiento: valorDe('rc-nombre'),
    tipo_id: valorDe('rc-tipo'),
    horario: valorDe('rc-horario'),
    ubicacion: valorDe('rc-ubic'),
    descripcion: valorDe('rc-desc'),
    responsable: valorDe('rc-resp'),
    telefono: valorDe('rc-tel'),
    correo: valorDe('rc-correo'),
    banco: valorDe('rc-banco'),
    titular: valorDe('rc-titular'),
    clabe: valorDe('rc-clabe'),
    password: valorDe('rc-pass'),
    password2: valorDe('rc-pass2')
  }, function (error) {
    if (error) {
      boton.disabled = false;
      Sesion.aviso(formCentro, error);
      return;
    }

    // La cuenta ya existe. Se suben los documentos y se cierra la sesión (el centro entra
    // hasta que su cuenta sea verificada).
    subirArchivosCentro(function (errorArchivos) {
      Sesion.pedir('POST', '/api/logout', {}, function () {
        boton.disabled = false;
        if (errorArchivos) {
          Sesion.aviso(formCentro, 'Tu cuenta se creó, pero un archivo no se pudo subir: ' + errorArchivos + ' Inicia sesión para volver a subirlo.');
          return;
        }
        formCentro.hidden = true;
        centroOk.hidden = false;
      });
    });
  });
});

// ----------------------------------------------------------------------------
// 8. Formulario de contacto
// ----------------------------------------------------------------------------
var formContacto = document.getElementById('form-contacto');

var camposContacto = [
  { campo: document.getElementById('c-nombre'), revisar: function () { return Validar.nombrePersona(valorDe('c-nombre'), 'Nombre', 100); } },
  { campo: document.getElementById('c-correo'), revisar: function () { return Validar.correo(valorDe('c-correo')); } },
  { campo: document.getElementById('c-mensaje'), revisar: function () { return Validar.textoLibre(valorDe('c-mensaje'), { etiqueta: 'Mensaje', minimo: 10, maximo: 1000, obligatorio: true }); } }
];
for (var c = 0; c < camposContacto.length; c++) {
  Validar.vigilar(camposContacto[c].campo, camposContacto[c].revisar);
}

formContacto.addEventListener('submit', function (evento) {
  evento.preventDefault();
  var boton = formContacto.querySelector('button[type=submit]');
  Sesion.aviso(formContacto, '');

  var todoBien = true;
  for (var i = 0; i < camposContacto.length; i++) {
    if (!Validar.probarCampo(camposContacto[i].campo, camposContacto[i].revisar)) {
      todoBien = false;
    }
  }
  if (!todoBien) {
    return;
  }

  boton.disabled = true;
  Sesion.pedir('POST', '/api/contacto', {
    nombre: valorDe('c-nombre'),
    correo: valorDe('c-correo'),
    asunto: valorDe('c-asunto'),
    mensaje: valorDe('c-mensaje')
  }, function (error) {
    boton.disabled = false;
    if (error) {
      Sesion.aviso(formContacto, error);
      return;
    }
    formContacto.reset();
    Sesion.aviso(formContacto, '¡Mensaje enviado! Gracias por escribirnos.');
  });
});

// ----------------------------------------------------------------------------
// 9. Categorías de la sección "Qué donar" (texto informativo de la página)
// ----------------------------------------------------------------------------
var CATEGORIAS_INFO = {
  'Ropa': { ejemplos: ['Camisetas', 'Pantalones', 'Sudaderas', 'Abrigos', 'Pijamas', 'Calcetines', 'Ropa interior nueva'], consejo: 'Limpia y en buen estado. La ropa interior, solo nueva.' },
  'Calzado': { ejemplos: ['Zapatillas', 'Botas', 'Sandalias', 'Zapatos escolares', 'Calzado infantil'], consejo: 'Que estén completos (el par) y sin suelas rotas.' },
  'Útiles escolares': { ejemplos: ['Cuadernos', 'Lápices', 'Colores', 'Mochilas', 'Tijeras', 'Calculadoras'], consejo: 'Nuevos o en buen estado; los cuadernos, sin hojas usadas.' },
  'Artículos para bebé': { ejemplos: ['Pañales', 'Toallitas húmedas', 'Biberones', 'Cobijas', 'Cochecitos', 'Mordedores'], consejo: 'Biberones y chupetes, solo nuevos por higiene; cunas y sillas, en buen estado y seguras.' },
  'Higiene personal': { ejemplos: ['Jabón', 'Champú', 'Pasta y cepillo dental', 'Desodorante', 'Higiene femenina', 'Cortaúñas'], consejo: 'Productos sellados y sin abrir.' },
  'Limpieza': { ejemplos: ['Detergente', 'Suavizante', 'Cloro', 'Escobas y mopas', 'Bolsas de basura', 'Esponjas'], consejo: 'Envases cerrados y sin fugas.' },
  'Alimentos': { ejemplos: ['Arroz y legumbres', 'Pasta', 'Aceite', 'Enlatados', 'Cereales', 'Leche no perecedera'], consejo: 'No perecederos, sellados y con caducidad vigente.' },
  'Juguetes': { ejemplos: ['Peluches', 'Juegos de mesa', 'Rompecabezas', 'Bloques', 'Pelotas', 'Material didáctico'], consejo: 'Completos, limpios y sin piezas rotas.' }
};

var contenedorBotones = document.getElementById('cat-botones');
var panelCategoria = document.getElementById('cat-panel');

// Muestra los ejemplos y el consejo de una categoría.
function verCategoria(nombre) {
  var botones = contenedorBotones.querySelectorAll('button');
  for (var i = 0; i < botones.length; i++) {
    var activo = (botones[i].textContent === nombre);
    botones[i].classList.toggle('activo', activo);
    botones[i].setAttribute('aria-pressed', activo);
  }

  var info = CATEGORIAS_INFO[nombre];
  panelCategoria.innerHTML = '';

  var titulo = document.createElement('h3');
  titulo.textContent = nombre;

  var lista = document.createElement('ul');
  lista.className = 'pills';
  for (var j = 0; j < info.ejemplos.length; j++) {
    var elemento = document.createElement('li');
    elemento.textContent = info.ejemplos[j];
    lista.appendChild(elemento);
  }

  var consejo = document.createElement('p');
  consejo.className = 'relleno';
  consejo.textContent = 'Consejo: ' + info.consejo;

  panelCategoria.appendChild(titulo);
  panelCategoria.appendChild(lista);
  panelCategoria.appendChild(consejo);
}

function crearBotonCategoria(nombre) {
  var boton = document.createElement('button');
  boton.type = 'button';
  boton.textContent = nombre;
  boton.addEventListener('click', function () { verCategoria(nombre); });
  contenedorBotones.appendChild(boton);
}
for (var nombreCategoria in CATEGORIAS_INFO) {
  crearBotonCategoria(nombreCategoria);
}
verCategoria('Ropa');

// ----------------------------------------------------------------------------
// 10. "Cómo funciona": cambiar entre donante y centro
// ----------------------------------------------------------------------------
var botonesFlujo = document.querySelectorAll('[data-flujo]');

function conectarFlujo(boton) {
  boton.addEventListener('click', function () {
    for (var i = 0; i < botonesFlujo.length; i++) {
      var activo = (botonesFlujo[i] === boton);
      botonesFlujo[i].classList.toggle('activo', activo);
      botonesFlujo[i].setAttribute('aria-pressed', activo);
    }
    document.getElementById('flujo-donante').hidden = (boton.dataset.flujo !== 'donante');
    document.getElementById('flujo-centro').hidden = (boton.dataset.flujo !== 'centro');
  });
}
for (var q = 0; q < botonesFlujo.length; q++) {
  conectarFlujo(botonesFlujo[q]);
}

// ----------------------------------------------------------------------------
// 11. Animaciones: aparecer al hacer scroll y contar números
// ----------------------------------------------------------------------------
var numeros = document.querySelectorAll('[data-n]');
var sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Hace que un número cuente desde 0 hasta su meta en 1.2 segundos.
function contarHasta(elemento) {
  var meta = Number(elemento.dataset.n);
  var inicio = null;

  function paso(tiempo) {
    if (inicio === null) {
      inicio = tiempo;
    }
    var avance = Math.min((tiempo - inicio) / 1200, 1);
    var suavizado = 1 - Math.pow(1 - avance, 3);
    elemento.textContent = Math.round(meta * suavizado);
    if (avance < 1) {
      requestAnimationFrame(paso);
    }
  }
  requestAnimationFrame(paso);
}

if (!sinMovimiento && 'IntersectionObserver' in window) {
  var observador = new IntersectionObserver(function (entradas) {
    for (var i = 0; i < entradas.length; i++) {
      if (!entradas[i].isIntersecting) {
        continue;
      }
      entradas[i].target.classList.add('visto');
      if (entradas[i].target.dataset.n) {
        contarHasta(entradas[i].target);
      }
      observador.unobserve(entradas[i].target);
    }
  }, { threshold: 0.15 });

  var bloques = document.querySelectorAll('main section:not(.hero) .contenedor > *');
  for (var m = 0; m < bloques.length; m++) {
    bloques[m].classList.add('reveal');
    observador.observe(bloques[m]);
  }
  for (var n = 0; n < numeros.length; n++) {
    observador.observe(numeros[n]);
  }
} else {
  for (var p = 0; p < numeros.length; p++) {
    numeros[p].textContent = numeros[p].dataset.n;
  }
}
