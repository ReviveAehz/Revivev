// centro.js
// Panel del centro de acopio (centro.html).
// Pestañas: Bandeja de usuarios, Transferencias, Motivar a usuarios, Mi establecimiento.

var ESTADOS_ART = { pendiente: 'Pendiente', listo_para_entregar: 'Listo para entregar', entregado: 'Entregado' };
var ESTADOS_DINERO = { por_confirmar: 'Por confirmar', confirmada: 'Confirmada', no_encontrada: 'No encontrada' };
var REDES = ['telefono', 'correo', 'facebook', 'instagram', 'tiktok', 'x', 'web'];
var ID_CAMPO_RED = { telefono: 'e-tel', correo: 'e-correo', facebook: 'e-fb', instagram: 'e-ig', tiktok: 'e-tk', x: 'e-x', web: 'e-web' };
var ROTULO_RED = { telefono: 'Teléfono', correo: 'Correo', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', x: 'X', web: 'Página web' };

var perfil = null;          // respuesta de GET /api/centro/perfil
var donantes = [];          // bandeja
var transferencias = [];
var reportes = [];
var donanteAbierto = null;  // donante cuyo detalle está en pantalla
var archivosGaleria = [];   // imágenes nuevas elegidas en la ventana de edición
var archivosMotivar = [];   // fotos elegidas para el mensaje de motivación

Ayudas.activarVentanas();
Ayudas.activarTabs(function () {});

Sesion.proteger('centro', function (usuario) {
  Ayudas.id('c-nombre').textContent = usuario.nombre;
  Ayudas.id('c-nombre-lat').textContent = usuario.nombre;
  Ayudas.id('c-ini').textContent = Ayudas.iniciales(usuario.nombre);

  Catalogos.cargar(function (error) {
    if (error) {
      Ayudas.aviso('No se pudieron cargar los catálogos. Recarga la página.');
      return;
    }
    // La lista "Tipo de sede" sale de la base de datos (con el id como valor).
    var lista = Ayudas.id('e-tipo');
    Ayudas.vaciar(lista);
    lista.appendChild(Catalogos.crearOpcion('', 'Selecciona una opción'));
    Catalogos.llenarTiposCentro(lista);
  });
  cargarTodo();
});

// Pide los datos al servidor.
function cargarTodo() {
  var pendientes = 4;
  function listo() {
    pendientes = pendientes - 1;
    if (pendientes === 0) {
      mostrarTodo();
    }
  }
  function pedir(url, destino) {
    Sesion.pedir('GET', url, null, function (error, datos) {
      if (error) {
        Ayudas.aviso(error);
      } else {
        destino(datos);
      }
      listo();
    });
  }
  pedir('/api/centro/perfil', function (d) { perfil = d; });
  pedir('/api/centro/bandeja', function (d) { donantes = d.donantes; });
  pedir('/api/centro/transferencias', function (d) { transferencias = d.transferencias; });
  pedir('/api/centro/reportes', function (d) { reportes = d.reportes; });
}

function mostrarTodo() {
  var v = perfil ? perfil.centro.verificacion : 'pendiente';
  var aviso = Ayudas.id('aviso-verif');
  if (v === 'aprobado') {
    aviso.hidden = true;
  } else if (v === 'rechazado') {
    aviso.textContent = 'Tu solicitud no fue aprobada. Revisa tus documentos o escríbenos desde la página de contacto.';
    aviso.hidden = false;
  } else {
    aviso.textContent = 'Tu cuenta está en revisión. Aún no apareces en la lista de centros que ven los donantes ni puedes confirmar donaciones.';
    aviso.hidden = false;
  }
  mostrarBandeja();
  mostrarTransferencias();
  mostrarMotivar();
  mostrarEstablecimiento();
  mostrarResumen();
}

function mostrarResumen() {
  var porConfirmar = 0;
  var i;
  var j;
  for (i = 0; i < donantes.length; i++) {
    for (j = 0; j < donantes[i].donaciones.length; j++) {
      if (!donantes[i].donaciones[j].folio) {
        porConfirmar = porConfirmar + 1;
      }
    }
  }
  var dinero = 0;
  for (i = 0; i < transferencias.length; i++) {
    if (transferencias[i].estado === 'por_confirmar') {
      dinero = dinero + 1;
    }
  }
  Ayudas.id('s-art').textContent = porConfirmar;
  Ayudas.id('s-din').textContent = dinero;
  Ayudas.id('s-don').textContent = donantes.length;
}

// ----------------------------------------------------------------------------
// Bandeja de usuarios
// ----------------------------------------------------------------------------
function nombreCompleto(d) {
  return d.nombre + ' ' + d.apellido_paterno + (d.apellido_materno ? ' ' + d.apellido_materno : '');
}

function mostrarBandeja() {
  var contenedor = Ayudas.id('ban-lista');
  var texto = Validar.limpiar(Ayudas.id('ban-buscar').value).toLowerCase();
  var visibles = 0;
  Ayudas.vaciar(contenedor);

  for (var i = 0; i < donantes.length; i++) {
    var d = donantes[i];
    if (texto !== '' && nombreCompleto(d).toLowerCase().indexOf(texto) === -1) {
      continue;
    }
    visibles = visibles + 1;
    contenedor.appendChild(crearTarjetaDonante(d));
  }
  var vacio = Ayudas.id('ban-vacio');
  if (donantes.length === 0) {
    vacio.textContent = 'Aún no hay donantes en tu bandeja.';
    vacio.hidden = false;
  } else if (visibles === 0) {
    vacio.textContent = 'No encontramos donantes con esa búsqueda.';
    vacio.hidden = false;
  } else {
    vacio.hidden = true;
  }
}
Ayudas.id('ban-buscar').addEventListener('input', mostrarBandeja);

function crearTarjetaDonante(d) {
  var pendientes = 0;
  for (var i = 0; i < d.donaciones.length; i++) {
    if (!d.donaciones[i].folio) {
      pendientes = pendientes + 1;
    }
  }
  var tarjeta = Ayudas.crear('article', 'tarjeta');
  tarjeta.appendChild(Ayudas.crear('h3', '', nombreCompleto(d)));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', d.ubicacion));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', pendientes > 0 ? pendientes + ' donación(es) por confirmar' : 'Sin donaciones pendientes'));
  var boton = Ayudas.crear('button', 'btn claro', 'Ver detalle');
  boton.type = 'button';
  boton.addEventListener('click', function () { abrirDonante(d); });
  tarjeta.appendChild(boton);
  return tarjeta;
}

