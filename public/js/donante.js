// donante.js
// Panel del donante (donante.html). Habla con el servidor mediante Sesion.pedir (rutas /api/donante/...).
// Las pestañas: Inventario, Tus donaciones, Así se usó tu donación, Centros de acopio, Rachas y logros, Donaciones anuales.

var CONDICIONES = { nuevo: 'Nuevo', buen_estado: 'Buen estado', usado: 'Usado' };
var ESTADOS = { pendiente: 'Pendiente', listo_para_entregar: 'Listo para entregar', entregado: 'Entregado' };
var ESTADOS_DINERO = { por_confirmar: 'Por confirmar', confirmada: 'Confirmada', no_encontrada: 'No encontrada' };

// Aquí se guardan los datos que llegan del servidor.
var articulos = [];
var donaciones = [];
var transferencias = [];
var centros = [];
var reportes = [];
var perfil = null;
var articuloEnEdicion = null;   // id del artículo que se está editando (null = uno nuevo)
var articuloVisto = null;       // artículo abierto en la ventana "Información"

Ayudas.activarVentanas();
Ayudas.activarTabs(function (idPanel) {
  if (idPanel === 'p-impacto') {
    Sesion.pedir('POST', '/api/donante/impacto/visto', {}, function () {});
  }
});

Sesion.proteger('donante', function (usuario) {
  Ayudas.id('u-nombre').textContent = usuario.nombre;
  Ayudas.id('h-nombre').textContent = usuario.nombre;
  Ayudas.id('u-ini').textContent = Ayudas.iniciales(usuario.nombre);

  Catalogos.cargar(function (error) {
    if (error) {
      Ayudas.aviso('No se pudieron cargar los catálogos. Recarga la página.');
      return;
    }
    Catalogos.llenarCategorias(Ayudas.id('a-cat'));
    llenarTipos();
  });
  cargarTodo();
});

// Pide al servidor todos los datos del panel y los muestra.
function cargarTodo() {
  var pendientes = 5;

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

  pedir('/api/donante/articulos', function (d) { articulos = d.articulos; });
  pedir('/api/donante/donaciones', function (d) { donaciones = d.donaciones; });
  pedir('/api/donante/transferencias', function (d) { transferencias = d.transferencias; });
  pedir('/api/centros', function (d) { centros = d.centros; });
  pedir('/api/donante/impacto', function (d) { reportes = d.reportes; });
}

function mostrarTodo() {
  mostrarInventario();
  mostrarDonaciones();
  mostrarDinero();
  mostrarImpacto();
  mostrarCentros();
  mostrarLogros();
  mostrarResumen();
}

// ----------------------------------------------------------------------------
// Resumen de arriba
// ----------------------------------------------------------------------------
function mostrarResumen() {
  var anio = String(new Date().getFullYear());
  var donados = 0;
  var porEntregar = 0;
  var proxima = '';

  for (var i = 0; i < donaciones.length; i++) {
    var d = donaciones[i];
    var pendienteEnEsta = false;
    for (var j = 0; j < d.articulos.length; j++) {
      var a = d.articulos[j];
      if (a.estado === 'entregado') {
        if (a.entregado_en && String(a.entregado_en).substring(0, 4) === anio) {
          donados = donados + a.cantidad;
        }
      } else {
        porEntregar = porEntregar + a.cantidad;
        pendienteEnEsta = true;
      }
    }
    if (pendienteEnEsta && d.fecha_entrega >= Ayudas.hoy(0)) {
      if (proxima === '' || d.fecha_entrega < proxima) {
        proxima = d.fecha_entrega;
      }
    }
  }
  Ayudas.id('s-don').textContent = donados;
  Ayudas.id('s-pen').textContent = porEntregar;
  Ayudas.id('s-cita').textContent = proxima === '' ? '—' : Ayudas.fecha(proxima);
}

// ----------------------------------------------------------------------------
// Inventario
// ----------------------------------------------------------------------------
function mostrarInventario() {
  var contenedor = Ayudas.id('inv-lista');
  var texto = Validar.limpiar(Ayudas.id('buscar').value).toLowerCase();
  var visibles = 0;
  Ayudas.vaciar(contenedor);

  for (var i = 0; i < articulos.length; i++) {
    var a = articulos[i];
    var nombre = a.detalle ? a.detalle : a.tipo;
    if (texto !== '' && (nombre + ' ' + a.categoria).toLowerCase().indexOf(texto) === -1) {
      continue;
    }
    visibles = visibles + 1;
    contenedor.appendChild(crearTarjetaArticulo(a, nombre));
  }
  Ayudas.id('inv-vacio').hidden = articulos.length > 0;
  if (articulos.length > 0 && visibles === 0) {
    Ayudas.id('inv-vacio').textContent = 'No encontramos artículos con esa búsqueda.';
    Ayudas.id('inv-vacio').hidden = false;
  } else {
    Ayudas.id('inv-vacio').textContent = 'Aún no tienes artículos. Usa “Agregar artículo” para empezar tu inventario.';
  }
}

