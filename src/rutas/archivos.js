// Rutas de archivos (fotos y documentos). Los archivos se guardan DENTRO de la base de datos
// (tabla "archivos", columna bytea), no en carpetas del servidor.
//   POST /api/archivos        sube un archivo (necesita sesión)
//   GET  /api/archivos/:id    descarga un archivo (solo quien tiene permiso)
var express = require('express');

var db = require('../db');
var Validar = require('../../public/js/validaciones');
var permisos = require('../permisos');
var limites = require('../limites');

var router = express.Router();

// Para qué sirve cada archivo, qué rol lo puede subir y qué formatos acepta.
var PROPOSITOS = {
  foto_donante:          { rol: 'donante', tipos: Validar.TIPOS_IMAGEN },
  logo_centro:           { rol: 'centro',  tipos: Validar.TIPOS_IMAGEN },
  comprobante_domicilio: { rol: 'centro',  tipos: Validar.TIPOS_DOCUMENTO },
  identificacion:        { rol: 'centro',  tipos: Validar.TIPOS_DOCUMENTO },
  // Estos tres se suben primero y después se enlazan: la foto del reporte y el comprobante de la
  // transferencia quedan "sueltos" hasta que se envía el reporte o la transferencia; la imagen del
  // centro se agrega directo a su galería.
  comprobante_transferencia: { rol: 'donante', tipos: Validar.TIPOS_DOCUMENTO },
  foto_reporte:          { rol: 'centro',  tipos: Validar.TIPOS_IMAGEN },
  imagen_centro:         { rol: 'centro',  tipos: Validar.TIPOS_IMAGEN }
};

// Solo letras, números, punto, guion y espacio (así lo exige también la tabla archivos).
function limpiarNombre(nombre) {
  var limpio = nombre.replace(/[^A-Za-z0-9._ -]/g, '_');
  limpio = limpio.replace(/\.{2,}/g, '.');
  if (limpio.length > 100) {
    limpio = limpio.slice(limpio.length - 100);
  }
  return limpio;
}

// Cuántos números cabe en un archivo de 5 MB escrito en base64 (crece un tercio).
var MAXIMO_BASE64 = Math.ceil(Validar.MB_MAXIMOS * 1024 * 1024 * 4 / 3) + 4;

// ---------- Subir ----------
router.post('/archivos', permisos.exigirSesion, limites.limiteArchivos, async function (req, res, next) {
  var cuerpo = req.body || {};
  var usuario = req.session.usuario;

  // 1. ¿Para qué es el archivo y puede este rol subirlo?
  var propositos = Object.keys(PROPOSITOS);
  var mensaje = Validar.seleccion(cuerpo.proposito, propositos, 'el propósito del archivo');
  if (mensaje !== '') {
    return res.status(400).json({ error: mensaje });
  }
  var proposito = PROPOSITOS[cuerpo.proposito];
  if (proposito.rol !== usuario.rol) {
    return res.status(403).json({ error: 'No tienes permiso para subir ese tipo de archivo.' });
  }

  // 2. Los datos llegan como texto base64: se revisa que sea texto, que no sea enorme y que sea base64 de verdad.
  if (typeof cuerpo.datos !== 'string' || cuerpo.datos.length === 0) {
    return res.status(400).json({ error: 'Debes elegir un archivo.' });
  }
  if (cuerpo.datos.length > MAXIMO_BASE64) {
    return res.status(413).json({ error: 'El archivo supera el máximo de ' + Validar.MB_MAXIMOS + ' MB.' });
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cuerpo.datos)) {
    return res.status(400).json({ error: 'El archivo no tiene un formato válido.' });
  }
  if (typeof cuerpo.nombre !== 'string' || typeof cuerpo.tipo !== 'string') {
    return res.status(400).json({ error: 'El archivo no tiene un formato válido.' });
  }

  var bytes = Buffer.from(cuerpo.datos, 'base64');
  var nombre = limpiarNombre(cuerpo.nombre);

  // 3. Nombre, extensión, tipo y tamaño.
  mensaje = Validar.archivo(nombre, cuerpo.tipo, bytes.length, proposito.tipos, true);
  if (mensaje !== '') {
    return res.status(400).json({ error: mensaje });
  }

  // 4. Los primeros bytes deben coincidir con el tipo (un .exe renombrado a .jpg no pasa).
  var inicio = [];
  for (var i = 0; i < 12 && i < bytes.length; i++) {
    inicio.push(bytes[i]);
  }
  if (!Validar.firmaCorrecta(inicio, cuerpo.tipo)) {
    return res.status(400).json({ error: 'El contenido del archivo no corresponde a su tipo.' });
  }

  var cliente;
  try {
    cliente = await db.connect();
    await cliente.query('BEGIN');

    // Los documentos de un centro ya aprobado no se reemplazan.
    if (usuario.rol === 'centro') {
      var estado = await cliente.query('SELECT verificacion FROM centros WHERE usuario_id = $1', [usuario.id]);
      var esDocumento = (cuerpo.proposito === 'comprobante_domicilio' || cuerpo.proposito === 'identificacion');
      if (estado.rows.length === 0) {
        await cliente.query('ROLLBACK');
        cliente.release();
        return res.status(403).json({ error: 'No tienes permiso para subir ese tipo de archivo.' });
      }
      if (esDocumento && estado.rows[0].verificacion === 'aprobado') {
        await cliente.query('ROLLBACK');
        cliente.release();
        return res.status(403).json({ error: 'Tu centro ya fue verificado; sus documentos no se pueden cambiar.' });
      }
    }

    var nuevo = await cliente.query(
      'INSERT INTO archivos (usuario_id, nombre, tipo, tamano, datos) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [usuario.id, nombre, cuerpo.tipo, bytes.length, bytes]
    );
    var idNuevo = nuevo.rows[0].id;

    // Se guarda a dónde apunta el archivo y se borra el anterior (si había).
    var anterior = { rows: [] };
    if (cuerpo.proposito === 'comprobante_transferencia' || cuerpo.proposito === 'foto_reporte') {
      // Archivo suelto: no se enlaza a nada todavía.
    } else if (cuerpo.proposito === 'imagen_centro') {
      // El trigger de la base rechaza la imagen número 11.
      await cliente.query('INSERT INTO centro_imagenes (centro_id, archivo_id) VALUES ($1, $2)', [usuario.id, idNuevo]);
    } else if (cuerpo.proposito === 'foto_donante') {
      anterior = await cliente.query('SELECT foto_id AS id FROM donantes WHERE usuario_id = $1', [usuario.id]);
      await cliente.query('UPDATE donantes SET foto_id = $1 WHERE usuario_id = $2', [idNuevo, usuario.id]);
    } else if (cuerpo.proposito === 'logo_centro') {
      anterior = await cliente.query('SELECT logo_id AS id FROM centros WHERE usuario_id = $1', [usuario.id]);
      await cliente.query('UPDATE centros SET logo_id = $1 WHERE usuario_id = $2', [idNuevo, usuario.id]);
    } else if (cuerpo.proposito === 'comprobante_domicilio') {
      anterior = await cliente.query('SELECT comprobante_domicilio_id AS id FROM centro_documentos WHERE centro_id = $1', [usuario.id]);
      await cliente.query('UPDATE centro_documentos SET comprobante_domicilio_id = $1 WHERE centro_id = $2', [idNuevo, usuario.id]);
    } else {
      anterior = await cliente.query('SELECT identificacion_id AS id FROM centro_documentos WHERE centro_id = $1', [usuario.id]);
      await cliente.query('UPDATE centro_documentos SET identificacion_id = $1 WHERE centro_id = $2', [idNuevo, usuario.id]);
    }

    if (anterior.rows.length > 0 && anterior.rows[0].id !== null) {
      await cliente.query('DELETE FROM archivos WHERE id = $1 AND usuario_id = $2', [anterior.rows[0].id, usuario.id]);
    }

    await cliente.query('COMMIT');
    cliente.release();
    res.status(201).json({ ok: true, id: idNuevo });
  } catch (error) {
    if (cliente) {
      await cliente.query('ROLLBACK').catch(function () {});
      cliente.release();
    }
    if (error.code === 'P0001') {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  }
});

