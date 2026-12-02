// Rutas para "Olvidé mi contraseña" (no necesitan sesión).
//   POST /api/recuperar/solicitar   { correo }                          envía un código al correo
//   POST /api/recuperar/confirmar   { correo, codigo, nueva, nueva2 }   cambia la contraseña con ese código
//
// Cómo funciona:
//   1. La persona escribe su correo. El servidor crea un código de 8 dígitos, guarda SOLO su hash
//      (SHA-256) en la tabla restablecer_contrasena y manda el código por correo. Dura 15 minutos.
//   2. La persona escribe el código y la contraseña nueva. Si el hash coincide, no está usado
//      y no ha expirado, se cambia la contraseña y el código queda marcado como usado.
// La respuesta de "solicitar" es SIEMPRE la misma exista o no el correo, para no revelar qué correos están registrados.
var express = require('express');
var bcrypt = require('bcryptjs');
var crypto = require('crypto');

var db = require('../db');
var Validar = require('../../public/js/validaciones');
var correo = require('../correo');
var limites = require('../limites');
var ayudas = require('../ayudas');

var router = express.Router();

var MINUTOS_DE_VIDA = 15;
var MENSAJE_GENERICO = 'Si el correo está registrado, te enviamos un código. Revisa tu bandeja (y la carpeta de spam).';

function error(res, codigo, mensaje) {
  return res.status(codigo).json({ error: mensaje });
}

// Hash SHA-256 del código (64 caracteres en hexadecimal).
function hashDelCodigo(codigo) {
  return crypto.createHash('sha256').update(codigo).digest('hex');
}

// Código de 8 dígitos generado con un generador seguro (no con Math.random).
function crearCodigo() {
  var numero = crypto.randomInt(0, 100000000);
  var texto = String(numero);
  while (texto.length < 8) {
    texto = '0' + texto;
  }
  return texto;
}

// ---------- Paso 1: pedir el código ----------
router.post('/recuperar/solicitar', limites.limiteRecuperar, async function (req, res, next) {
  var c = req.body || {};
  var mensaje = Validar.correo(c.correo);
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }
  var direccion = Validar.normalizarCorreo(c.correo);

  try {
    var usuario = await db.query('SELECT id FROM usuarios WHERE correo = $1', [direccion]);
    if (usuario.rows.length > 0) {
      var codigo = crearCodigo();
      var id = usuario.rows[0].id;

      // Los códigos anteriores sin usar dejan de servir.
      await db.query('UPDATE restablecer_contrasena SET usado = true WHERE usuario_id = $1 AND NOT usado', [id]);
      await db.query(
        "INSERT INTO restablecer_contrasena (usuario_id, codigo_hash, expira) VALUES ($1, $2, now() + ($3 || ' minutes')::interval)",
        [id, hashDelCodigo(codigo), String(MINUTOS_DE_VIDA)]
      );

      try {
        await correo.enviarCorreo({
          para: direccion,
          asunto: 'Revive: código para cambiar tu contraseña',
          texto: 'Hola,\n\nTu código para cambiar la contraseña de Revive es: ' + codigo + '\n\n' +
            'Dura ' + MINUTOS_DE_VIDA + ' minutos. Si no lo pediste tú, ignora este mensaje: tu contraseña no cambia.\n\nEquipo Revive'
        });
      } catch (e) {
        // Si el correo falla no se avisa a la persona (no debe poder distinguir si el correo existe).
        console.error('No se pudo enviar el código de recuperación:', e.message);
      }
    }
    res.json({ ok: true, mensaje: MENSAJE_GENERICO });
  } catch (e) {
    next(e);
  }
});

// ---------- Paso 2: cambiar la contraseña ----------
router.post('/recuperar/confirmar', limites.limiteRecuperar, async function (req, res, next) {
  var c = req.body || {};
  var codigo = typeof c.codigo === 'string' ? c.codigo.trim() : '';
  var nueva = typeof c.nueva === 'string' ? c.nueva : '';
  var nueva2 = typeof c.nueva2 === 'string' ? c.nueva2 : '';

  var mensaje = ayudas.primerError([
    Validar.correo(c.correo),
    /^[0-9]{8}$/.test(codigo) ? '' : 'Código: debe tener 8 dígitos.',
    Validar.contrasena(nueva),
    Validar.confirmacion(nueva, nueva2)
  ]);
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }
  var direccion = Validar.normalizarCorreo(c.correo);

  try {
    var buscado = await db.query(
      'SELECT r.id, r.usuario_id FROM restablecer_contrasena r JOIN usuarios u ON u.id = r.usuario_id ' +
      'WHERE u.correo = $1 AND r.codigo_hash = $2 AND NOT r.usado AND r.expira > now()',
      [direccion, hashDelCodigo(codigo)]
    );
    if (buscado.rows.length === 0) {
      return error(res, 400, 'El código no es correcto o ya expiró. Pide uno nuevo.');
    }

    var hash = await bcrypt.hash(nueva, 10);
    await db.query('UPDATE usuarios SET contrasena_hash = $1 WHERE id = $2', [hash, buscado.rows[0].usuario_id]);
    await db.query('UPDATE restablecer_contrasena SET usado = true WHERE usuario_id = $1', [buscado.rows[0].usuario_id]);
    // Se cierran las sesiones abiertas de esa cuenta (por si alguien más la tenía abierta).
    await db.query("DELETE FROM sesion WHERE datos->'usuario'->>'id' = $1", [buscado.rows[0].usuario_id]);

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;