// Ventana con el detalle de un donante y sus donaciones.
function abrirDonante(d) {
  donanteAbierto = d;
  Ayudas.id('t-usuario').textContent = nombreCompleto(d);
  var cuerpo = Ayudas.id('usr-cuerpo');
  Ayudas.vaciar(cuerpo);
  cuerpo.appendChild(Ayudas.crear('p', '', 'Ubicación: ' + d.ubicacion));
  if (d.telefono) {
    cuerpo.appendChild(Ayudas.crear('p', '', 'Teléfono: ' + d.telefono));
  }
  if (d.donaciones.length === 0) {
    cuerpo.appendChild(Ayudas.crear('p', 'vacio', 'Este donante aún no tiene donaciones.'));
  }
  for (var i = 0; i < d.donaciones.length; i++) {
    cuerpo.appendChild(crearBloqueDonacion(d.donaciones[i]));
  }
  // El botón general ya no se usa: cada donación tiene su propio botón.
  Ayudas.id('usr-confirmar').hidden = true;
  Ayudas.id('d-usuario').showModal();
}

function crearBloqueDonacion(don) {
  var bloque = Ayudas.crear('div', 'tarjeta');
  bloque.appendChild(Ayudas.crear('h4', '', 'Entrega: ' + Ayudas.fecha(don.fecha_entrega) + ' a las ' + Ayudas.hora(don.hora_entrega)));
  if (don.nota) {
    bloque.appendChild(Ayudas.crear('p', 'meta', 'Nota: ' + don.nota));
  }
  var ul = Ayudas.crear('ul', 'necesita');
  for (var j = 0; j < don.articulos.length; j++) {
    var a = don.articulos[j];
    var li = Ayudas.crear('li');
    li.appendChild(Ayudas.crear('span', '', (a.detalle ? a.detalle : a.tipo) + ' (x' + a.cantidad + ')'));
    li.appendChild(Ayudas.crear('b', '', ESTADOS_ART[a.estado]));
    ul.appendChild(li);
  }
  bloque.appendChild(ul);

  if (don.folio) {
    bloque.appendChild(Ayudas.crear('p', 'meta', 'Confirmada. Comprobante: ' + don.folio));
    var enlace = Ayudas.crear('a', 'btn claro', 'Descargar comprobante (PDF)');
    enlace.href = '/api/comprobantes/' + don.id;
    enlace.setAttribute('download', '');
    bloque.appendChild(enlace);
  } else {
    var boton = Ayudas.crear('button', 'btn', 'Confirmar donación');
    boton.type = 'button';
    boton.addEventListener('click', function () { confirmarDonacion(don.id, boton); });
    bloque.appendChild(boton);
  }
  return bloque;
}

