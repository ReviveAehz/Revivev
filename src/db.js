// Conexión a PostgreSQL (Supabase) mediante un pool de conexiones del paquete pg.
// Un Pool reutiliza hasta 5 conexiones abiertas. No se abre una conexión por consulta
// porque es lento y el plan gratuito de Supabase permite pocas conexiones.
// La dirección de la base se lee de DATABASE_URL (archivo .env).
require('./entorno');
var fs = require('fs');
var pg = require('pg');

// PostgreSQL devuelve los números y las fechas como texto; aquí se convierten a tipos de JavaScript.
pg.types.setTypeParser(1700, function (valor) { return parseFloat(valor); });  // NUMERIC -> número
pg.types.setTypeParser(20, function (valor) { return parseInt(valor, 10); });  // BIGINT -> número
pg.types.setTypeParser(1082, function (valor) { return valor; });              // DATE -> 'AAAA-MM-DD'

// Si no existe DATABASE_URL se usa una base local (solo para desarrollo).
var URL_LOCAL = 'postgresql://postgres@localhost:5432/revive';
var direccion = new URL(process.env.DATABASE_URL || URL_LOCAL);
var esLocal = (direccion.hostname === 'localhost' || direccion.hostname === '127.0.0.1');

// El SSL se configura en el pool, por eso se quita de la dirección.
direccion.searchParams.delete('sslmode');

// SSL es el cifrado de la conexión: protege la contraseña y los datos mientras viajan por Internet.
// Solo se puede desactivar en una base local.
function configuracionSsl() {
  if (process.env.BD_SSL === 'desactivado' || (esLocal && !process.env.BD_SSL)) {
    return false;
  }
  if (process.env.BD_CERTIFICADO_CA) {
    return { ca: fs.readFileSync(process.env.BD_CERTIFICADO_CA, 'utf8'), rejectUnauthorized: true };
  }
  return { rejectUnauthorized: false };
}

var pool = new pg.Pool({
  connectionString: direccion.toString(),
  ssl: configuracionSsl(),
  max: 5,
  connectionTimeoutMillis: 10000
});

// Un error en una conexión inactiva no debe detener el servidor.
pool.on('error', function (error) {
  console.error('Error en la conexión con PostgreSQL:', error.message);
});

// Todos los archivos del servidor usan este mismo pool: db.query(texto, parametros).
module.exports = pool;