function crearTarjetaArticulo(a, nombre) {
  var tarjeta = Ayudas.crear('article', 'tarjeta');
  tarjeta.appendChild(Ayudas.crear('span', 'badge', a.categoria));
  tarjeta.appendChild(Ayudas.crear('h3', '', nombre));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Cantidad: ' + a.cantidad + ' · ' + CONDICIONES[a.condicion]));
  if (a.estado) {
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Estado: ' + ESTADOS[a.estado]));
  } else {
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Disponible para donar'));
  }
  var boton = Ayudas.crear('button', 'btn claro', 'Ver información');
  boton.type = 'button';
  boton.addEventListener('click', function () { verArticulo(a); });
  tarjeta.appendChild(boton);
  return tarjeta;
}

Ayudas.id('buscar').addEventListener('input', mostrarInventario);

// Ventana "Información del artículo"
function verArticulo(a) {
  articuloVisto = a;
  var cuerpo = Ayudas.id('ver-cuerpo');
  Ayudas.vaciar(cuerpo);
  cuerpo.appendChild(Ayudas.crear('h3', '', a.detalle ? a.detalle : a.tipo));
  cuerpo.appendChild(Ayudas.crear('p', '', 'Categoría: ' + a.categoria));
  cuerpo.appendChild(Ayudas.crear('p', '', 'Cantidad: ' + a.cantidad));
  cuerpo.appendChild(Ayudas.crear('p', '', 'Condición: ' + CONDICIONES[a.condicion]));
  if (a.caducidad) {
    cuerpo.appendChild(Ayudas.crear('p', '', 'Caducidad: ' + Ayudas.fecha(a.caducidad)));
  }
  if (a.notas) {
    cuerpo.appendChild(Ayudas.crear('p', '', 'Notas: ' + a.notas));
  }
  if (a.estado) {
    cuerpo.appendChild(Ayudas.crear('p', '', 'Este artículo ya está en una donación (' + ESTADOS[a.estado] + '), por eso no se puede editar ni eliminar.'));
  }
  Ayudas.id('ver-edit').hidden = Boolean(a.estado);
  Ayudas.id('ver-del').hidden = Boolean(a.estado);
  Ayudas.id('d-ver').showModal();
}

Ayudas.id('ver-del').addEventListener('click', function () {
  if (!articuloVisto || !window.confirm('¿Eliminar este artículo de tu inventario?')) {
    return;
  }
  Sesion.pedir('DELETE', '/api/donante/articulos/' + articuloVisto.id, null, function (error) {
    if (error) {
      Ayudas.aviso(error);
    }
    Ayudas.id('d-ver').close();
    cargarTodo();
  });
});

Ayudas.id('ver-edit').addEventListener('click', function () {
  Ayudas.id('d-ver').close();
  abrirFormularioArticulo(articuloVisto);
});

// ----------------------------------------------------------------------------
// Agregar o editar un artículo
// ----------------------------------------------------------------------------
var campoCat = Ayudas.id('a-cat');
var campoTipo = Ayudas.id('a-tipo');
var campoOtro = Ayudas.id('a-otro');
var campoCant = Ayudas.id('a-cant');
var campoCond = Ayudas.id('a-cond');
var campoCad = Ayudas.id('a-cad');
var campoNota = Ayudas.id('a-nota');

// Llena la lista de artículos según la categoría elegida.
function llenarTipos() {
  Catalogos.llenarArticulos(campoTipo, campoCat.value);
  actualizarCamposExtra();
}

// Muestra "¿Cuál artículo?" si eligió "Otro (escribir)" y la caducidad si es Alimentos.
function actualizarCamposExtra() {
  var esOtro = (campoTipo.options[campoTipo.selectedIndex] && campoTipo.options[campoTipo.selectedIndex].textContent === 'Otro (escribir)');
  Ayudas.id('w-otro').hidden = !esOtro;
  Ayudas.id('w-cad').hidden = !Catalogos.exigeCaducidad(campoCat.value);
  campoCad.min = Ayudas.hoy(1);
}
campoCat.addEventListener('change', llenarTipos);
campoTipo.addEventListener('change', actualizarCamposExtra);

var camposArticulo = [
  { campo: campoTipo, revisar: function () { return Validar.idNumerico(campoTipo.value, 'Tipo de artículo'); } },
  { campo: campoOtro, revisar: function () {
    if (Ayudas.id('w-otro').hidden) { return ''; }
    return Validar.nombreCorto(campoOtro.value, 'Artículo', 100, true);
  } },
  { campo: campoCant, revisar: function () { return Validar.cantidad(campoCant.value); } },
  { campo: campoCad, revisar: function () {
    return Validar.caducidad(campoCad.value, !Ayudas.id('w-cad').hidden);
  } },
  { campo: campoNota, revisar: function () { return Validar.textoLibre(campoNota.value, { etiqueta: 'Notas', maximo: 255, obligatorio: false }); } }
];
Ayudas.vigilarCampos(camposArticulo);

