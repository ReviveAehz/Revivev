// Consultas a los catálogos guardados en la base de datos.
// Las usan las rutas para comprobar que lo que manda el navegador existe de verdad
// (el navegador se puede manipular, por eso el servidor siempre lo vuelve a comprobar).
var db = require('./db');

// Devuelve los tipos de centro: [{ id, nombre }]
async function listarTiposCentro() {
  var resultado = await db.query('SELECT id, nombre FROM tipos_centro ORDER BY id');
  return resultado.rows;
}

// Devuelve las categorías, cada una con sus artículos:
// [{ id, nombre, exigeCaducidad, articulos: [{ id, nombre }] }]
async function listarCategorias() {
  var categorias = await db.query('SELECT id, nombre FROM categorias ORDER BY id');
  var articulos = await db.query('SELECT id, categoria_id, nombre FROM tipos_articulo ORDER BY id');

  var lista = [];
  for (var i = 0; i < categorias.rows.length; i++) {
    var categoria = categorias.rows[i];
    var suyos = [];

    for (var j = 0; j < articulos.rows.length; j++) {
      if (articulos.rows[j].categoria_id === categoria.id) {
        suyos.push({ id: articulos.rows[j].id, nombre: articulos.rows[j].nombre });
      }
    }

    lista.push({
      id: categoria.id,
      nombre: categoria.nombre,
      exigeCaducidad: categoria.nombre === 'Alimentos',
      articulos: suyos
    });
  }
  return lista;
}

// Responde true si el tipo de centro existe.
async function tipoCentroExiste(id) {
  var resultado = await db.query('SELECT 1 FROM tipos_centro WHERE id = $1', [id]);
  return resultado.rows.length > 0;
}

// Responde true si el tipo de artículo existe.
async function articuloExiste(id) {
  var resultado = await db.query('SELECT 1 FROM tipos_articulo WHERE id = $1', [id]);
  return resultado.rows.length > 0;
}

// Responde true si el artículo es de la categoría Alimentos (exige fecha de caducidad).
async function articuloExigeCaducidad(id) {
  var resultado = await db.query(
    "SELECT 1 FROM tipos_articulo t JOIN categorias c ON c.id = t.categoria_id " +
    "WHERE t.id = $1 AND c.nombre = 'Alimentos'",
    [id]
  );
  return resultado.rows.length > 0;
}

module.exports = {
  listarTiposCentro: listarTiposCentro,
  listarCategorias: listarCategorias,
  tipoCentroExiste: tipoCentroExiste,
  articuloExiste: articuloExiste,
  articuloExigeCaducidad: articuloExigeCaducidad
};
