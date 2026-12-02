// Rutas del panel del centro de acopio. Todas exigen sesión de centro.
//   GET/PUT /api/centro/perfil            datos del establecimiento
//   DELETE  /api/centro/imagenes/:id      quitar una imagen
//   GET     /api/centro/bandeja           donantes y sus donaciones
//   DELETE  /api/centro/bandeja/:donante  quitar a un donante de la bandeja
//   POST    /api/centro/donaciones/:id/confirmar   confirmar una donación (genera el comprobante)
//   GET     /api/centro/transferencias    transferencias recibidas
//   PUT     /api/centro/transferencias/:id   confirmar o marcar "no encontrada"
//   GET/POST /api/centro/reportes         mensajes de impacto para los donantes
var express = require('express');

var db = require('../db');
var Validar = require('../../public/js/validaciones');
var catalogos = require('../catalogos');
var permisos = require('../permisos');
var ayudas = require('../ayudas');
var servicio = require('../servicio-comprobante');

var router = express.Router();
router.use('/centro', permisos.exigirRol('centro'));

// Los tipos de contacto que puede tener un centro y cómo se revisa cada uno.
var REDES = ['facebook', 'instagram', 'tiktok', 'x'];
var NOMBRES_RED = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', x: 'X' };

function error(res, codigo, mensaje) {
  return res.status(codigo).json({ error: mensaje });
}

function texto(valor) {
  if (typeof valor !== 'string') {
    return '';
  }
  return Validar.limpiar(valor);
}

// ---------- Perfil ----------
router.get('/centro/perfil', async function (req, res, next) {
  var id = req.session.usuario.id;
  try {
    var centro = await db.query(
      'SELECT c.nombre, c.tipo_id, t.nombre AS tipo, c.ubicacion, c.horario, c.descripcion, c.responsable, c.logo_id, c.verificacion ' +
      'FROM centros c JOIN tipos_centro t ON t.id = c.tipo_id WHERE c.usuario_id = $1',
      [id]
    );
    var contactos = await db.query('SELECT tipo, valor FROM centro_contactos WHERE centro_id = $1', [id]);
    var insumos = await db.query('SELECT id, nombre FROM insumos_urgentes WHERE centro_id = $1 ORDER BY id', [id]);
    var imagenes = await db.query('SELECT id, archivo_id FROM centro_imagenes WHERE centro_id = $1 ORDER BY orden, id', [id]);
    var cuenta = await db.query('SELECT banco, titular, clabe FROM cuentas_bancarias WHERE centro_id = $1 ORDER BY id LIMIT 1', [id]);
    var documentos = await db.query(
      'SELECT (comprobante_domicilio_id IS NOT NULL) AS domicilio, (identificacion_id IS NOT NULL) AS identificacion ' +
      'FROM centro_documentos WHERE centro_id = $1',
      [id]
    );

    var mapa = {};
    for (var i = 0; i < contactos.rows.length; i++) {
      mapa[contactos.rows[i].tipo] = contactos.rows[i].valor;
    }
    res.json({
      centro: centro.rows[0],
      contactos: mapa,
      insumos: insumos.rows,
      imagenes: imagenes.rows,
      cuenta: cuenta.rows[0] || null,
      documentos: documentos.rows[0] || { domicilio: false, identificacion: false }
    });
  } catch (e) {
    next(e);
  }
});