// Abre la ventana vacía (artículo nuevo) o con los datos de un artículo (para editarlo).
function abrirFormularioArticulo(articulo) {
  var formulario = Ayudas.id('f-art');
  formulario.reset();
  Validar.limpiarErrores(formulario);
  Sesion.aviso(formulario, '');
  articuloEnEdicion = articulo ? articulo.id : null;
  Ayudas.id('t-art').textContent = articulo ? 'Editar artículo' : 'Agregar artículo';

  if (articulo) {
    campoCat.value = articulo.categoria_id;
    llenarTipos();
    campoTipo.value = articulo.tipo_articulo_id;
    actualizarCamposExtra();
    campoOtro.value = articulo.detalle || '';
    campoCant.value = articulo.cantidad;
    campoCond.value = articulo.condicion;
    campoCad.value = articulo.caducidad ? String(articulo.caducidad).substring(0, 10) : '';
    campoNota.value = articulo.notas || '';
  } else {
    llenarTipos();
  }
  Ayudas.id('d-art').showModal();
}

// El botón "Agregar artículo" (data-dlg) abre el formulario vacío.
Ayudas.alAbrir['d-art'] = function () {
  var formulario = Ayudas.id('f-art');
  formulario.reset();
  Validar.limpiarErrores(formulario);
  articuloEnEdicion = null;
  Ayudas.id('t-art').textContent = 'Agregar artículo';
  llenarTipos();
};

// Las opciones de la lista de condición guardan texto; se cambia su valor a lo que espera el servidor.
campoCond.innerHTML = '';
campoCond.appendChild(Catalogos.crearOpcion('nuevo', 'Nuevo'));
campoCond.appendChild(Catalogos.crearOpcion('buen_estado', 'Buen estado'));
campoCond.appendChild(Catalogos.crearOpcion('usado', 'Usado'));

Ayudas.id('f-art').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = formulario.querySelector('button[type=submit]');
  Sesion.aviso(formulario, '');

  if (!Ayudas.revisarCampos(camposArticulo)) {
    return;
  }

  var datos = {
    tipo_articulo_id: campoTipo.value,
    detalle: Ayudas.id('w-otro').hidden ? '' : campoOtro.value,
    cantidad: campoCant.value,
    condicion: campoCond.value,
    caducidad: campoCad.value,
    notas: campoNota.value
  };
  var metodo = 'POST';
  var url = '/api/donante/articulos';
  if (articuloEnEdicion !== null) {
    metodo = 'PUT';
    url = '/api/donante/articulos/' + articuloEnEdicion;
  }

  Ayudas.ocupado(boton, true);
  Sesion.pedir(metodo, url, datos, function (error) {
    Ayudas.ocupado(boton, false);
    if (error) {
      Sesion.aviso(formulario, error);
      return;
    }
    Ayudas.id('d-art').close();
    cargarTodo();
  });
});

// ----------------------------------------------------------------------------
// Donar artículos
// ----------------------------------------------------------------------------
var campoCentro = Ayudas.id('d-centro');
var campoFechaEntrega = Ayudas.id('d-fecha');

// Llena la lista de centros y la de artículos disponibles.
Ayudas.alAbrir['d-donar'] = function () {
  var formulario = Ayudas.id('f-donar');
  formulario.reset();
  Validar.limpiarErrores(formulario);
  Sesion.aviso(formulario, '');
  campoFechaEntrega.min = Ayudas.hoy(0);
  campoFechaEntrega.max = Ayudas.hoy(30);

  Ayudas.vaciar(campoCentro);
  campoCentro.appendChild(Catalogos.crearOpcion('', 'Selecciona un centro'));
  for (var i = 0; i < centros.length; i++) {
    campoCentro.appendChild(Catalogos.crearOpcion(centros[i].id, centros[i].nombre));
  }
  Ayudas.id('d-info').textContent = '';

  var lista = Ayudas.id('donar-lista');
  Ayudas.vaciar(lista);
  var disponibles = 0;
  for (var j = 0; j < articulos.length; j++) {
    if (articulos[j].estado) {
      continue;
    }
    disponibles = disponibles + 1;
    var etiqueta = Ayudas.crear('label', 'check');
    var casilla = document.createElement('input');
    casilla.type = 'checkbox';
    casilla.value = articulos[j].id;
    etiqueta.appendChild(casilla);
    etiqueta.appendChild(document.createTextNode(' ' + (articulos[j].detalle ? articulos[j].detalle : articulos[j].tipo) + ' (x' + articulos[j].cantidad + ')'));
    lista.appendChild(etiqueta);
  }
  Ayudas.id('donar-vacio').hidden = disponibles > 0;
  Ayudas.id('donar-ok').disabled = disponibles === 0;
};