// Confirma que ya recibió los artículos. El servidor genera el comprobante y lo envía por correo.
function confirmarDonacion(idDonacion, boton) {
  if (!window.confirm('¿Confirmas que ya recibiste esta donación? Se enviará el comprobante al donante y a tu centro.')) {
    return;
  }
  Ayudas.ocupado(boton, true);
  Sesion.pedir('POST', '/api/centro/donaciones/' + idDonacion + '/confirmar', {}, function (error, datos) {
    Ayudas.ocupado(boton, false);
    if (error) {
      window.alert(error);
      return;
    }
    Ayudas.id('d-usuario').close();
    Ayudas.mensajeTemporal('Donación confirmada. Comprobante ' + datos.folio + ' enviado por correo.');
    cargarTodo();
  });
}

Ayudas.id('usr-eliminar').addEventListener('click', function () {
  if (!donanteAbierto || !window.confirm('¿Quitar a este donante de tu bandeja? Sus donaciones confirmadas se conservan.')) {
    return;
  }
  Sesion.pedir('DELETE', '/api/centro/bandeja/' + donanteAbierto.id, null, function (error) {
    if (error) {
      window.alert(error);
      return;
    }
    Ayudas.id('d-usuario').close();
    cargarTodo();
  });
});

// ----------------------------------------------------------------------------
// Transferencias
// ----------------------------------------------------------------------------
function mostrarTransferencias() {
  var contenedor = Ayudas.id('din-lista');
  var anio = String(new Date().getFullYear());
  var total = 0;
  Ayudas.vaciar(contenedor);
  Ayudas.id('din-vacio').hidden = transferencias.length > 0;

  for (var i = 0; i < transferencias.length; i++) {
    var t = transferencias[i];
    if (t.estado === 'confirmada' && String(t.fecha_transferencia).substring(0, 4) === anio) {
      total = total + Number(t.monto);
    }
    contenedor.appendChild(crearTarjetaTransferencia(t));
  }
  Ayudas.id('din-total').textContent = Ayudas.dinero(total);
}

function crearTarjetaTransferencia(t) {
  var tarjeta = Ayudas.crear('article', 'tarjeta');
  tarjeta.appendChild(Ayudas.crear('h3', '', Ayudas.dinero(Number(t.monto)) + ' de ' + t.donante));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Referencia: ' + t.referencia + ' · Fecha: ' + Ayudas.fecha(t.fecha_transferencia)));
  if (t.clave_rastreo) {
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Clave de rastreo: ' + t.clave_rastreo));
  }
  tarjeta.appendChild(Ayudas.crear('span', 'badge', ESTADOS_DINERO[t.estado]));

  if (t.comprobante_id) {
    var ver = Ayudas.crear('a', 'btn claro', 'Ver comprobante del donante');
    ver.href = Ayudas.urlArchivo(t.comprobante_id);
    ver.target = '_blank';
    ver.rel = 'noopener';
    tarjeta.appendChild(ver);
  }
  if (t.estado === 'por_confirmar') {
    var si = Ayudas.crear('button', 'btn', 'Sí llegó');
    si.type = 'button';
    si.addEventListener('click', function () { cambiarEstadoTransferencia(t.id, 'confirmada'); });
    var no = Ayudas.crear('button', 'btn claro', 'No la encuentro');
    no.type = 'button';
    no.addEventListener('click', function () { cambiarEstadoTransferencia(t.id, 'no_encontrada'); });
    tarjeta.appendChild(si);
    tarjeta.appendChild(no);
  }
  return tarjeta;
}

function cambiarEstadoTransferencia(id, estado) {
  Sesion.pedir('PUT', '/api/centro/transferencias/' + id, { estado: estado }, function (error) {
    if (error) {
      window.alert(error);
      return;
    }
    cargarTodo();
  });
}

