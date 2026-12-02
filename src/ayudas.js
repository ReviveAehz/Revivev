// Funciones pequeñas que usan varias rutas.
var db = require('./db');
var Validar = require('../public/js/validaciones');

// Devuelve el primer mensaje de error de una lista (o '' si todos están vacíos).
function primerError(mensajes) {
  for (var i = 0; i < mensajes.length; i++) {
    if (mensajes[i] !== '') {
      return mensajes[i];
    }
  }
  return '';
}

// Responde true si el valor es un identificador uuid (así se identifican las cuentas).
function esUuid(valor) {
  return typeof valor === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

// Convierte un valor en un número entero positivo, o devuelve 0 si no lo es.
function aEntero(valor) {
  var texto = String(valor === undefined || valor === null ? '' : valor);
  if (Validar.idNumerico(texto, 'x') !== '') {
    return 0;
  }
  return parseInt(texto, 10);
}

// Ejecuta varias consultas como una sola transacción: o se guardan todas o no se guarda ninguna.
// Uso: await enTransaccion(async function (cliente) { await cliente.query(...); });
async function enTransaccion(funcion) {
  var cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    var resultado = await funcion(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK').catch(function () {});
    throw error;
  } finally {
    cliente.release();
  }
}

// Traduce un error de PostgreSQL a un mensaje para la persona (o null si es un error inesperado).
//   23505 dato repetido, 23514 no cumple un CHECK, 23503 llave foránea,
//   P0001 lo rechazó un trigger (su mensaje ya está escrito en español).
function traducirErrorBd(error) {
  if (error.code === 'P0001') {
    return { codigo: 400, mensaje: error.message };
  }
  if (error.code === '23505') {
    return { codigo: 409, mensaje: 'Ese dato ya está registrado.' };
  }
  if (error.code === '23514') {
    return { codigo: 400, mensaje: 'Alguno de los datos no cumple las reglas del sistema.' };
  }
  if (error.code === '23503') {
    return { codigo: 409, mensaje: 'Esa operación no se puede hacer porque hay información relacionada.' };
  }
  if (error.code === '22P02' || error.code === '22007' || error.code === '22008' || error.code === '22003') {
    return { codigo: 400, mensaje: 'Alguno de los datos no es válido.' };
  }
  return null;
}

// Responde al navegador con el error. Si es un error conocido de la base lo explica;
// si no, se lo pasa al manejador general de server.js (que responde 500).
function manejarError(res, next, error) {
  var conocido = traducirErrorBd(error);
  if (conocido) {
    return res.status(conocido.codigo).json({ error: conocido.mensaje });
  }
  next(error);
}

module.exports = {
  primerError: primerError,
  esUuid: esUuid,
  aEntero: aEntero,
  enTransaccion: enTransaccion,
  traducirErrorBd: traducirErrorBd,
  manejarError: manejarError
};