campoCentro.addEventListener('change', function () {
  var info = Ayudas.id('d-info');
  info.textContent = '';
  for (var i = 0; i < centros.length; i++) {
    if (centros[i].id === campoCentro.value) {
      info.textContent = centros[i].ubicacion + ' · ' + centros[i].horario;
    }
  }
});

Ayudas.id('b-donar').addEventListener('click', function () { Ayudas.abrir('d-donar'); });

Ayudas.id('f-donar').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = Ayudas.id('donar-ok');
  Sesion.aviso(formulario, '');

  var elegidos = [];
  var casillas = Ayudas.id('donar-lista').querySelectorAll('input[type=checkbox]');
  for (var i = 0; i < casillas.length; i++) {
    if (casillas[i].checked) {
      elegidos.push(casillas[i].value);
    }
  }

  var mensaje = '';
  if (campoCentro.value === '') {
    mensaje = 'Elige un centro de acopio.';
  } else if (elegidos.length === 0) {
    mensaje = 'Elige al menos un artículo para donar.';
  } else {
    mensaje = Validar.fechaEntrega(campoFechaEntrega.value);
  }
  if (mensaje === '') {
    mensaje = Validar.textoLibre(Ayudas.id('d-nota').value, { etiqueta: 'Nota', maximo: 200, obligatorio: false });
  }
  if (mensaje !== '') {
    Sesion.aviso(formulario, mensaje);
    return;
  }

  Ayudas.ocupado(boton, true);
  Sesion.pedir('POST', '/api/donante/donaciones', {
    centro_id: campoCentro.value,
    fecha_entrega: campoFechaEntrega.value,
    hora_entrega: Ayudas.id('d-hora').value,
    nota: Ayudas.id('d-nota').value,
    articulos: elegidos
  }, function (error) {
    Ayudas.ocupado(boton, false);
    if (error) {
      Sesion.aviso(formulario, error);
      return;
    }
    Ayudas.id('d-donar').close();
    Ayudas.mensajeTemporal('¡Gracias por donar! 💙');
    cargarTodo();
  });
});

// ----------------------------------------------------------------------------
// Tus donaciones (artículos)
// ----------------------------------------------------------------------------
function mostrarDonaciones() {
  var contenedor = Ayudas.id('don-lista');
  Ayudas.vaciar(contenedor);
  Ayudas.id('don-vacio').hidden = donaciones.length > 0;

  for (var i = 0; i < donaciones.length; i++) {
    var d = donaciones[i];
    var tarjeta = Ayudas.crear('article', 'tarjeta');
    tarjeta.appendChild(Ayudas.crear('h3', '', d.centro));
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Entrega: ' + Ayudas.fecha(d.fecha_entrega) + ' a las ' + Ayudas.hora(d.hora_entrega)));
    if (d.nota) {
      tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Nota: ' + d.nota));
    }
    var ul = Ayudas.crear('ul', 'necesita');
    for (var j = 0; j < d.articulos.length; j++) {
      var a = d.articulos[j];
      var li = Ayudas.crear('li');
      li.appendChild(Ayudas.crear('span', '', (a.detalle ? a.detalle : a.tipo) + ' (x' + a.cantidad + ')'));
      li.appendChild(Ayudas.crear('b', '', ESTADOS[a.estado]));
      ul.appendChild(li);
    }
    tarjeta.appendChild(ul);

    if (d.tiene_comprobante) {
      tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Comprobante: ' + d.folio));
      var enlace = Ayudas.crear('a', 'btn azul', 'Descargar comprobante (PDF)');
      enlace.href = '/api/comprobantes/' + d.id;
      enlace.setAttribute('download', '');
      tarjeta.appendChild(enlace);
    }
    contenedor.appendChild(tarjeta);
  }
}

// ----------------------------------------------------------------------------
// Donar dinero
// ----------------------------------------------------------------------------
var campoCentroDinero = Ayudas.id('m-centro');
var campoMonto = Ayudas.id('m-monto');
var campoFechaDinero = Ayudas.id('m-fecha');
var campoRastreo = Ayudas.id('m-rastreo');
var campoComprobante = Ayudas.id('m-comp');
var cuentaElegida = null;

Ayudas.id('b-dinero').addEventListener('click', function () { Ayudas.abrir('d-dinero'); });

Ayudas.alAbrir['d-dinero'] = function () {
  var formulario = Ayudas.id('f-dinero');
  formulario.reset();
  Validar.limpiarErrores(formulario);
  Sesion.aviso(formulario, '');
  cuentaElegida = null;
  Ayudas.vaciar(Ayudas.id('m-banco'));
  campoFechaDinero.max = Ayudas.hoy(0);

  Ayudas.vaciar(campoCentroDinero);
  campoCentroDinero.appendChild(Catalogos.crearOpcion('', 'Selecciona un centro'));
  for (var i = 0; i < centros.length; i++) {
    if (centros[i].recibe_dinero) {
      campoCentroDinero.appendChild(Catalogos.crearOpcion(centros[i].id, centros[i].nombre));
    }
  }
};

