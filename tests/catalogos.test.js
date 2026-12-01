// Prueba de src/catalogos.js con una base de datos simulada (no necesita conexión).
var test = require('node:test');
var assert = require('node:assert');
var path = require('path');

// Se coloca una "base falsa" antes de cargar src/catalogos.js.
var rutaDb = require.resolve('../src/db');
var consultas = [];
require.cache[rutaDb] = {
  id: rutaDb, filename: rutaDb, loaded: true,
  exports: {
    query: async function (texto, parametros) {
      consultas.push({ texto: texto, parametros: parametros });
      if (texto.indexOf('FROM categorias ORDER') !== -1) {
        return { rows: [{ id: 1, nombre: 'Ropa' }, { id: 7, nombre: 'Alimentos' }] };
      }
      if (texto.indexOf('FROM tipos_articulo ORDER') !== -1) {
        return { rows: [{ id: 1, categoria_id: 1, nombre: 'Camisa' }, { id: 50, categoria_id: 7, nombre: 'Pasta' }] };
      }
      if (texto.indexOf('FROM tipos_centro WHERE') !== -1) {
        return { rows: parametros[0] === 1 ? [{}] : [] };
      }
      return { rows: [] };
    }
  }
};
var catalogos = require('../src/catalogos');

test('listarCategorias agrupa los artículos y marca Alimentos', async function () {
  var lista = await catalogos.listarCategorias();
  assert.strictEqual(lista.length, 2);
  assert.strictEqual(lista[0].articulos[0].nombre, 'Camisa');
  assert.strictEqual(lista[0].exigeCaducidad, false);
  assert.strictEqual(lista[1].exigeCaducidad, true);
  assert.strictEqual(lista[1].articulos[0].nombre, 'Pasta');
});

test('tipoCentroExiste usa parámetros y distingue ids', async function () {
  assert.strictEqual(await catalogos.tipoCentroExiste(1), true);
  assert.strictEqual(await catalogos.tipoCentroExiste(99), false);
  var ultima = consultas[consultas.length - 1];
  assert.ok(ultima.texto.indexOf('$1') !== -1);
  assert.deepStrictEqual(ultima.parametros, [99]);
});
