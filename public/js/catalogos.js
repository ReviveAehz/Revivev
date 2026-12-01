// Cargador de catálogos para el navegador.
// Los catálogos (tipos de centro, categorías y artículos) viven en la base de datos.
// Este archivo los pide al servidor (GET /api/catalogos) y llena las listas desplegables.
//
// Uso en una página:
//   Catalogos.cargar(function (error) {
//     if (error) { ...mostrar el mensaje... return; }
//     Catalogos.llenarTiposCentro(document.getElementById('tipo-centro'));
//   });

var Catalogos = {};

// Aquí se guardan los datos que responde el servidor.
Catalogos.tiposCentro = [];   // [{ id, nombre }]
Catalogos.categorias = [];    // [{ id, nombre, exigeCaducidad, articulos: [{ id, nombre }] }]
Catalogos.cargado = false;

// Pide los catálogos al servidor. Cuando termina llama a callback(error).
Catalogos.cargar = function (callback) {
  // Si ya se cargaron no se vuelven a pedir.
  if (Catalogos.cargado) {
    callback(null);
    return;
  }

  fetch('/api/catalogos')
    .then(function (respuesta) {
      if (!respuesta.ok) {
        throw new Error('El servidor respondió ' + respuesta.status);
      }
      return respuesta.json();
    })
    .then(function (datos) {
      Catalogos.tiposCentro = datos.tiposCentro;
      Catalogos.categorias = datos.categorias;
      Catalogos.cargado = true;
      callback(null);
    })
    .catch(function (error) {
      callback(error);
    });
};

// Crea una opción para una lista desplegable.
Catalogos.crearOpcion = function (valor, texto) {
  var opcion = document.createElement('option');
  opcion.value = valor;
  opcion.textContent = texto;   // textContent (y no innerHTML) evita que se interprete código HTML
  return opcion;
};

// Llena una lista desplegable con los tipos de centro.
Catalogos.llenarTiposCentro = function (select) {
  select.innerHTML = '';
  select.appendChild(Catalogos.crearOpcion('', 'Selecciona un tipo'));
  for (var i = 0; i < Catalogos.tiposCentro.length; i++) {
    var tipo = Catalogos.tiposCentro[i];
    select.appendChild(Catalogos.crearOpcion(tipo.id, tipo.nombre));
  }
};

// Llena una lista desplegable con las categorías de artículos.
Catalogos.llenarCategorias = function (select) {
  select.innerHTML = '';
  select.appendChild(Catalogos.crearOpcion('', 'Selecciona una categoría'));
  for (var i = 0; i < Catalogos.categorias.length; i++) {
    var categoria = Catalogos.categorias[i];
    select.appendChild(Catalogos.crearOpcion(categoria.id, categoria.nombre));
  }
};

// Busca una categoría por su id (devuelve null si no existe).
Catalogos.buscarCategoria = function (idCategoria) {
  for (var i = 0; i < Catalogos.categorias.length; i++) {
    if (String(Catalogos.categorias[i].id) === String(idCategoria)) {
      return Catalogos.categorias[i];
    }
  }
  return null;
};

// Llena una lista desplegable con los artículos de la categoría elegida.
Catalogos.llenarArticulos = function (select, idCategoria) {
  select.innerHTML = '';
  select.appendChild(Catalogos.crearOpcion('', 'Selecciona un artículo'));

  var categoria = Catalogos.buscarCategoria(idCategoria);
  if (categoria === null) {
    return;
  }
  for (var i = 0; i < categoria.articulos.length; i++) {
    select.appendChild(Catalogos.crearOpcion(categoria.articulos[i].id, categoria.articulos[i].nombre));
  }
};

// Responde si la categoría exige fecha de caducidad (los alimentos).
Catalogos.exigeCaducidad = function (idCategoria) {
  var categoria = Catalogos.buscarCategoria(idCategoria);
  if (categoria === null) {
    return false;
  }
  return categoria.exigeCaducidad === true;
};