// Al elegir un centro se piden sus datos bancarios.
campoCentroDinero.addEventListener('change', function () {
  var caja = Ayudas.id('m-banco');
  Ayudas.vaciar(caja);
  cuentaElegida = null;
  if (campoCentroDinero.value === '') {
    return;
  }
  Sesion.pedir('GET', '/api/donante/centros/' + campoCentroDinero.value + '/cuentas', null, function (error, datos) {
    if (error || datos.cuentas.length === 0) {
      caja.textContent = 'Este centro todavía no tiene datos bancarios.';
      return;
    }
    cuentaElegida = datos.cuentas[0];
    caja.appendChild(Ayudas.crear('p', '', 'Banco: ' + cuentaElegida.banco));
    caja.appendChild(Ayudas.crear('p', '', 'Titular: ' + cuentaElegida.titular));
    caja.appendChild(Ayudas.crear('p', '', 'CLABE: ' + cuentaElegida.clabe));
  });
});

var camposDinero = [
  { campo: campoMonto, revisar: function () { return Validar.monto(campoMonto.value); } },
  { campo: campoFechaDinero, revisar: function () { return Validar.fechaTransferencia(campoFechaDinero.value); } },
  { campo: campoRastreo, revisar: function () {
    if (Validar.limpiar(campoRastreo.value) === '') { return ''; }
    return Validar.claveRastreo(campoRastreo.value);
  } }
];
Ayudas.vigilarCampos(camposDinero);

var mensajeComprobante = '';
campoComprobante.addEventListener('change', function () {
  Validar.revisarArchivo(campoComprobante.files[0], Validar.TIPOS_DOCUMENTO, false, function (mensaje) {
    mensajeComprobante = mensaje;
    Validar.mostrarError(campoComprobante, mensaje);
  });
});

Ayudas.id('f-dinero').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = formulario.querySelector('button[type=submit]');
  Sesion.aviso(formulario, '');

  var bien = Ayudas.revisarCampos(camposDinero);
  if (campoCentroDinero.value === '' || cuentaElegida === null) {
    Sesion.aviso(formulario, 'Elige un centro que tenga datos bancarios.');
    return;
  }
  if (!bien || mensajeComprobante !== '') {
    return;
  }

  Ayudas.ocupado(boton, true);

  // Primero se sube el comprobante (si eligió uno) y luego se registra la transferencia.
  Sesion.subirArchivo('comprobante_transferencia', campoComprobante.files[0], function (errorArchivo, respuesta) {
    if (errorArchivo) {
      Ayudas.ocupado(boton, false);
      Sesion.aviso(formulario, errorArchivo);
      return;
    }
    Sesion.pedir('POST', '/api/donante/transferencias', {
      cuenta_id: cuentaElegida.id,
      monto: campoMonto.value,
      fecha_transferencia: campoFechaDinero.value,
      clave_rastreo: campoRastreo.value,
      comprobante_id: respuesta ? respuesta.id : ''
    }, function (error, datos) {
      Ayudas.ocupado(boton, false);
      if (error) {
        Sesion.aviso(formulario, error);
        return;
      }
      Ayudas.id('d-dinero').close();
      Ayudas.mensajeTemporal('Registramos tu transferencia (' + datos.referencia + '). El centro la confirmará.');
      cargarTodo();
    });
  });
});

function mostrarDinero() {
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
    var tarjeta = Ayudas.crear('article', 'tarjeta');
    tarjeta.appendChild(Ayudas.crear('h3', '', Ayudas.dinero(Number(t.monto)) + ' para ' + t.centro));
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Referencia: ' + t.referencia + ' · ' + Ayudas.fecha(t.fecha_transferencia)));
    tarjeta.appendChild(Ayudas.crear('span', 'badge', ESTADOS_DINERO[t.estado]));
    contenedor.appendChild(tarjeta);
  }
  Ayudas.id('din-total').textContent = Ayudas.dinero(total);
}

// ----------------------------------------------------------------------------
// Así se usó tu donación
// ----------------------------------------------------------------------------
function mostrarImpacto() {
  var contenedor = Ayudas.id('imp-lista');
  Ayudas.vaciar(contenedor);
  Ayudas.id('imp-vacio').hidden = reportes.length > 0;

  var nuevos = 0;
  for (var i = 0; i < reportes.length; i++) {
    if (!reportes[i].visto) {
      nuevos = nuevos + 1;
    }
    contenedor.appendChild(crearTarjetaReporte(reportes[i]));
  }
  Ayudas.id('tab-impacto').textContent = nuevos > 0 ? 'Así se usó tu donación (' + nuevos + ')' : 'Así se usó tu donación';
}

