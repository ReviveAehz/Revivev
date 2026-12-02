// Rutas del panel del donante. Todas exigen sesión de donante (permisos.exigirRol).
//   GET/PUT  /api/donante/perfil              ver y cambiar sus datos
//   DELETE   /api/donante/foto                quitar su foto
//   GET/POST /api/donante/articulos           inventario
//   PUT/DELETE /api/donante/articulos/:id
//   GET/POST /api/donante/donaciones          donar artículos a un centro
//   GET      /api/donante/centros/:id/cuentas datos bancarios de un centro
//   GET/POST /api/donante/transferencias      donar dinero
//   GET      /api/donante/impacto             mensajes que los centros le enviaron
//   POST     /api/donante/impacto/visto | /:id/gracias | /:id/denunciar
var express = require('express');

var db = require('../db');
var Validar = require('../../public/js/validaciones');
var permisos = require('../permisos');
var ayudas = require('../ayudas');

var router = express.Router();
router.use('/donante', permisos.exigirRol('donante'));

var CONDICIONES = ['nuevo', 'buen_estado', 'usado'];
var HORAS_ENTREGA = ['09:00', '10:00', '11:00', '12:00', '16:00'];

function error(res, codigo, mensaje) {
  return res.status(codigo).json({ error: mensaje });
}

// ---------- Perfil ----------
router.get('/donante/perfil', async function (req, res, next) {
  try {
    var r = await db.query(
      'SELECT d.nombre, d.apellido_paterno, d.apellido_materno, d.fecha_nacimiento, d.ubicacion, d.telefono, d.foto_id, u.correo ' +
      'FROM donantes d JOIN usuarios u ON u.id = d.usuario_id WHERE d.usuario_id = $1',
      [req.session.usuario.id]
    );
    res.json({ perfil: r.rows[0] });
  } catch (e) {
    next(e);
  }
});

