// centros.js
// Página pública "Centros de acopio": pide la lista al servidor (GET /api/centros)
// y permite buscar por nombre, ubicación o insumo y filtrar por tipo.
Ayudas.activarMenu();

var campoBuscar = Ayudas.id('f-buscar');
var campoTipo = Ayudas.id('f-tipo');
var lista = Ayudas.id('lista');
var centros = [];
var cargado = false;

// Muestra los centros que cumplen la búsqueda y el tipo elegido.
function mostrar() {
  var texto = Validar.limpiar(campoBuscar.value).toLowerCase();
  var tipo = campoTipo.value;
  var visibles = 0;

  Ayudas.vaciar(lista);

  for (var i = 0; i < centros.length; i++) {
    var c = centros[i];
    var paraBuscar = (c.nombre + ' ' + c.ubicacion + ' ' + c.insumos.join(' ')).toLowerCase();

    if (tipo !== '' && c.tipo !== tipo) {
      continue;
    }
    if (texto !== '' && paraBuscar.indexOf(texto) === -1) {
      continue;
    }
    visibles = visibles + 1;
    lista.appendChild(crearTarjeta(c));
  }

  if (!cargado) {
    return;
  }
  var vacio = Ayudas.id('f-vacio');
  vacio.textContent = centros.length > 0 ? 'No encontramos centros con esa búsqueda.' : 'Todavía no hay centros aprobados.';
  vacio.hidden = visibles > 0;
  Ayudas.id('f-cuenta').textContent = visibles + ' centro(s) encontrado(s)';
}

// Arma la tarjeta de un centro.
function crearTarjeta(c) {
  var tarjeta = Ayudas.crear('article', 'tarjeta');
  tarjeta.appendChild(Ayudas.crear('span', 'badge', c.tipo));
  tarjeta.appendChild(Ayudas.crear('h3', '', c.nombre));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Ubicación: ' + c.ubicacion));
  tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Horario de recepción: ' + c.horario));

  if (c.descripcion) {
    tarjeta.appendChild(Ayudas.crear('p', '', c.descripcion));
  }

  if (c.insumos.length > 0) {
    tarjeta.appendChild(Ayudas.crear('h4', '', 'Lo que necesitan ahora'));
    var ul = Ayudas.crear('ul', 'necesita');
    for (var i = 0; i < c.insumos.length; i++) {
      var li = Ayudas.crear('li');
      li.appendChild(Ayudas.crear('span', '', c.insumos[i]));
      li.appendChild(Ayudas.crear('b', '', 'Urgente'));
      ul.appendChild(li);
    }
    tarjeta.appendChild(ul);
  }

  var contacto = [];
  if (c.contactos.telefono) { contacto.push(c.contactos.telefono); }
  if (c.contactos.correo) { contacto.push(c.contactos.correo); }
  if (contacto.length > 0) {
    tarjeta.appendChild(Ayudas.crear('p', 'meta', 'Contacto: ' + contacto.join(' · ')));
  }

  var web = Ayudas.enlaceSeguro(c.contactos.web || '');
  if (web !== '') {
    var enlace = Ayudas.crear('a', '', 'Página web');
    enlace.href = web;
    enlace.target = '_blank';
    enlace.rel = 'noopener';
    tarjeta.appendChild(enlace);
  }

  var donar = Ayudas.crear('a', 'btn', 'Quiero donar aquí');
  donar.href = 'index.html#usuarios';
  tarjeta.appendChild(donar);
  return tarjeta;
}

campoBuscar.addEventListener('input', mostrar);
campoTipo.addEventListener('change', mostrar);

// Se carga la lista de tipos y la de centros desde el servidor.
Ayudas.id('f-cuenta').textContent = 'Cargando centros…';

Catalogos.cargar(function (errorCatalogo) {
  if (!errorCatalogo) {
    for (var i = 0; i < Catalogos.tiposCentro.length; i++) {
      campoTipo.appendChild(Catalogos.crearOpcion(Catalogos.tiposCentro[i].nombre, Catalogos.tiposCentro[i].nombre));
    }
  }
});

Sesion.pedir('GET', '/api/centros', null, function (error, datos) {
  var vacio = Ayudas.id('f-vacio');
  if (error) {
    Ayudas.id('f-cuenta').textContent = '';
    vacio.textContent = 'No pudimos cargar los centros. Intenta de nuevo.';
    vacio.hidden = false;
    return;
  }
  centros = datos.centros;
  cargado = true;
  mostrar();
});

// Si ya inició sesión, el botón de la barra lleva a su panel.
Sesion.consultar(function (usuario) {
  if (usuario === null) {
    return;
  }
  var boton = document.querySelector('.nav-acciones a.btn');
  boton.textContent = 'Mi panel';
  boton.href = Sesion.paginaDe(usuario.rol);
});