// ----------------------------------------------------------------------------
// Motivar a usuarios (mensaje con fotos)
// ----------------------------------------------------------------------------
var campoDonante = Ayudas.id('mo-donante');
var campoDonacion = Ayudas.id('mo-don');
var campoFotos = Ayudas.id('mo-fotos');
var campoDesc = Ayudas.id('mo-desc');

// Llena la lista de donantes que ya tienen una donación confirmada.
function llenarDonantesMotivar() {
  Ayudas.vaciar(campoDonante);
  campoDonante.appendChild(Catalogos.crearOpcion('', 'Selecciona un donante'));
  for (var i = 0; i < donantes.length; i++) {
    var hay = false;
    for (var j = 0; j < donantes[i].donaciones.length; j++) {
      if (donantes[i].donaciones[j].folio) {
        hay = true;
      }
    }
    if (hay) {
      campoDonante.appendChild(Catalogos.crearOpcion(donantes[i].id, nombreCompleto(donantes[i])));
    }
  }
  llenarDonacionesMotivar();
}

function llenarDonacionesMotivar() {
  Ayudas.vaciar(campoDonacion);
  campoDonacion.appendChild(Catalogos.crearOpcion('', 'Selecciona una donación'));
  for (var i = 0; i < donantes.length; i++) {
    if (donantes[i].id !== campoDonante.value) {
      continue;
    }
    for (var j = 0; j < donantes[i].donaciones.length; j++) {
      var don = donantes[i].donaciones[j];
      if (don.folio) {
        campoDonacion.appendChild(Catalogos.crearOpcion(don.id, don.folio + ' · ' + Ayudas.fecha(don.fecha_entrega)));
      }
    }
  }
}
campoDonante.addEventListener('change', llenarDonacionesMotivar);

// Cuenta las palabras del mensaje (máximo 150).
campoDesc.addEventListener('input', function () {
  Ayudas.id('mo-cuenta').textContent = Validar.contarPalabras(campoDesc.value) + ' / 150 palabras';
});

// Revisa las fotos elegidas (máximo 5) y muestra miniaturas.
campoFotos.addEventListener('change', function () {
  archivosMotivar = [];
  var mensaje = '';
  var archivos = campoFotos.files;
  if (archivos.length > 5) {
    mensaje = 'Máximo 5 fotos.';
  }
  for (var i = 0; i < archivos.length && i < 5; i++) {
    archivosMotivar.push(archivos[i]);
  }
  Ayudas.id('mo-fcuenta').textContent = archivosMotivar.length + ' de 5 fotos';
  mostrarMiniaturas(archivosMotivar, Ayudas.id('mo-prev'));
  Validar.mostrarError(campoFotos, mensaje);
});

// Dibuja miniaturas de los archivos elegidos.
function mostrarMiniaturas(lista, caja) {
  Ayudas.vaciar(caja);
  for (var i = 0; i < lista.length; i++) {
    var imagen = document.createElement('img');
    imagen.src = URL.createObjectURL(lista[i]);
    imagen.alt = 'Vista previa';
    imagen.style.width = '64px';
    imagen.style.height = '64px';
    imagen.style.objectFit = 'cover';
    caja.appendChild(imagen);
  }
}

// Sube las imágenes una por una; al terminar llama a alTerminar(error, [ids]).
function subirVarias(proposito, lista, alTerminar) {
  var ids = [];
  var posicion = 0;
  function siguiente() {
    if (posicion >= lista.length) {
      alTerminar(null, ids);
      return;
    }
    Sesion.subirArchivo(proposito, lista[posicion], function (error, respuesta) {
      if (error) {
        alTerminar(error, ids);
        return;
      }
      if (respuesta) {
        ids.push(respuesta.id);
      }
      posicion = posicion + 1;
      siguiente();
    });
  }
  siguiente();
}

// Revisa una lista de archivos con Validar.revisarArchivo; devuelve el primer mensaje.
function revisarVarios(lista, alTerminar) {
  var posicion = 0;
  function siguiente() {
    if (posicion >= lista.length) {
      alTerminar('');
      return;
    }
    Validar.revisarArchivo(lista[posicion], Validar.TIPOS_IMAGEN, true, function (mensaje) {
      if (mensaje !== '') {
        alTerminar(mensaje);
        return;
      }
      posicion = posicion + 1;
      siguiente();
    });
  }
  siguiente();
}