router.put('/donante/perfil', async function (req, res, next) {
  var c = req.body || {};
  var mensaje = ayudas.primerError([
    Validar.nombrePersona(c.nombre, 'Nombre', 80),
    Validar.nombrePersona(c.apellido_paterno, 'Apellido paterno', 80),
    Validar.nombrePersona(c.apellido_materno, 'Apellido materno', 80),
    Validar.fechaNacimiento(c.fecha_nacimiento),
    Validar.ubicacion(c.ubicacion, 'Ubicación', 150),
    Validar.telefono(c.telefono, false)
  ]);
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }
  var telefono = Validar.limpiar(c.telefono || '');
  if (telefono !== '') {
    telefono = Validar.soloLosDigitos(telefono);
  }

  try {
    await db.query(
      'UPDATE donantes SET nombre = $1, apellido_paterno = $2, apellido_materno = $3, fecha_nacimiento = $4, ' +
      'ubicacion = $5, telefono = $6 WHERE usuario_id = $7',
      [Validar.limpiar(c.nombre), Validar.limpiar(c.apellido_paterno), Validar.limpiar(c.apellido_materno),
        c.fecha_nacimiento, Validar.limpiar(c.ubicacion), telefono === '' ? null : telefono, req.session.usuario.id]
    );
    req.session.usuario.nombre = Validar.limpiar(c.nombre);
    res.json({ ok: true });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

router.delete('/donante/foto', async function (req, res, next) {
  try {
    await ayudas.enTransaccion(async function (cliente) {
      var actual = await cliente.query('SELECT foto_id FROM donantes WHERE usuario_id = $1', [req.session.usuario.id]);
      await cliente.query('UPDATE donantes SET foto_id = NULL WHERE usuario_id = $1', [req.session.usuario.id]);
      if (actual.rows[0] && actual.rows[0].foto_id) {
        await cliente.query('DELETE FROM archivos WHERE id = $1 AND usuario_id = $2', [actual.rows[0].foto_id, req.session.usuario.id]);
      }
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Inventario ----------
// Revisa los datos de un artículo. Devuelve { error, datos }.
async function revisarArticulo(c) {
  c = c || {};
  var tipoId = ayudas.aEntero(c.tipo_articulo_id);
  if (tipoId === 0) {
    return { error: 'Tipo de artículo: la opción elegida no es válida.' };
  }
  var tipo = await db.query(
    'SELECT t.nombre, ca.nombre AS categoria FROM tipos_articulo t JOIN categorias ca ON ca.id = t.categoria_id WHERE t.id = $1',
    [tipoId]
  );
  if (tipo.rows.length === 0) {
    return { error: 'Tipo de artículo: la opción elegida no es válida.' };
  }
  var esOtro = (tipo.rows[0].nombre === 'Otro (escribir)');
  var exigeCaducidad = (tipo.rows[0].categoria === 'Alimentos');

  var mensaje = ayudas.primerError([
    Validar.cantidad(c.cantidad),
    Validar.seleccion(c.condicion, CONDICIONES, 'la condición'),
    Validar.caducidad(c.caducidad, exigeCaducidad),
    Validar.textoLibre(c.notas, { etiqueta: 'Notas', maximo: 255, obligatorio: false }),
    esOtro ? Validar.nombreCorto(c.detalle, 'Artículo', 100, true) : ''
  ]);
  if (mensaje !== '') {
    return { error: mensaje };
  }

  return {
    error: '',
    datos: {
      tipoId: tipoId,
      detalle: esOtro ? Validar.limpiar(c.detalle) : null,
      cantidad: parseInt(c.cantidad, 10),
      condicion: c.condicion,
      caducidad: (c.caducidad && c.caducidad !== '') ? c.caducidad : null,
      notas: (typeof c.notas === 'string' && Validar.limpiar(c.notas) !== '') ? Validar.limpiar(c.notas) : null
    }
  };
}

router.get('/donante/articulos', async function (req, res, next) {
  try {
    var r = await db.query(
      'SELECT a.id, a.tipo_articulo_id, t.nombre AS tipo, ca.id AS categoria_id, ca.nombre AS categoria, a.detalle, ' +
      'a.cantidad, a.condicion, a.caducidad, a.notas, da.donacion_id, da.estado ' +
      'FROM articulos a JOIN tipos_articulo t ON t.id = a.tipo_articulo_id JOIN categorias ca ON ca.id = t.categoria_id ' +
      'LEFT JOIN donacion_articulos da ON da.articulo_id = a.id WHERE a.donante_id = $1 ORDER BY a.id DESC',
      [req.session.usuario.id]
    );
    res.json({ articulos: r.rows });
  } catch (e) {
    next(e);
  }
});

router.post('/donante/articulos', async function (req, res, next) {
  try {
    var rev = await revisarArticulo(req.body);
    if (rev.error !== '') {
      return error(res, 400, rev.error);
    }
    var d = rev.datos;
    var r = await db.query(
      'INSERT INTO articulos (donante_id, tipo_articulo_id, detalle, cantidad, condicion, caducidad, notas) ' +
      'VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [req.session.usuario.id, d.tipoId, d.detalle, d.cantidad, d.condicion, d.caducidad, d.notas]
    );
    res.status(201).json({ ok: true, id: r.rows[0].id });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

// Un artículo que ya está en una donación no se puede cambiar ni borrar.
async function articuloLibre(id, donanteId) {
  var r = await db.query(
    'SELECT a.id, (da.articulo_id IS NOT NULL) AS en_donacion FROM articulos a ' +
    'LEFT JOIN donacion_articulos da ON da.articulo_id = a.id WHERE a.id = $1 AND a.donante_id = $2',
    [id, donanteId]
  );
  return r.rows[0];
}

router.put('/donante/articulos/:id', async function (req, res, next) {
  var id = ayudas.aEntero(req.params.id);
  if (id === 0) {
    return error(res, 400, 'Artículo: el valor no es válido.');
  }
  try {
    var actual = await articuloLibre(id, req.session.usuario.id);
    if (!actual) {
      return error(res, 404, 'El artículo no existe.');
    }
    if (actual.en_donacion) {
      return error(res, 409, 'Este artículo ya está en una donación y no se puede cambiar.');
    }
    var rev = await revisarArticulo(req.body);
    if (rev.error !== '') {
      return error(res, 400, rev.error);
    }
    var d = rev.datos;
    await db.query(
      'UPDATE articulos SET tipo_articulo_id = $1, detalle = $2, cantidad = $3, condicion = $4, caducidad = $5, notas = $6 ' +
      'WHERE id = $7 AND donante_id = $8',
      [d.tipoId, d.detalle, d.cantidad, d.condicion, d.caducidad, d.notas, id, req.session.usuario.id]
    );
    res.json({ ok: true });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

router.delete('/donante/articulos/:id', async function (req, res, next) {
  var id = ayudas.aEntero(req.params.id);
  if (id === 0) {
    return error(res, 400, 'Artículo: el valor no es válido.');
  }
  try {
    var actual = await articuloLibre(id, req.session.usuario.id);
    if (!actual) {
      return error(res, 404, 'El artículo no existe.');
    }
    if (actual.en_donacion) {
      return error(res, 409, 'Este artículo ya está en una donación y no se puede eliminar.');
    }
    await db.query('DELETE FROM articulos WHERE id = $1 AND donante_id = $2', [id, req.session.usuario.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Donaciones de artículos ----------
router.get('/donante/donaciones', async function (req, res, next) {
  try {
    var donaciones = await db.query(
      'SELECT d.id, d.centro_id, ce.nombre AS centro, d.fecha_entrega, d.hora_entrega, d.nota, d.creado_en, ' +
      '(c.id IS NOT NULL) AS tiene_comprobante, c.folio ' +
      'FROM donaciones d JOIN centros ce ON ce.usuario_id = d.centro_id ' +
      'LEFT JOIN comprobantes c ON c.donacion_id = d.id WHERE d.donante_id = $1 ORDER BY d.id DESC',
      [req.session.usuario.id]
    );
    var ids = [];
    for (var i = 0; i < donaciones.rows.length; i++) {
      ids.push(donaciones.rows[i].id);
    }
    var articulos = await db.query(
      'SELECT da.donacion_id, a.id AS articulo_id, t.nombre AS tipo, a.detalle, a.cantidad, da.estado, da.entregado_en ' +
      'FROM donacion_articulos da JOIN articulos a ON a.id = da.articulo_id ' +
      'JOIN tipos_articulo t ON t.id = a.tipo_articulo_id WHERE da.donacion_id = ANY($1::bigint[]) ORDER BY a.id',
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
    res.json({ donaciones: donaciones.rows });
  } catch (e) {
    next(e);
  }
});

router.post('/donante/donaciones', async function (req, res, next) {
  var c = req.body || {};
  var donanteId = req.session.usuario.id;

  var mensaje = ayudas.primerError([
    ayudas.esUuid(c.centro_id) ? '' : 'Centro de acopio: la opción elegida no es válida.',
    Validar.fechaEntrega(c.fecha_entrega),
    Validar.seleccion(c.hora_entrega, HORAS_ENTREGA, 'la hora'),
    Validar.textoLibre(c.nota, { etiqueta: 'Nota', maximo: 255, obligatorio: false })
  ]);
  if (mensaje === '' && (!Array.isArray(c.articulos) || c.articulos.length < 1 || c.articulos.length > 100)) {
    mensaje = 'Elige al menos un artículo para donar.';
  }
  var articulos = [];
  if (mensaje === '') {
    for (var i = 0; i < c.articulos.length; i++) {
      var id = ayudas.aEntero(c.articulos[i]);
      if (id === 0) {
        mensaje = 'Alguno de los artículos elegidos no es válido.';
        break;
      }
      if (articulos.indexOf(id) === -1) {
        articulos.push(id);
      }
    }
  }
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }

  try {
    var centro = await db.query("SELECT 1 FROM centros WHERE usuario_id = $1 AND verificacion = 'aprobado'", [c.centro_id]);
    if (centro.rows.length === 0) {
      return error(res, 400, 'Centro de acopio: la opción elegida no es válida.');
    }

    // Los artículos tienen que ser suyos y no estar ya en otra donación.
    var libres = await db.query(
      'SELECT a.id FROM articulos a WHERE a.donante_id = $1 AND a.id = ANY($2::bigint[]) ' +
      'AND NOT EXISTS (SELECT 1 FROM donacion_articulos da WHERE da.articulo_id = a.id)',
      [donanteId, articulos]
    );
    if (libres.rows.length !== articulos.length) {
      return error(res, 400, 'Alguno de los artículos ya no está disponible. Actualiza tu inventario.');
    }

    var nueva = await ayudas.enTransaccion(async function (cliente) {
      var d = await cliente.query(
        'INSERT INTO donaciones (donante_id, centro_id, fecha_entrega, hora_entrega, nota) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [donanteId, c.centro_id, c.fecha_entrega, c.hora_entrega, Validar.limpiar(c.nota || '') === '' ? null : Validar.limpiar(c.nota)]
      );
      for (var j = 0; j < articulos.length; j++) {
        await cliente.query('INSERT INTO donacion_articulos (articulo_id, donacion_id) VALUES ($1, $2)', [articulos[j], d.rows[0].id]);
      }
      return d.rows[0].id;
    });
    res.status(201).json({ ok: true, id: nueva });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

// ---------- Dinero ----------
router.get('/donante/centros/:id/cuentas', async function (req, res, next) {
  if (!ayudas.esUuid(req.params.id)) {
    return error(res, 400, 'Centro de acopio: el valor no es válido.');
  }
  try {
    var r = await db.query(
      "SELECT b.id, b.banco, b.titular, b.clabe FROM cuentas_bancarias b JOIN centros c ON c.usuario_id = b.centro_id " +
      "WHERE b.centro_id = $1 AND c.verificacion = 'aprobado' ORDER BY b.id",
      [req.params.id]
    );
    res.json({ cuentas: r.rows });
  } catch (e) {
    next(e);
  }
});

router.get('/donante/transferencias', async function (req, res, next) {
  try {
    var r = await db.query(
      'SELECT t.id, t.monto, t.fecha_transferencia, t.referencia, t.clave_rastreo, t.estado, t.creado_en, ce.nombre AS centro ' +
      'FROM transferencias t JOIN cuentas_bancarias b ON b.id = t.cuenta_id JOIN centros ce ON ce.usuario_id = b.centro_id ' +
      'WHERE t.donante_id = $1 ORDER BY t.id DESC',
      [req.session.usuario.id]
    );
    res.json({ transferencias: r.rows });
  } catch (e) {
    next(e);
  }
});

router.post('/donante/transferencias', async function (req, res, next) {
  var c = req.body || {};
  var cuentaId = ayudas.aEntero(c.cuenta_id);
  var comprobanteId = 0;

  var mensaje = ayudas.primerError([
    cuentaId === 0 ? 'Cuenta: el valor no es válido.' : '',
    Validar.monto(c.monto),
    Validar.fechaTransferencia(c.fecha_transferencia),
    (c.clave_rastreo === undefined || c.clave_rastreo === '' || c.clave_rastreo === null) ? '' : Validar.claveRastreo(c.clave_rastreo)
  ]);
  if (mensaje === '' && c.comprobante_id !== undefined && c.comprobante_id !== null && c.comprobante_id !== '') {
    comprobanteId = ayudas.aEntero(c.comprobante_id);
    if (comprobanteId === 0) {
      mensaje = 'Comprobante: el valor no es válido.';
    }
  }
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }

  try {
    var cuenta = await db.query(
      "SELECT 1 FROM cuentas_bancarias b JOIN centros c ON c.usuario_id = b.centro_id WHERE b.id = $1 AND c.verificacion = 'aprobado'",
      [cuentaId]
    );
    if (cuenta.rows.length === 0) {
      return error(res, 400, 'Cuenta: la opción elegida no es válida.');
    }
    if (comprobanteId !== 0) {
      var suyo = await db.query('SELECT 1 FROM archivos WHERE id = $1 AND usuario_id = $2', [comprobanteId, req.session.usuario.id]);
      if (suyo.rows.length === 0) {
        return error(res, 400, 'Comprobante: el archivo no es válido.');
      }
    }
    var r = await db.query(
      'INSERT INTO transferencias (donante_id, cuenta_id, monto, fecha_transferencia, clave_rastreo, comprobante_id) ' +
      'VALUES ($1, $2, $3, $4, $5, $6) RETURNING referencia',
      [req.session.usuario.id, cuentaId, parseFloat(c.monto), c.fecha_transferencia,
        c.clave_rastreo ? Validar.limpiar(c.clave_rastreo) : null, comprobanteId === 0 ? null : comprobanteId]
    );
    res.status(201).json({ ok: true, referencia: r.rows[0].referencia });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

// ---------- Impacto: "Así se usó tu donación" ----------
router.get('/donante/impacto', async function (req, res, next) {
  try {
    var reportes = await db.query(
      'SELECT r.id, r.mensaje, r.visto, r.gracias_enviado, r.creado_en, ce.nombre AS centro ' +
      'FROM reportes_impacto r JOIN donaciones d ON d.id = r.donacion_id JOIN centros ce ON ce.usuario_id = d.centro_id ' +
      'WHERE d.donante_id = $1 AND NOT r.oculto ORDER BY r.id DESC',
      [req.session.usuario.id]
    );
    var ids = [];
    for (var i = 0; i < reportes.rows.length; i++) {
      ids.push(reportes.rows[i].id);
    }
    var fotos = await db.query(
      'SELECT reporte_id, archivo_id FROM reporte_fotos WHERE reporte_id = ANY($1::bigint[]) ORDER BY orden, id',
      [ids]
    );
    for (var j = 0; j < reportes.rows.length; j++) {
      reportes.rows[j].fotos = [];
      for (var k = 0; k < fotos.rows.length; k++) {
        if (fotos.rows[k].reporte_id === reportes.rows[j].id) {
          reportes.rows[j].fotos.push(fotos.rows[k].archivo_id);
        }
      }
    }
    res.json({ reportes: reportes.rows });
  } catch (e) {
    next(e);
  }
});

// Marca todos los mensajes como vistos (al abrir la pestaña).
router.post('/donante/impacto/visto', async function (req, res, next) {
  try {
    await db.query(
      'UPDATE reportes_impacto SET visto = TRUE WHERE donacion_id IN (SELECT id FROM donaciones WHERE donante_id = $1)',
      [req.session.usuario.id]
    );
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// Comprueba que el reporte sea de una donación de esta persona.
async function reporteSuyo(id, donanteId) {
  var r = await db.query(
    'SELECT r.id FROM reportes_impacto r JOIN donaciones d ON d.id = r.donacion_id WHERE r.id = $1 AND d.donante_id = $2',
    [id, donanteId]
  );
  return r.rows.length > 0;
}

router.post('/donante/impacto/:id/gracias', async function (req, res, next) {
  var id = ayudas.aEntero(req.params.id);
  if (id === 0) {
    return error(res, 400, 'Mensaje: el valor no es válido.');
  }
  try {
    if (!(await reporteSuyo(id, req.session.usuario.id))) {
      return error(res, 404, 'El mensaje no existe.');
    }
    await db.query('UPDATE reportes_impacto SET gracias_enviado = TRUE WHERE id = $1', [id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.post('/donante/impacto/:id/denunciar', async function (req, res, next) {
  var id = ayudas.aEntero(req.params.id);
  if (id === 0) {
    return error(res, 400, 'Mensaje: el valor no es válido.');
  }
  var motivo = (req.body && req.body.motivo) ? req.body.motivo : '';
  var mensaje = Validar.textoLibre(motivo, { etiqueta: 'Motivo', maximo: 255, obligatorio: false });
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }
  try {
    if (!(await reporteSuyo(id, req.session.usuario.id))) {
      return error(res, 404, 'El mensaje no existe.');
    }
    await ayudas.enTransaccion(async function (cliente) {
      await cliente.query(
        'INSERT INTO denuncias_foto (reporte_id, motivo) VALUES ($1, $2) ON CONFLICT (reporte_id) DO NOTHING',
        [id, Validar.limpiar(motivo) === '' ? null : Validar.limpiar(motivo)]
      );
      await cliente.query('UPDATE reportes_impacto SET oculto = TRUE WHERE id = $1', [id]);
    });
    res.json({ ok: true });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

module.exports = router;