router.put('/centro/perfil', async function (req, res, next) {
  var c = req.body || {};
  var id = req.session.usuario.id;
  var contactos = (c.contactos && typeof c.contactos === 'object') ? c.contactos : {};
  var tipoId = ayudas.aEntero(c.tipo_id);

  // Los contactos que se llenaron, ya revisados: { tipo: valor }
  var validos = {};
  var mensaje = ayudas.primerError([
    Validar.nombreEstablecimiento(c.nombre),
    tipoId === 0 ? 'Tipo de sede: la opción elegida no es válida.' : '',
    Validar.ubicacion(c.ubicacion, 'Ubicación', 255),
    Validar.horario(c.horario, true),
    Validar.textoLibre(c.descripcion, { etiqueta: 'Descripción', maximo: 3500, obligatorio: false, maxPalabras: 500 }),
    Validar.insumosUrgentes(c.insumos)
  ]);

  if (mensaje === '' && texto(contactos.telefono) !== '') {
    mensaje = Validar.telefono(contactos.telefono, true);
    validos.telefono = Validar.soloLosDigitos(texto(contactos.telefono));
  }
  if (mensaje === '' && texto(contactos.correo) !== '') {
    mensaje = Validar.correo(contactos.correo);
    validos.correo = Validar.normalizarCorreo(contactos.correo);
  }
  for (var i = 0; i < REDES.length && mensaje === ''; i++) {
    if (texto(contactos[REDES[i]]) !== '') {
      mensaje = Validar.redSocial(contactos[REDES[i]], NOMBRES_RED[REDES[i]]);
      validos[REDES[i]] = texto(contactos[REDES[i]]);
    }
  }
  if (mensaje === '' && texto(contactos.web) !== '') {
    mensaje = Validar.sitioWeb(contactos.web);
    validos.web = texto(contactos.web);
  }
  if (mensaje === '' && Object.keys(validos).length < 2) {
    mensaje = 'Agrega al menos 2 datos de contacto.';
  }

  // Cuenta bancaria: los tres datos o ninguno.
  var banco = texto(c.banco);
  var titular = texto(c.titular);
  var clabe = texto(c.clabe);
  if (mensaje === '') {
    var llenos = (banco !== '' ? 1 : 0) + (titular !== '' ? 1 : 0) + (clabe !== '' ? 1 : 0);
    if (llenos > 0 && llenos < 3) {
      mensaje = 'Para recibir transferencias llena banco, titular y CLABE, o deja los tres vacíos.';
    } else if (llenos === 3) {
      mensaje = ayudas.primerError([
        Validar.nombreCorto(banco, 'Banco', 60, true),
        Validar.nombreCorto(titular, 'Titular', 120, true),
        Validar.clabe(clabe, true)
      ]);
    }
  }
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }

  try {
    if (!(await catalogos.tipoCentroExiste(tipoId))) {
      return error(res, 400, 'Tipo de sede: la opción elegida no es válida.');
    }

    await ayudas.enTransaccion(async function (cliente) {
      var descripcion = texto(c.descripcion);
      await cliente.query(
        'UPDATE centros SET nombre = $1, tipo_id = $2, ubicacion = $3, horario = $4, descripcion = $5 WHERE usuario_id = $6',
        [texto(c.nombre), tipoId, texto(c.ubicacion), texto(c.horario), descripcion === '' ? null : descripcion, id]
      );

      // Los contactos y los insumos se reemplazan por la lista nueva.
      await cliente.query('DELETE FROM centro_contactos WHERE centro_id = $1', [id]);
      for (var tipo in validos) {
        await cliente.query('INSERT INTO centro_contactos (centro_id, tipo, valor) VALUES ($1, $2, $3)', [id, tipo, validos[tipo]]);
      }

      await cliente.query('DELETE FROM insumos_urgentes WHERE centro_id = $1', [id]);
      var lineas = (typeof c.insumos === 'string' ? c.insumos : '').split('\n');
      for (var j = 0; j < lineas.length; j++) {
        var linea = Validar.limpiar(lineas[j]);
        if (linea !== '') {
          await cliente.query('INSERT INTO insumos_urgentes (centro_id, nombre) VALUES ($1, $2)', [id, linea]);
        }
      }

      // Cuenta bancaria: si ya existía se actualiza (para no perder sus transferencias); si no, se crea.
      if (clabe !== '') {
        var existente = await cliente.query('SELECT id FROM cuentas_bancarias WHERE centro_id = $1 ORDER BY id LIMIT 1', [id]);
        if (existente.rows.length > 0) {
          await cliente.query('UPDATE cuentas_bancarias SET banco = $1, titular = $2, clabe = $3 WHERE id = $4',
            [banco, titular, clabe, existente.rows[0].id]);
        } else {
          await cliente.query('INSERT INTO cuentas_bancarias (centro_id, banco, titular, clabe) VALUES ($1, $2, $3, $4)',
            [id, banco, titular, clabe]);
        }
      }
    });

    req.session.usuario.nombre = texto(c.nombre);
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23505' && String(e.constraint).indexOf('clabe') !== -1) {
      return error(res, 409, 'Esa CLABE ya está registrada.');
    }
    ayudas.manejarError(res, next, e);
  }
});