function crearTarjetaReporte(r) {
  var tarjeta = Ayudas.crear('article', 'tarjeta');
  tarjeta.appendChild(Ayudas.crear('h3', '', r.centro));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', Ayudas.fecha(r.creado_en)));
  tarjeta.appendChild(Ayudas.crear('p', '', r.mensaje));

  var galeria = Ayudas.crear('div', 'galeria');
  for (var i = 0; i < r.fotos.length; i++) {
    var foto = document.createElement('img');
    foto.src = Ayudas.urlArchivo(r.fotos[i]);
    foto.alt = 'Foto enviada por el centro';
    galeria.appendChild(foto);
  }
  if (r.fotos.length > 0) {
    tarjeta.appendChild(galeria);
  }

  var botones = Ayudas.crear('div', 'botones');
  var gracias = Ayudas.crear('button', 'btn', r.gracias_enviado ? 'Gracias enviado' : 'Dar las gracias');
  gracias.type = 'button';
  gracias.disabled = r.gracias_enviado;
  gracias.addEventListener('click', function () {
    Sesion.pedir('POST', '/api/donante/impacto/' + r.id + '/gracias', {}, function (error) {
      if (error) { Ayudas.aviso(error); return; }
      cargarTodo();
    });
  });
  var denunciar = Ayudas.crear('button', 'btn claro', 'Reportar');
  denunciar.type = 'button';
  denunciar.addEventListener('click', function () {
    var motivo = window.prompt('¿Por qué quieres reportar este mensaje? (opcional)', '');
    if (motivo === null) { return; }
    Sesion.pedir('POST', '/api/donante/impacto/' + r.id + '/denunciar', { motivo: motivo }, function (error) {
      if (error) { Ayudas.aviso(error); return; }
      cargarTodo();
    });
  });
  botones.appendChild(gracias);
  botones.appendChild(denunciar);
  tarjeta.appendChild(botones);
  return tarjeta;
}

// ----------------------------------------------------------------------------
// Centros de acopio
// ----------------------------------------------------------------------------
function mostrarCentros() {
  var contenedor = Ayudas.id('centros-lista');
  Ayudas.vaciar(contenedor);

  for (var i = 0; i < centros.length; i++) {
    var c = centros[i];
    var tarjeta = Ayudas.crear('article', 'tarjeta');
    tarjeta.appendChild(Ayudas.crear('span', 'badge', c.tipo));
    tarjeta.appendChild(Ayudas.crear('h3', '', c.nombre));
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Ubicación: ' + c.ubicacion));
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Horario de recepción: ' + c.horario));
    if (c.insumos.length > 0) {
      tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Necesitan: ' + c.insumos.join(', ')));
    }
    var boton = Ayudas.crear('button', 'btn', 'Donar aquí');
    boton.type = 'button';
    boton.addEventListener('click', crearAccionDonar(c.id));
    tarjeta.appendChild(boton);
    contenedor.appendChild(tarjeta);
  }
}

// Devuelve la función que abre la ventana de donar con ese centro ya elegido.
function crearAccionDonar(idCentro) {
  return function () {
    Ayudas.abrir('d-donar');
    campoCentro.value = idCentro;
    campoCentro.dispatchEvent(new Event('change'));
  };
}

// ----------------------------------------------------------------------------
// Rachas, logros y tabla anual
// ----------------------------------------------------------------------------
// Número de semana: sirve para saber si dos fechas están en semanas seguidas.
function numeroDeSemana(fecha) {
  var lunesBase = new Date(2024, 0, 1).getTime();   // el 1 de enero de 2024 fue lunes
  return Math.floor((fecha.getTime() - lunesBase) / (7 * 24 * 60 * 60 * 1000));
}

