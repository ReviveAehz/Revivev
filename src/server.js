// Inicia el servidor y organiza las rutas.
// Recorrido de una petición: navegador -> este archivo -> una ruta de src/rutas/ -> base de datos (db.js).
var path = require('path');
var express = require('express');
var session = require('express-session');

var db = require('./db');
var AlmacenSesiones = require('./almacen-sesiones');
var correo = require('./correo');
var limites = require('./limites');
var rutasPublico = require('./rutas/publico');
var rutasAuth = require('./rutas/auth');
var rutasArchivos = require('./rutas/archivos');
var rutasDonante = require('./rutas/donante');
var rutasCentro = require('./rutas/centro');
var rutasCuenta = require('./rutas/cuenta');
var rutasRecuperar = require('./rutas/recuperar');
var rutasComprobantes = require('./rutas/comprobantes');

var PUERTO = Number(process.env.PORT || process.env.PUERTO || 3000);
var EN_PRODUCCION = process.env.NODE_ENV === 'production';

var app = express();

// No se avisa qué programa es el servidor.
app.disable('x-powered-by');

// En Render hay un intermediario (proxy); se confía en él para saber la IP y si la conexión es HTTPS.
if (EN_PRODUCCION) {
  app.set('trust proxy', 1);
}

// Cabeceras de seguridad en todas las respuestas.
app.use(function (req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');   // el navegador no adivina el tipo de archivo
  res.setHeader('X-Frame-Options', 'DENY');             // la página no se puede meter en un iframe ajeno
  res.setHeader('Referrer-Policy', 'same-origin');
  if (EN_PRODUCCION) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');   // obliga a usar HTTPS
  }
  next();
});

// En producción se redirige de HTTP a HTTPS.
app.use(function (req, res, next) {
  if (EN_PRODUCCION && req.get('x-forwarded-proto') === 'http') {
    return res.redirect(301, 'https://' + req.get('host') + req.originalUrl);
  }
  next();
});

// Límite general de solicitudes por IP.
app.use('/api', limites.limiteGeneral);

// Tamaño máximo del cuerpo de las peticiones: normal 100 KB; subida de archivos hasta 8 MB
// (un archivo de 5 MB crece un tercio al convertirse a texto base64).
var jsonNormal = express.json({ limit: '100kb' });
var jsonArchivos = express.json({ limit: '8mb' });
app.use(function (req, res, next) {
  if (req.path === '/api/archivos') {
    return jsonArchivos(req, res, next);
  }
  return jsonNormal(req, res, next);
});

// Sesiones guardadas en la tabla "sesion" de la base de datos.
// La cookie es httpOnly (el JavaScript de la página no puede leerla), sameSite (no viaja desde otros sitios)
// y secure en producción (solo viaja por HTTPS).
app.use(session({
  store: new AlmacenSesiones(),
  secret: process.env.SESION_SECRETO || 'revive-clave-de-sesion',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: EN_PRODUCCION, maxAge: 8 * 60 * 60 * 1000 }
}));

// Prueba para la exposición: consulta la base en vivo y muestra cuántas tablas y registros tiene.
// Abrir: /api/salud
app.get('/api/salud', async function (req, res, next) {
  try {
    var hora = await db.query('SELECT NOW() AS ahora');
    var tablas = await db.query(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
    );
    var usuarios = await db.query('SELECT COUNT(*) AS total FROM usuarios');
    var donaciones = await db.query('SELECT COUNT(*) AS total FROM donaciones');
    res.json({
      estado: 'ok',
      base_de_datos: 'PostgreSQL (Supabase)',
      hora_de_la_base: hora.rows[0].ahora,
      tablas: tablas.rows[0].total,
      usuarios: usuarios.rows[0].total,
      donaciones: donaciones.rows[0].total
    });
  } catch (error) {
    next(error);
  }
});

// Páginas del sitio (carpeta public/).
app.use(express.static(path.join(__dirname, '..', 'public')));

// Límite de cambios por persona con sesión iniciada.
app.use('/api', function (req, res, next) {
  if (req.method !== 'GET' && req.session.usuario) {
    return limites.limiteEscrituraPorUsuario(req, res, next);
  }
  next();
});

// ---------- Rutas de la API ----------
// Cada archivo de src/rutas/ atiende un grupo de direcciones.
app.use('/api', rutasPublico);    // catálogos y contacto (sin sesión)
app.use('/api', rutasAuth);       // registro, inicio y cierre de sesión
app.use('/api', rutasRecuperar);  // olvidé mi contraseña (sin sesión)
app.use('/api', rutasArchivos);   // subir y descargar archivos
app.use('/api', rutasDonante);       // panel del donante
app.use('/api', rutasCentro);        // panel del centro
app.use('/api', rutasCuenta);        // contraseña, eliminar cuenta, soporte
app.use('/api', rutasComprobantes);  // descarga del comprobante en PDF

// Cualquier otra ruta /api no existe.
app.use('/api', function (req, res) {
  res.status(404).json({ error: 'La ruta solicitada no existe.' });
});

// Manejo de errores: el detalle del error solo se escribe en la consola del servidor.
app.use(function (err, req, res, next) {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El contenido enviado es demasiado grande.' });
  }
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ error: 'La solicitud no es válida.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Ocurrió un error al procesar la solicitud. Intente de nuevo.' });
});

process.on('unhandledRejection', function (error) {
  console.error('Promesa rechazada sin manejar:', error);
});

// Se comprueba la conexión con la base antes de recibir peticiones.
db.query('SELECT 1')
  .then(function () {
    var servidor = app.listen(PUERTO, function () {
      console.log('Revive en ejecución en el puerto ' + PUERTO + (EN_PRODUCCION ? ' (producción)' : ''));
      console.log('Envío de correo: ' + correo.modoCorreo());
    });
    servidor.headersTimeout = 15000;
    servidor.requestTimeout = 60000;
  })
  .catch(function (err) {
    console.error('No fue posible conectar con PostgreSQL:', err.message);
    process.exit(1);
  });