router.delete('/centro/imagenes/:id', async function (req, res, next) {
  var imagenId = ayudas.aEntero(req.params.id);
  if (imagenId === 0) {
    return error(res, 400, 'Imagen: el valor no es válido.');
  }
  try {
    var r = await db.query('DELETE FROM centro_imagenes WHERE id = $1 AND centro_id = $2 RETURNING archivo_id', [imagenId, req.session.usuario.id]);
    if (r.rows.length === 0) {
      return error(res, 404, 'La imagen no existe.');
    }
    await db.query('DELETE FROM archivos WHERE id = $1 AND usuario_id = $2', [r.rows[0].archivo_id, req.session.usuario.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Bandeja de donantes ----------
router.get('/centro/bandeja', async function (req, res, next) {
  var id = req.session.usuario.id;
  try {
    var donantes = await db.query(
      'SELECT b.donante_id AS id, d.nombre, d.apellido_paterno, d.apellido_materno, d.ubicacion, d.telefono, d.foto_id ' +
      'FROM bandeja_centro b JOIN donantes d ON d.usuario_id = b.donante_id WHERE b.centro_id = $1 AND NOT b.oculto ORDER BY d.nombre',
      [id]
    );
    var donaciones = await db.query(
      'SELECT d.id, d.donante_id, d.fecha_entrega, d.hora_entrega, d.nota, d.creado_en, c.folio ' +
      'FROM donaciones d LEFT JOIN comprobantes c ON c.donacion_id = d.id WHERE d.centro_id = $1 ORDER BY d.id DESC',
      [id]
    );
    var ids = [];
    for (var i = 0; i < donaciones.rows.length; i++) {
      ids.push(donaciones.rows[i].id);
    }
    var articulos = await db.query(
      'SELECT da.donacion_id, t.nombre AS tipo, a.detalle, a.cantidad, a.caducidad, a.notas, da.estado ' +
      'FROM donacion_articulos da JOIN articulos a ON a.id = da.articulo_id JOIN tipos_articulo t ON t.id = a.tipo_articulo_id ' +
      'WHERE da.donacion_id = ANY($1::bigint[]) ORDER BY a.id',
      [ids]
    );

    for (var j = 0; j < donaciones.rows.length; j++) {
      donaciones.rows[j].articulos = [];
      for (var k = 0; k < articulos.rows.length; k++) {
        if (articulos.rows[k].donacion_id === donaciones.rows[j].id) {
          donaciones.rows[j].articulos.push(articulos.rows[k]);
        }
      }
    }
    for (var m = 0; m < donantes.rows.length; m++) {
      donantes.rows[m].donaciones = [];
      for (var n = 0; n < donaciones.rows.length; n++) {
        if (donaciones.rows[n].donante_id === donantes.rows[m].id) {
          donantes.rows[m].donaciones.push(donaciones.rows[n]);
        }
      }
    }
    res.json({ donantes: donantes.rows });
  } catch (e) {
    next(e);
  }
});

router.delete('/centro/bandeja/:donante', async function (req, res, next) {
  if (!ayudas.esUuid(req.params.donante)) {
    return error(res, 400, 'Donante: el valor no es válido.');
  }
  try {
    await db.query('UPDATE bandeja_centro SET oculto = TRUE WHERE centro_id = $1 AND donante_id = $2', [req.session.usuario.id, req.params.donante]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Confirmar una donación ----------
// Deja los artículos como entregados, crea el comprobante, genera el PDF y lo manda por correo a las dos partes.
router.post('/centro/donaciones/:id/confirmar', async function (req, res, next) {
  var donacionId = ayudas.aEntero(req.params.id);
  if (donacionId === 0) {
    return error(res, 400, 'Donación: el valor no es válido.');
  }
  try {
    var verificado = await db.query("SELECT 1 FROM centros WHERE usuario_id = $1 AND verificacion = 'aprobado'", [req.session.usuario.id]);
    if (verificado.rows.length === 0) {
      return error(res, 403, 'Tu centro todavía no está verificado.');
    }
    var resultado = await servicio.confirmarDonacion(req.session.usuario.id, donacionId);
    res.json({ ok: true, folio: resultado.folio });
  } catch (e) {
    if (e.codigo) {
      return error(res, e.codigo, e.message);
    }
    ayudas.manejarError(res, next, e);
  }
});

// ---------- Transferencias ----------
router.get('/centro/transferencias', async function (req, res, next) {
  try {
    var r = await db.query(
      'SELECT t.id, t.monto, t.fecha_transferencia, t.referencia, t.clave_rastreo, t.estado, t.comprobante_id, t.creado_en, ' +
      "COALESCE(d.nombre || ' ' || d.apellido_paterno, 'Donante eliminado') AS donante " +
      'FROM transferencias t JOIN cuentas_bancarias b ON b.id = t.cuenta_id LEFT JOIN donantes d ON d.usuario_id = t.donante_id ' +
      'WHERE b.centro_id = $1 ORDER BY t.id DESC',
      [req.session.usuario.id]
    );
    res.json({ transferencias: r.rows });
  } catch (e) {
    next(e);
  }
});

router.put('/centro/transferencias/:id', async function (req, res, next) {
  var id = ayudas.aEntero(req.params.id);
  var estado = req.body ? req.body.estado : '';
  var mensaje = ayudas.primerError([
    id === 0 ? 'Transferencia: el valor no es válido.' : '',
    Validar.seleccion(estado, ['confirmada', 'no_encontrada'], 'el estado')
  ]);
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }
  try {
    var r = await db.query(
      'UPDATE transferencias t SET estado = $1, revisado_en = NOW() FROM cuentas_bancarias b ' +
      'WHERE t.id = $2 AND b.id = t.cuenta_id AND b.centro_id = $3 RETURNING t.id',
      [estado, id, req.session.usuario.id]
    );
    if (r.rows.length === 0) {
      return error(res, 404, 'La transferencia no existe.');
    }
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Mensajes de impacto ("Motivar a usuarios") ----------
router.get('/centro/reportes', async function (req, res, next) {
  try {
    var r = await db.query(
      "SELECT r.id, r.mensaje, r.gracias_enviado, r.creado_en, d.nombre || ' ' || d.apellido_paterno AS donante, " +
      '(SELECT COUNT(*) FROM reporte_fotos f WHERE f.reporte_id = r.id) AS fotos ' +
      'FROM reportes_impacto r JOIN donaciones dn ON dn.id = r.donacion_id JOIN donantes d ON d.usuario_id = dn.donante_id ' +
      'WHERE dn.centro_id = $1 ORDER BY r.id DESC',
      [req.session.usuario.id]
    );
    res.json({ reportes: r.rows });
  } catch (e) {
    next(e);
  }
});

router.post('/centro/reportes', async function (req, res, next) {
  var c = req.body || {};
  var donacionId = ayudas.aEntero(c.donacion_id);
  var fotos = [];
  var mensaje = ayudas.primerError([
    donacionId === 0 ? 'Donación: la opción elegida no es válida.' : '',
    Validar.textoLibre(c.mensaje, { etiqueta: 'Mensaje', minimo: 1, maximo: 1000, obligatorio: true, maxPalabras: 150 })
  ]);
  if (mensaje === '' && c.autorizacion !== true) {
    mensaje = 'Debes confirmar que tienes autorización de las personas que aparecen.';
  }
  if (mensaje === '' && c.fotos !== undefined) {
    if (!Array.isArray(c.fotos) || c.fotos.length > 5) {
      mensaje = 'Máximo 5 fotos.';
    } else {
      for (var i = 0; i < c.fotos.length; i++) {
        var fotoId = ayudas.aEntero(c.fotos[i]);
        if (fotoId === 0) {
          mensaje = 'Alguna de las fotos no es válida.';
          break;
        }
        fotos.push(fotoId);
      }
    }
  }
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }

  try {
    // Solo se puede enviar un mensaje sobre una donación que ya fue confirmada por este centro.
    var donacion = await db.query(
      'SELECT 1 FROM comprobantes WHERE donacion_id = $1 AND centro_id = $2',
      [donacionId, req.session.usuario.id]
    );
    if (donacion.rows.length === 0) {
      return error(res, 400, 'Donación: solo puedes enviar mensajes sobre donaciones que ya confirmaste.');
    }
    if (fotos.length > 0) {
      var suyas = await db.query('SELECT id FROM archivos WHERE id = ANY($1::bigint[]) AND usuario_id = $2', [fotos, req.session.usuario.id]);
      if (suyas.rows.length !== fotos.length) {
        return error(res, 400, 'Alguna de las fotos no es válida.');
      }
    }

    await ayudas.enTransaccion(async function (cliente) {
      var nuevo = await cliente.query(
        'INSERT INTO reportes_impacto (donacion_id, mensaje, autorizacion) VALUES ($1, $2, TRUE) RETURNING id',
        [donacionId, Validar.limpiar(c.mensaje)]
      );
      for (var j = 0; j < fotos.length; j++) {
        await cliente.query('INSERT INTO reporte_fotos (reporte_id, archivo_id, orden) VALUES ($1, $2, $3)', [nuevo.rows[0].id, fotos[j], j]);
      }
    });
    res.status(201).json({ ok: true });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

module.exports = router;