function mostrarLogros() {
  var anio = new Date().getFullYear();
  var semanas = {};
  var entregados = 0;
  var mesesTotales = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  for (var i = 0; i < donaciones.length; i++) {
    for (var j = 0; j < donaciones[i].articulos.length; j++) {
      var a = donaciones[i].articulos[j];
      if (a.estado !== 'entregado' || !a.entregado_en) {
        continue;
      }
      var fecha = new Date(a.entregado_en);
      entregados = entregados + a.cantidad;
      semanas[numeroDeSemana(fecha)] = true;
      if (fecha.getFullYear() === anio) {
        mesesTotales[fecha.getMonth()] = mesesTotales[fecha.getMonth()] + a.cantidad;
      }
    }
  }

  // Racha: semanas seguidas con al menos una entrega confirmada (si esta semana aún no hay, se cuenta desde la anterior).
  var semana = numeroDeSemana(new Date());
  if (!semanas[semana]) {
    semana = semana - 1;
  }
  var racha = 0;
  while (semanas[semana]) {
    racha = racha + 1;
    semana = semana - 1;
  }
  Ayudas.id('racha-n').textContent = racha;
  var cuadros = document.querySelectorAll('.dias i');
  for (var k = 0; k < cuadros.length; k++) {
    cuadros[k].style.background = k < racha ? 'var(--azul-500)' : '';
  }

  var dineroConfirmado = false;
  for (var m = 0; m < transferencias.length; m++) {
    if (transferencias[m].estado === 'confirmada') {
      dineroConfirmado = true;
    }
  }
  var lista = [
    ['Primera entrega programada', donaciones.length >= 1],
    ['Primera entrega confirmada', entregados >= 1],
    ['10 artículos donados', entregados >= 10],
    ['50 artículos donados', entregados >= 50],
    ['Racha de 2 semanas', racha >= 2],
    ['Racha de 4 semanas', racha >= 4],
    ['Primera donación en dinero confirmada', dineroConfirmado]
  ];
  var cajaLogros = Ayudas.id('logros');
  Ayudas.vaciar(cajaLogros);
  for (var n = 0; n < lista.length; n++) {
    cajaLogros.appendChild(Ayudas.crear('span', 'logro' + (lista[n][1] ? ' on' : ''), (lista[n][1] ? '★ ' : '☆ ') + lista[n][0]));
  }

  Ayudas.id('anio').textContent = anio;
  var cuerpo = Ayudas.id('anual');
  Ayudas.vaciar(cuerpo);
  for (var p = 0; p < 12; p++) {
    var fila = Ayudas.crear('tr');
    fila.appendChild(Ayudas.crear('td', '', Ayudas.MESES_LARGOS[p]));
    fila.appendChild(Ayudas.crear('td', '', mesesTotales[p]));
    cuerpo.appendChild(fila);
  }
}

// ----------------------------------------------------------------------------
// Mi perfil
// ----------------------------------------------------------------------------
var camposPerfil = [
  { campo: Ayudas.id('p-nombre'), revisar: function () { return Validar.nombrePersona(Ayudas.id('p-nombre').value, 'Nombre', 80); } },
  { campo: Ayudas.id('p-ap'), revisar: function () { return Validar.nombrePersona(Ayudas.id('p-ap').value, 'Apellido paterno', 80); } },
  { campo: Ayudas.id('p-am'), revisar: function () { return Validar.nombrePersona(Ayudas.id('p-am').value, 'Apellido materno', 80); } },
  { campo: Ayudas.id('p-fecha'), revisar: function () { return Validar.fechaNacimiento(Ayudas.id('p-fecha').value); } },
  { campo: Ayudas.id('p-ubic'), revisar: function () { return Validar.ubicacion(Ayudas.id('p-ubic').value, 'Ubicación', 150); } },
  { campo: Ayudas.id('p-tel'), revisar: function () { return Validar.telefono(Ayudas.id('p-tel').value, false); } }
];
Ayudas.vigilarCampos(camposPerfil);

// Muestra la foto (o las iniciales) en el círculo del perfil.
function mostrarFotoPerfil() {
  var caja = Ayudas.id('pf-foto');
  Ayudas.vaciar(caja);
  if (perfil.foto_id) {
    var imagen = document.createElement('img');
    imagen.src = Ayudas.urlArchivo(perfil.foto_id) + '?v=' + Date.now();
    imagen.alt = 'Foto de perfil';
    imagen.style.width = '100%';
    imagen.style.height = '100%';
    imagen.style.objectFit = 'cover';
    imagen.style.borderRadius = '50%';
    caja.appendChild(imagen);
  } else {
    caja.textContent = Ayudas.iniciales(perfil.nombre);
  }
}

Ayudas.alAbrir['d-perfil'] = function () {
  Sesion.pedir('GET', '/api/donante/perfil', null, function (error, datos) {
    if (error) {
      Ayudas.aviso(error);
      return;
    }
    perfil = datos.perfil;
    Ayudas.id('p-nombre').value = perfil.nombre;
    Ayudas.id('p-ap').value = perfil.apellido_paterno;
    Ayudas.id('p-am').value = perfil.apellido_materno;
    Ayudas.id('p-fecha').value = String(perfil.fecha_nacimiento).substring(0, 10);
    Ayudas.id('p-correo').value = perfil.correo;
    Ayudas.id('p-ubic').value = perfil.ubicacion;
    Ayudas.id('p-tel').value = perfil.telefono || '';
    mostrarFotoPerfil();
  });
};

Ayudas.id('pf-cancelar').addEventListener('click', function () { Ayudas.cerrar('d-perfil'); });