Ayudas.id('f-motivar').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = formulario.querySelector('button[type=submit]');
  Sesion.aviso(formulario, '');

  var mensaje = '';
  if (campoDonante.value === '' || campoDonacion.value === '') {
    mensaje = 'Elige un donante y una donación.';
  } else {
    mensaje = Validar.textoLibre(campoDesc.value, { etiqueta: 'Mensaje', minimo: 1, maximo: 1000, obligatorio: true, maxPalabras: 150 });
  }
  if (mensaje === '' && !Ayudas.id('mo-aut').checked) {
    mensaje = 'Debes confirmar que tienes autorización de las personas que aparecen.';
  }
  if (mensaje !== '') {
    Sesion.aviso(formulario, mensaje);
    return;
  }

  Ayudas.ocupado(boton, true);
  revisarVarios(archivosMotivar, function (problema) {
    if (problema !== '') {
      Ayudas.ocupado(boton, false);
      Sesion.aviso(formulario, problema);
      return;
    }
    subirVarias('foto_reporte', archivosMotivar, function (errorSubida, ids) {
      if (errorSubida) {
        Ayudas.ocupado(boton, false);
        Sesion.aviso(formulario, errorSubida);
        return;
      }
      Sesion.pedir('POST', '/api/centro/reportes', {
        donacion_id: campoDonacion.value,
        mensaje: campoDesc.value,
        autorizacion: true,
        fotos: ids
      }, function (error) {
        Ayudas.ocupado(boton, false);
        if (error) {
          Sesion.aviso(formulario, error);
          return;
        }
        formulario.reset();
        archivosMotivar = [];
        Ayudas.vaciar(Ayudas.id('mo-prev'));
        Ayudas.id('mo-fcuenta').textContent = '0 de 5 fotos';
        Ayudas.id('mo-cuenta').textContent = '0 / 150 palabras';
        Ayudas.mensajeTemporal('Enviamos tu mensaje al donante.');
        cargarTodo();
      });
    });
  });
});

function mostrarMotivar() {
  llenarDonantesMotivar();
  var contenedor = Ayudas.id('mo-lista');
  Ayudas.vaciar(contenedor);
  Ayudas.id('mo-vacio').hidden = reportes.length > 0;
  for (var i = 0; i < reportes.length; i++) {
    var r = reportes[i];
    var tarjeta = Ayudas.crear('article', 'tarjeta');
    tarjeta.appendChild(Ayudas.crear('h4', '', 'Para ' + r.donante + ' · ' + Ayudas.fecha(r.creado_en)));
    tarjeta.appendChild(Ayudas.crear('p', '', r.mensaje));
    tarjeta.appendChild(Ayudas.crear('p', 'meta', r.fotos + ' foto(s)' + (r.gracias_enviado ? ' · El donante te dio las gracias 💙' : '')));
    contenedor.appendChild(tarjeta);
  }
}

// ----------------------------------------------------------------------------
// Mi establecimiento
// ----------------------------------------------------------------------------
function mostrarEstablecimiento() {
  var c = perfil.centro;
  Ayudas.id('v-nombre').textContent = c.nombre;
  Ayudas.id('v-tipo').textContent = c.tipo;
  Ayudas.id('v-ubic').textContent = c.ubicacion;
  Ayudas.id('v-horario').textContent = c.horario;
  Ayudas.id('v-desc').textContent = c.descripcion ? c.descripcion : '—';
  Ayudas.id('c-nombre').textContent = c.nombre;
  Ayudas.id('c-nombre-lat').textContent = c.nombre;

  var contactos = Ayudas.id('v-contacto');
  Ayudas.vaciar(contactos);
  for (var i = 0; i < REDES.length; i++) {
    var valor = perfil.contactos[REDES[i]];
    if (valor) {
      contactos.appendChild(Ayudas.crear('li', '', ROTULO_RED[REDES[i]] + ': ' + valor));
    }
  }
  var urgentes = Ayudas.id('v-urg');
  Ayudas.vaciar(urgentes);
  for (var j = 0; j < perfil.insumos.length; j++) {
    urgentes.appendChild(Ayudas.crear('li', '', perfil.insumos[j].nombre));
  }

  var galeria = Ayudas.id('v-imgs');
  Ayudas.vaciar(galeria);
  Ayudas.id('v-imgs-vacio').hidden = perfil.imagenes.length > 0;
  for (var k = 0; k < perfil.imagenes.length; k++) {
    galeria.appendChild(crearImagenGaleria(perfil.imagenes[k]));
  }
}