// ---------- Descargar ----------
// Pueden ver un archivo: su dueño, y cualquiera si es el logo de un centro ya aprobado.
// Los documentos de verificación (domicilio e identificación) solo los ve su dueño.
router.get('/archivos/:id', async function (req, res, next) {
  var mensaje = Validar.idNumerico(req.params.id, 'Archivo');
  if (mensaje !== '') {
    return res.status(400).json({ error: mensaje });
  }

  try {
    var resultado = await db.query(
      'SELECT usuario_id, nombre, tipo, datos FROM archivos WHERE id = $1',
      [parseInt(req.params.id, 10)]
    );
    if (resultado.rows.length === 0) {
      return res.status(404).json({ error: 'El archivo no existe.' });
    }
    var archivo = resultado.rows[0];

    var permitido = false;
    if (req.session.usuario && req.session.usuario.id === archivo.usuario_id) {
      permitido = true;
    }
    if (!permitido) {
      var publico = await db.query(
        "SELECT 1 FROM centros WHERE logo_id = $1 AND verificacion = 'aprobado' " +
        "UNION SELECT 1 FROM centro_imagenes i JOIN centros c ON c.usuario_id = i.centro_id " +
        "WHERE i.archivo_id = $1 AND c.verificacion = 'aprobado'",
        [parseInt(req.params.id, 10)]
      );
      permitido = publico.rows.length > 0;
    }
    if (!permitido && req.session.usuario) {
      // El comprobante de una transferencia lo ve su donante y el centro que la recibe;
      // las fotos de un mensaje de impacto las ve el donante al que van dirigidas.
      var relacionado = await db.query(
        'SELECT 1 FROM transferencias t JOIN cuentas_bancarias b ON b.id = t.cuenta_id ' +
        'WHERE t.comprobante_id = $1 AND (b.centro_id = $2 OR t.donante_id = $2) ' +
        'UNION SELECT 1 FROM reporte_fotos f JOIN reportes_impacto r ON r.id = f.reporte_id ' +
        'JOIN donaciones d ON d.id = r.donacion_id WHERE f.archivo_id = $1 AND d.donante_id = $2 AND NOT r.oculto',
        [parseInt(req.params.id, 10), req.session.usuario.id]
      );
      permitido = relacionado.rows.length > 0;
    }
    if (!permitido) {
      // Se responde 404 (y no 403) para no revelar que el archivo existe.
      return res.status(404).json({ error: 'El archivo no existe.' });
    }

    res.setHeader('Content-Type', archivo.tipo);
    res.setHeader('Content-Disposition', 'inline; filename="' + archivo.nombre + '"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(archivo.datos);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