Ayudas.id('f-perfil').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = formulario.querySelector('button[type=submit]');
  Sesion.aviso(formulario, '');
  if (!Ayudas.revisarCampos(camposPerfil)) {
    return;
  }
  Ayudas.ocupado(boton, true);
  Sesion.pedir('PUT', '/api/donante/perfil', {
    nombre: Ayudas.id('p-nombre').value,
    apellido_paterno: Ayudas.id('p-ap').value,
    apellido_materno: Ayudas.id('p-am').value,
    fecha_nacimiento: Ayudas.id('p-fecha').value,
    ubicacion: Ayudas.id('p-ubic').value,
    telefono: Ayudas.id('p-tel').value
  }, function (error) {
    Ayudas.ocupado(boton, false);
    if (error) {
      Sesion.aviso(formulario, error);
      return;
    }
    var nombre = Validar.limpiar(Ayudas.id('p-nombre').value);
    Ayudas.id('u-nombre').textContent = nombre;
    Ayudas.id('h-nombre').textContent = nombre;
    Ayudas.id('u-ini').textContent = Ayudas.iniciales(nombre);
    Ayudas.cerrar('d-perfil');
    Ayudas.mensajeTemporal('Guardamos tus cambios.');
  });
});

// Cambiar la foto.
Ayudas.id('pf-archivo').addEventListener('change', function (evento) {
  var archivo = evento.target.files[0];
  Validar.revisarArchivo(archivo, Validar.TIPOS_IMAGEN, true, function (mensaje) {
    if (mensaje !== '') {
      window.alert(mensaje);
      return;
    }
    Sesion.subirArchivo('foto_donante', archivo, function (error) {
      if (error) {
        window.alert(error);
        return;
      }
      Ayudas.alAbrir['d-perfil']();
    });
  });
});

Ayudas.id('pf-quitar').addEventListener('click', function () {
  Sesion.pedir('DELETE', '/api/donante/foto', null, function (error) {
    if (error) {
      window.alert(error);
      return;
    }
    Ayudas.alAbrir['d-perfil']();
  });
});

// Cambiar la contraseña.
var camposPassword = [
  { campo: Ayudas.id('pw-act'), revisar: function () { return Ayudas.id('pw-act').value === '' ? 'Contraseña actual: es obligatoria.' : ''; } },
  { campo: Ayudas.id('pw-new'), revisar: function () { return Validar.contrasena(Ayudas.id('pw-new').value); } },
  { campo: Ayudas.id('pw-new2'), revisar: function () { return Validar.confirmacion(Ayudas.id('pw-new').value, Ayudas.id('pw-new2').value); } }
];
Ayudas.vigilarCampos(camposPassword);

Ayudas.id('f-pass').addEventListener('submit', function (evento) {
  evento.preventDefault();
  var formulario = evento.target;
  var boton = formulario.querySelector('button[type=submit]');
  Sesion.aviso(formulario, '');
  if (!Ayudas.revisarCampos(camposPassword)) {
    return;
  }
  Ayudas.ocupado(boton, true);
  Sesion.pedir('PUT', '/api/cuenta/password', {
    actual: Ayudas.id('pw-act').value,
    nueva: Ayudas.id('pw-new').value,
    nueva2: Ayudas.id('pw-new2').value
  }, function (error) {
    Ayudas.ocupado(boton, false);
    if (error) {
      Sesion.aviso(formulario, error);
      return;
    }
    formulario.reset();
    Sesion.aviso(formulario, 'Contraseña actualizada.');
  });
});

// Eliminar la cuenta.
Ayudas.id('pf-eliminar').addEventListener('click', function () {
  if (!window.confirm('Se borrarán tu perfil, tu inventario y tu historial. ¿Seguro que quieres eliminar tu cuenta?')) {
    return;
  }
  var clave = window.prompt('Para confirmar, escribe tu contraseña:', '');
  if (clave === null || clave === '') {
    return;
  }
  Sesion.pedir('DELETE', '/api/cuenta', { password: clave }, function (error) {
    if (error) {
      window.alert(error);
      return;
    }
    location.replace('index.html');
  });
});

// ----------------------------------------------------------------------------
// Recomendaciones y reportes de errores
// ----------------------------------------------------------------------------
function conectarSoporte(idFormulario, idCampo, tipo, idVentana) {
  Ayudas.id(idFormulario).addEventListener('submit', function (evento) {
    evento.preventDefault();
    var formulario = evento.target;
    var campo = Ayudas.id(idCampo);
    var boton = formulario.querySelector('button[type=submit]');
    Sesion.aviso(formulario, '');

    var mensaje = Validar.textoLibre(campo.value, { etiqueta: 'Mensaje', minimo: 5, maximo: 1000, obligatorio: true });
    if (mensaje !== '') {
      Sesion.aviso(formulario, mensaje);
      return;
    }
    Ayudas.ocupado(boton, true);
    Sesion.pedir('POST', '/api/soporte', { tipo: tipo, mensaje: campo.value }, function (error) {
      Ayudas.ocupado(boton, false);
      if (error) {
        Sesion.aviso(formulario, error);
        return;
      }
      formulario.reset();
      Ayudas.cerrar(idVentana);
      Ayudas.mensajeTemporal('¡Gracias! Recibimos tu mensaje.');
    });
  });
}
conectarSoporte('d-reco-form', 'r-t', 'recomendacion', 'd-reco');
conectarSoporte('d-error-form', 'e-t', 'error', 'd-error');