function crearImagenGaleria(img) {
  var caja = Ayudas.crear('figure', '');
  var imagen = document.createElement('img');
  imagen.src = Ayudas.urlArchivo(img.archivo_id);
  imagen.alt = 'Imagen del establecimiento';
  caja.appendChild(imagen);
  var boton = Ayudas.crear('button', 'btn claro', 'Quitar');
  boton.type = 'button';
  boton.addEventListener('click', function () {
    if (!window.confirm('¿Quitar esta imagen?')) {
      return;
    }
    Sesion.pedir('DELETE', '/api/centro/imagenes/' + img.id, null, function (error) {
      if (error) {
        window.alert(error);
        return;
      }
      cargarTodo();
    });
  });
  caja.appendChild(boton);
  return caja;
}

// ----------------------------------------------------------------------------
// Editar datos del establecimiento
// ----------------------------------------------------------------------------
var camposEditar = [
  { campo: Ayudas.id('e-nombre'), revisar: function () { return Validar.nombreEstablecimiento(Ayudas.id('e-nombre').value); } },
  { campo: Ayudas.id('e-tipo'), revisar: function () { return Validar.idNumerico(Ayudas.id('e-tipo').value, 'Tipo de sede'); } },
  { campo: Ayudas.id('e-ubic'), revisar: function () { return Validar.ubicacion(Ayudas.id('e-ubic').value, 'Ubicación', 255); } },
  { campo: Ayudas.id('e-desc'), revisar: function () {
    return Validar.textoLibre(Ayudas.id('e-desc').value, { etiqueta: 'Descripción', maximo: 3500, obligatorio: false, maxPalabras: 500 });
  } },
  { campo: Ayudas.id('e-urg'), revisar: function () { return Validar.insumosUrgentes(Ayudas.id('e-urg').value); } },
  { campo: Ayudas.id('e-clabe'), revisar: function () {
    if (Ayudas.id('e-clabe').value === '') { return ''; }
    return Validar.clabe(Ayudas.id('e-clabe').value);
  } }
];
Ayudas.vigilarCampos(camposEditar);

// Revisa cada contacto lleno; devuelve el primer mensaje y cuántos hay llenos.
function revisarContactos() {
  var llenos = 0;
  var mensaje = '';
  for (var i = 0; i < REDES.length; i++) {
    var campo = Ayudas.id(ID_CAMPO_RED[REDES[i]]);
    var valor = Validar.limpiar(campo.value);
    var problema = '';
    if (valor !== '') {
      llenos = llenos + 1;
      if (REDES[i] === 'telefono') {
        problema = Validar.telefono(valor, true);
      } else if (REDES[i] === 'correo') {
        problema = Validar.correo(valor);
      } else if (REDES[i] === 'web') {
        problema = Validar.sitioWeb(valor);
      } else {
        problema = Validar.redSocial(valor, ROTULO_RED[REDES[i]]);
      }
    }
    Validar.mostrarError(campo, problema);
    if (mensaje === '') {
      mensaje = problema;
    }
  }
  if (mensaje === '' && llenos < 2) {
    mensaje = 'Agrega al menos 2 datos de contacto.';
  }
  return mensaje;
}

// Al abrir la ventana se llenan los campos con los datos actuales.
Ayudas.alAbrir['d-editar'] = function () {
  var c = perfil.centro;
  Validar.limpiarErrores(Ayudas.id('f-editar'));
  Ayudas.id('e-nombre').value = c.nombre;
  Ayudas.id('e-tipo').value = c.tipo_id;
  Ayudas.id('e-ubic').value = c.ubicacion;
  Horario.cargar('e-horario', c.horario);
  Ayudas.id('e-desc').value = c.descripcion ? c.descripcion : '';
  for (var i = 0; i < REDES.length; i++) {
    Ayudas.id(ID_CAMPO_RED[REDES[i]]).value = perfil.contactos[REDES[i]] ? perfil.contactos[REDES[i]] : '';
  }
  var lineas = [];
  for (var j = 0; j < perfil.insumos.length; j++) {
    lineas.push(perfil.insumos[j].nombre);
  }
  Ayudas.id('e-urg').value = lineas.join('\n');
  Ayudas.id('e-banco').value = perfil.cuenta ? perfil.cuenta.banco : '';
  Ayudas.id('e-titular').value = perfil.cuenta ? perfil.cuenta.titular : '';
  Ayudas.id('e-clabe').value = perfil.cuenta ? perfil.cuenta.clabe : '';
  archivosGaleria = [];
  Ayudas.id('e-imgs').value = '';
  Ayudas.vaciar(Ayudas.id('e-prev'));
  Ayudas.id('e-icuenta').textContent = perfil.imagenes.length + ' de 10 imágenes';
};

Ayudas.id('e-cancelar').addEventListener('click', function () { Ayudas.cerrar('d-editar'); });

Ayudas.id('e-desc').addEventListener('input', function () {
  Ayudas.id('e-dcuenta').textContent = Validar.contarPalabras(Ayudas.id('e-desc').value) + ' / 500 palabras';
});

// Imágenes nuevas para la galería (entre las que ya hay y las nuevas, máximo 10).
Ayudas.id('e-imgs').addEventListener('change', function () {
  var archivos = Ayudas.id('e-imgs').files;
  var cupo = 10 - perfil.imagenes.length;
  var mensaje = '';
  archivosGaleria = [];
  if (archivos.length > cupo) {
    mensaje = 'Solo puedes tener 10 imágenes (te quedan ' + cupo + ').';
  }
  for (var i = 0; i < archivos.length && i < cupo; i++) {
    archivosGaleria.push(archivos[i]);
  }
  mostrarMiniaturas(archivosGaleria, Ayudas.id('e-prev'));
  Ayudas.id('e-icuenta').textContent = (perfil.imagenes.length + archivosGaleria.length) + ' de 10 imágenes';
  Validar.mostrarError(Ayudas.id('e-imgs'), mensaje);
});

Ayudas.id('f-editar').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = formulario.querySelector('button[type=submit]');
  Sesion.aviso(formulario, '');

  var bien = Ayudas.revisarCampos(camposEditar);
  var problemaHorario = Horario.mensaje('e-horario', true);
  var problemaContactos = revisarContactos();
  if (!bien || problemaHorario !== '' || problemaContactos !== '') {
    Sesion.aviso(formulario, problemaHorario !== '' ? problemaHorario : (problemaContactos !== '' ? problemaContactos : 'Revisa los campos marcados.'));
    return;
  }

  var contactos = {};
  for (var i = 0; i < REDES.length; i++) {
    contactos[REDES[i]] = Ayudas.id(ID_CAMPO_RED[REDES[i]]).value;
  }

  Ayudas.ocupado(boton, true);
  revisarVarios(archivosGaleria, function (problema) {
    if (problema !== '') {
      Ayudas.ocupado(boton, false);
      Sesion.aviso(formulario, problema);
      return;
    }
    Sesion.pedir('PUT', '/api/centro/perfil', {
      nombre: Ayudas.id('e-nombre').value,
      tipo_id: Ayudas.id('e-tipo').value,
      ubicacion: Ayudas.id('e-ubic').value,
      horario: Ayudas.id('e-horario').value,
      descripcion: Ayudas.id('e-desc').value,
      contactos: contactos,
      insumos: Ayudas.id('e-urg').value,
      banco: Ayudas.id('e-banco').value,
      titular: Ayudas.id('e-titular').value,
      clabe: Ayudas.id('e-clabe').value
    }, function (error) {
      if (error) {
        Ayudas.ocupado(boton, false);
        Sesion.aviso(formulario, error);
        return;
      }
      // Los datos ya se guardaron; ahora se suben las imágenes nuevas.
      subirVarias('imagen_centro', archivosGaleria, function (errorSubida) {
        Ayudas.ocupado(boton, false);
        if (errorSubida) {
          Sesion.aviso(formulario, 'Se guardaron tus datos, pero una imagen falló: ' + errorSubida);
          cargarTodo();
          return;
        }
        Ayudas.cerrar('d-editar');
        Ayudas.mensajeTemporal('Guardamos los datos de tu establecimiento.');
        cargarTodo();
      });
    });
  });
});