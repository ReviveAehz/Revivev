 ========================

var Validar = {};


// ----------------------------------------------------------------------------
// 1. Datos que se pueden cambiar fácilmente
// ----------------------------------------------------------------------------

// Solo se aceptan correos de estos dominios.
Validar.DOMINIOS_CORREO = ['gmail.com', 'hotmail.com'];

// Edad mínima para crear una cuenta de donante.
Validar.EDAD_MINIMA = 18;
Validar.EDAD_MAXIMA = 120;

// Tamaño máximo de un archivo: 5 MB (5 x 1024 x 1024 bytes).
Validar.MB_MAXIMOS = 5;

// Valores máximos de números.
Validar.CANTIDAD_MAXIMA = 999;
Validar.MONTO_MAXIMO = 100000;

// Nombres de los días y de las horas permitidas en el horario de un centro.
Validar.DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];


// ----------------------------------------------------------------------------
// 2. Funciones de apoyo (las usan las demás)
// ----------------------------------------------------------------------------

// Convierte lo que llegue en un texto. Si llega null, undefined, un número, un
// objeto o un arreglo, lo vuelve un texto para que nunca truene el código.
Validar.aTexto = function (valor) {
  if (valor === null || valor === undefined) {
    return '';
  }
  if (typeof valor === 'string') {
    return valor;
  }
  if (typeof valor === 'number' || typeof valor === 'boolean') {
    return String(valor);
  }
  // Si llega un objeto o un arreglo no es un texto normal: se regresa algo que
  // las demás validaciones van a rechazar.
  return '[objeto]';
};

// Quita espacios al principio y al final, y deja un solo espacio entre palabras.
Validar.limpiar = function (valor) {
  var texto = Validar.aTexto(valor);
  texto = texto.replace(/\s+/g, ' ');
  texto = texto.trim();
  return texto;
};

// Revisa si el texto trae caracteres de control (invisibles) o el carácter nulo.
// Los caracteres de control son códigos raros que no se pueden escribir con
// el teclado normal y que a veces se usan para engañar a un sistema.
Validar.tieneCaracteresDeControl = function (texto, permitirSaltos) {
  var i;
  var codigo;
  for (i = 0; i < texto.length; i++) {
    codigo = texto.charCodeAt(i);
    // 10 es salto de línea y 13 es retorno; se permiten solo en textos largos.
    if (permitirSaltos === true && (codigo === 10 || codigo === 13)) {
      continue;
    }
    if (codigo < 32 || codigo === 127) {
      return true;
    }
  }
  return false;
};

// Cuenta las palabras de un texto.
Validar.contarPalabras = function (texto) {
  var limpio = Validar.limpiar(texto);
  if (limpio === '') {
    return 0;
  }
  return limpio.split(' ').length;
};

// Revisa si un texto trae solo dígitos (0 al 9).
Validar.soloDigitos = function (texto) {
  return /^[0-9]+$/.test(texto);
};

// Convierte "2026-11-28" en un objeto fecha, o null si la fecha no existe.
// Revisa también que no sea una fecha imposible como 2026-02-31.
Validar.crearFecha = function (texto) {
  var partes;
  var anio;
  var mes;
  var dia;
  var fecha;
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(texto)) {
    return null;
  }
  partes = texto.split('-');
  anio = parseInt(partes[0], 10);
  mes = parseInt(partes[1], 10);
  dia = parseInt(partes[2], 10);
  fecha = new Date(anio, mes - 1, dia);
  if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) {
    return null;
  }
  return fecha;
};

// Regresa la fecha de hoy a las 00:00 (sin horas ni minutos).
Validar.hoy = function () {
  var ahora = new Date();
  return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
};

// Regresa "AAAA-MM-DD" de una fecha. Sirve para ponerle límites a los <input type="date">.
Validar.fechaATexto = function (fecha) {
  var mes = String(fecha.getMonth() + 1);
  var dia = String(fecha.getDate());
  if (mes.length < 2) {
    mes = '0' + mes;
  }
  if (dia.length < 2) {
    dia = '0' + dia;
  }
  return fecha.getFullYear() + '-' + mes + '-' + dia;
};

// Suma días a una fecha y regresa una fecha nueva.
Validar.sumarDias = function (fecha, dias) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
};


// ----------------------------------------------------------------------------
// 3. Detección de inyección de código
//
// Una "inyección" es cuando alguien escribe código en un campo de texto para que
// el sistema lo ejecute. Hay tres tipos principales:
//   - XSS: código HTML o JavaScript (por ejemplo <script>alert(1)</script>).
//   - SQL: código de base de datos (por ejemplo ' OR '1'='1).
//   - Comandos y rutas: cosas como ../../etc/passwd o $(ls).
//
// Aquí se revisan los tres tipos. Además, el servidor usa consultas con parámetros
// ($1, $2...), así que aunque algo pasara, la base de datos no lo ejecutaría.
// ----------------------------------------------------------------------------

// Lista de patrones de XSS (HTML y JavaScript).
Validar.PATRONES_XSS = [
  /</,                         // abre una etiqueta HTML
  />/,                         // cierra una etiqueta HTML
  /&#/,                        // entidad numérica: &#60; es el símbolo <
  /&lt|&gt/i,                  // entidades con nombre: &lt; &gt;
  /%3c|%3e/i,                  // < y > escritos en formato de dirección web
  /\\x3c|\\u003c/i,            // < escrito con códigos de JavaScript
  /javascript\s*:/i,           // enlaces javascript:
  /vbscript\s*:/i,             // enlaces vbscript:
  /data\s*:\s*text\/html/i,    // páginas dentro de un enlace data:
  /\bon[a-z]+\s*=/i,           // atributos como onclick=, onerror=, onload=
  /\bscript\b/i,               // la palabra script
  /\biframe\b/i,               // la palabra iframe
  /\bdocument\s*\.\s*(cookie|write|location)/i,   // document.cookie, document.write
  /\bwindow\s*\.\s*(location|open)/i,             // window.location
  /\beval\s*\(/i,              // eval(
  /\balert\s*\(/i,             // alert(
  /\bprompt\s*\(/i,            // prompt(
  /\bconfirm\s*\(/i,           // confirm(
  /\bfetch\s*\(/i,             // fetch(
  /\bxmlhttprequest\b/i,       // XMLHttpRequest
  /\binnerhtml\b/i,            // innerHTML
  /expression\s*\(/i           // expression( de CSS antiguo
];

// Lista de patrones de SQL.
Validar.PATRONES_SQL = [
  /--/,                                         // comentario de SQL
  /\/\*|\*\//,                                  // comentario de varias líneas de SQL
  /;/,                                          // separador de instrucciones
  /'\s*or\s*'?[0-9a-z]*'?\s*=\s*'?[0-9a-z]*/i,  // ' OR '1'='1
  /"\s*or\s*"?[0-9a-z]*"?\s*=\s*"?[0-9a-z]*/i,  // " OR "1"="1
  /\bor\s+[0-9]+\s*=\s*[0-9]+/i,                // OR 1=1
  /\band\s+[0-9]+\s*=\s*[0-9]+/i,               // AND 1=1
  /\bunion\b[\s\S]{0,20}\bselect\b/i,           // UNION SELECT
  /\bselect\b[\s\S]{1,60}\bfrom\b/i,            // SELECT ... FROM
  /\binsert\s+into\b/i,                         // INSERT INTO
  /\bdelete\s+from\b/i,                         // DELETE FROM
  /\bdrop\s+(table|database|schema|user|view|function)\b/i,   // DROP TABLE
  /\btruncate\s+table\b/i,                      // TRUNCATE TABLE
  /\balter\s+(table|user|role|database)\b/i,    // ALTER TABLE
  /\bcreate\s+(table|user|role|database|function)\b/i,        // CREATE TABLE
  /\bupdate\b[\s\S]{1,60}\bset\b/i,             // UPDATE ... SET
  /\bgrant\s+[a-z]/i,                           // GRANT
  /\bexec(ute)?\s*\(?/i,                        // EXEC / EXECUTE
  /\bxp_[a-z]+/i,                               // xp_cmdshell
  /\bsleep\s*\(/i,                              // SLEEP(
  /\bpg_sleep\s*\(/i,                           // pg_sleep(
  /\bbenchmark\s*\(/i,                          // BENCHMARK(
  /\bwaitfor\s+delay\b/i,                       // WAITFOR DELAY
  /\binformation_schema\b/i,                    // tabla del sistema
  /\bpg_catalog\b|\bpg_[a-z_]*table/i,          // tablas del sistema de PostgreSQL
  /\bauth\.users\b/i,                           // tabla de usuarios
  /\bcurrent_user\b|\bsession_user\b/i,         // funciones del sistema
  /\bchr\s*\(|\bconcat\s*\(/i,                  // funciones usadas para esconder texto
  /\bcast\s*\(/i,                               // CAST(
  /0x[0-9a-f]{6,}/i,                            // números hexadecimales largos
  /\bhaving\s+[0-9]+\s*=/i,                     // HAVING 1=1
  /\border\s+by\s+[0-9]+/i                      // ORDER BY 1 (para adivinar columnas)
];

// Lista de patrones de comandos, rutas y plantillas.
Validar.PATRONES_COMANDOS = [
  /\.\.\//,                    // ../ sube de carpeta
  /\.\.\\/,                    // ..\ sube de carpeta (Windows)
  /\$\(/,                      // $( ejecuta un comando
  /\$\{/,                      // ${ plantilla
  /\{\{|\}\}/,                 // {{ }} plantillas
  /`/,                         // comillas invertidas ejecutan comandos
  /&&|\|\|/,                   // unen comandos
  /\|\s*(ls|cat|rm|wget|curl|bash|sh|nc|ping|whoami|echo)\b/i,  // tubería con comandos
  /\b(rm\s+-rf|wget\s+http|curl\s+http|chmod\s+[0-7]+|\/etc\/passwd|\/bin\/(ba)?sh|cmd\.exe|powershell)\b/i,
  /\$(ne|gt|gte|lt|lte|where|regex|or|and)\b/i,   // operadores de MongoDB
  /^\s*[=+@\-]\s*[a-z0-9]+\s*\(/i,                // fórmulas de Excel: =SUMA(...)
  /file:\/\//i,                // acceso a archivos
  /\bphp:\/\/|\bexpect:\/\//i  // envolturas de PHP
];

// Revisa un texto contra una lista de patrones. Si alguno coincide, regresa true.
Validar.coincideAlguno = function (texto, patrones) {
  var i;
  for (i = 0; i < patrones.length; i++) {
    if (patrones[i].test(texto)) {
      return true;
    }
  }
  return false;
};

// Revisa un texto buscando cualquier tipo de inyección.
// Regresa '' si está limpio, o un mensaje si encontró algo.
// El texto se revisa dos veces: tal como se escribió y ya "decodificado"
// (por si alguien escribió %3Cscript%3E para esconder el código).
Validar.inyeccion = function (valor) {
  var texto = Validar.aTexto(valor);
  var decodificado = texto;

  try {
    decodificado = decodeURIComponent(texto);
  } catch (error) {
    // Si no se puede decodificar, se revisa solo el texto original.
    decodificado = texto;
  }

  if (Validar.coincideAlguno(texto, Validar.PATRONES_XSS) ||
      Validar.coincideAlguno(decodificado, Validar.PATRONES_XSS)) {
    return 'El texto contiene símbolos o palabras de código que no están permitidos.';
  }
  if (Validar.coincideAlguno(texto, Validar.PATRONES_SQL) ||
      Validar.coincideAlguno(decodificado, Validar.PATRONES_SQL)) {
    return 'El texto contiene instrucciones o símbolos que no están permitidos.';
  }
  if (Validar.coincideAlguno(texto, Validar.PATRONES_COMANDOS) ||
      Validar.coincideAlguno(decodificado, Validar.PATRONES_COMANDOS)) {
    return 'El texto contiene comandos o rutas que no están permitidos.';
  }
  return '';
};


// ----------------------------------------------------------------------------
// 4. Revisiones generales de texto (las usan las demás reglas)
// ----------------------------------------------------------------------------

// Revisa que el valor sea un texto (no un arreglo ni un objeto).
Validar.esTexto = function (valor) {
  return typeof valor === 'string';
};

// Revisión básica común para cualquier campo de texto corto.
// etiqueta: el nombre del campo, para armar el mensaje ("El nombre", "La ubicación").
Validar.textoBasico = function (valor, etiqueta, minimo, maximo, obligatorio) {
  var texto;

  if (valor === null || valor === undefined || valor === '') {
    if (obligatorio === true) {
      return etiqueta + ': es obligatorio.';
    }
    return '';
  }
  if (!Validar.esTexto(valor)) {
    return etiqueta + ': no tiene un formato válido.';
  }

  texto = Validar.limpiar(valor);

  if (texto === '') {
    if (obligatorio === true) {
      return etiqueta + ': no puede estar vacío ni tener solo espacios.';
    }
    return '';
  }
  if (Validar.tieneCaracteresDeControl(texto, false)) {
    return etiqueta + ': contiene caracteres no permitidos.';
  }
  if (texto.length < minimo) {
    return etiqueta + ': debe tener al menos ' + minimo + ' caracteres.';
  }
  if (texto.length > maximo) {
    return etiqueta + ': no puede tener más de ' + maximo + ' caracteres.';
  }
  return '';
};


// ----------------------------------------------------------------------------
// 5. Reglas de cada tipo de campo
// ----------------------------------------------------------------------------

// ---- Nombres de personas (nombre, apellido paterno, apellido materno) ----
// Solo letras (con acentos y ñ), espacios, guion, punto y apóstrofo. Sin números.
Validar.nombrePersona = function (valor, etiqueta, maximo) {
  var texto;
  var mensaje;
  var letras;

  if (maximo === undefined) {
    maximo = 80;
  }
  mensaje = Validar.textoBasico(valor, etiqueta, 2, maximo, true);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);

  // Primero se buscan inyecciones, para dar un mensaje más claro.
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }

  if (/[0-9]/.test(texto)) {
    return etiqueta + ': no puede contener números.';
  }
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'\-]*$/.test(texto)) {
    return etiqueta + ': solo puede tener letras, espacios, guion, punto y apóstrofo.';
  }
  // Debe haber al menos 2 letras de verdad (no solo puntos o guiones).
  letras = texto.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  if (letras.length < 2) {
    return etiqueta + ': debe tener al menos 2 letras.';
  }
  // No se permiten 4 letras iguales seguidas (por ejemplo "aaaa").
  if (/(.)\1{3,}/i.test(texto)) {
    return etiqueta + ': tiene demasiados caracteres repetidos.';
  }
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }
  return '';
};

// ---- Correo electrónico ----
Validar.correo = function (valor) {
  var texto;
  var mensaje;
  var partes;
  var dominio;
  var usuario;
  var i;
  var dominioPermitido;

  mensaje = Validar.textoBasico(valor, 'Correo', 6, 150, true);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);

  if (texto.indexOf(' ') !== -1) {
    return 'El correo no puede tener espacios.';
  }
  if (texto.indexOf('@') === -1) {
    return 'El correo debe llevar el símbolo @.';
  }
  partes = texto.split('@');
  if (partes.length !== 2) {
    return 'El correo solo puede tener un símbolo @.';
  }
  usuario = partes[0];
  dominio = partes[1].toLowerCase();

  if (usuario === '' || dominio === '') {
    return 'El correo está incompleto.';
  }
  if (usuario.length > 64) {
    return 'La parte del correo antes del @ es demasiado larga.';
  }
  if (!/^[A-Za-z0-9._%+\-]+$/.test(usuario)) {
    return 'El correo contiene caracteres no permitidos.';
  }
  if (usuario.charAt(0) === '.' || usuario.charAt(usuario.length - 1) === '.') {
    return 'El correo no puede empezar ni terminar con punto antes del @.';
  }
  if (texto.indexOf('..') !== -1) {
    return 'El correo no puede tener dos puntos seguidos.';
  }
  if (!/^[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+$/.test(dominio)) {
    return 'El dominio del correo no es válido.';
  }

  // Solo se aceptan los dominios de la lista.
  dominioPermitido = false;
  for (i = 0; i < Validar.DOMINIOS_CORREO.length; i++) {
    if (dominio === Validar.DOMINIOS_CORREO[i]) {
      dominioPermitido = true;
    }
  }
  if (!dominioPermitido) {
    return 'Solo se aceptan correos @gmail.com o @hotmail.com.';
  }
  return '';
};

// Deja el correo en minúsculas y sin espacios (así "Prueba@Gmail.com" se guarda igual que "prueba@gmail.com").
Validar.normalizarCorreo = function (valor) {
  return Validar.limpiar(valor).toLowerCase();
};

// ---- Teléfono: exactamente 10 dígitos ----
// Se permiten espacios y guiones al escribirlo, pero se cuentan solo los dígitos.
Validar.telefono = function (valor, obligatorio) {
  var texto;
  var digitos;
  var mensaje;

  mensaje = Validar.textoBasico(valor, 'Teléfono', 1, 20, obligatorio);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);
  if (texto === '') {
    return '';
  }
  if (!/^[0-9 \-]+$/.test(texto)) {
    return 'El teléfono solo puede tener números, espacios y guiones.';
  }
  digitos = Validar.soloLosDigitos(texto);
  if (digitos.length !== 10) {
    return 'El teléfono debe tener exactamente 10 dígitos.';
  }
  if (/^(.)\1{9}$/.test(digitos)) {
    return 'El teléfono no es válido (todos los dígitos son iguales).';
  }
  return '';
};

// Quita todo lo que no sea un dígito.
Validar.soloLosDigitos = function (texto) {
  return Validar.aTexto(texto).replace(/[^0-9]/g, '');
};

// ---- Contraseña ----
// Mínimo 8 caracteres, máximo 64, con al menos una letra y un número, sin espacios.
Validar.contrasena = function (valor) {
  var texto;

  if (valor === null || valor === undefined || valor === '') {
    return 'La contraseña es obligatoria.';
  }
  if (!Validar.esTexto(valor)) {
    return 'La contraseña no tiene un formato válido.';
  }
  texto = valor; // la contraseña NO se limpia: cada carácter cuenta.

  if (texto.length < 8) {
    return 'La contraseña debe tener mínimo 8 caracteres.';
  }
  if (texto.length > 64) {
    return 'La contraseña no puede tener más de 64 caracteres.';
  }
  if (/\s/.test(texto)) {
    return 'La contraseña no puede tener espacios.';
  }
  if (Validar.tieneCaracteresDeControl(texto, false)) {
    return 'La contraseña contiene caracteres no permitidos.';
  }
  if (!/[A-Za-z]/.test(texto)) {
    return 'La contraseña debe tener al menos una letra.';
  }
  if (!/[0-9]/.test(texto)) {
    return 'La contraseña debe tener al menos un número.';
  }
  if (!/[A-Z]/.test(texto)) {
    return 'La contraseña debe tener al menos una letra mayúscula.';
  }
  if (!/[a-z]/.test(texto)) {
    return 'La contraseña debe tener al menos una letra minúscula.';
  }
  return '';
};

// Revisa que la contraseña y su confirmación sean iguales.
Validar.confirmacion = function (contrasena, confirmacion) {
  if (confirmacion === null || confirmacion === undefined || confirmacion === '') {
    return 'Debes confirmar la contraseña.';
  }
  if (contrasena !== confirmacion) {
    return 'Las contraseñas no coinciden.';
  }
  return '';
};

// ---- Ubicación (ciudad, calle, colonia) ----
// Letras, números, espacios y . , # - / ( ) :
Validar.ubicacion = function (valor, etiqueta, maximo) {
  var texto;
  var mensaje;
  var letras;

  if (maximo === undefined) {
    maximo = 150;
  }
  mensaje = Validar.textoBasico(valor, etiqueta, 5, maximo, true);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);

  // Primero se buscan inyecciones, para dar un mensaje más claro.
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }

  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,#\-\/():°]+$/.test(texto)) {
    return etiqueta + ': solo puede tener letras, números y los símbolos . , # - / ( ) :';
  }
  letras = texto.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  if (letras.length < 3) {
    return etiqueta + ': debe tener al menos 3 letras.';
  }
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }
  return '';
};

// ---- Nombre de un establecimiento (centro de acopio) ----
// Igual que la ubicación, pero también permite & (por ejemplo "Casa & Hogar").
Validar.nombreEstablecimiento = function (valor) {
  var texto;
  var mensaje;
  var letras;

  mensaje = Validar.textoBasico(valor, 'Nombre del establecimiento', 3, 120, true);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);

  // Primero se buscan inyecciones, para dar un mensaje más claro.
  mensaje = Validar.inyeccion(texto.replace(/&/g, ' '));
  if (mensaje !== '') {
    return 'Nombre del establecimiento' + ': ' + mensaje;
  }

  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,#\-\/():&']+$/.test(texto)) {
    return 'El nombre del establecimiento solo puede tener letras, números y los símbolos . , # - / ( ) : &';
  }
  letras = texto.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  if (letras.length < 3) {
    return 'El nombre del establecimiento debe tener al menos 3 letras.';
  }
  mensaje = Validar.inyeccion(texto.replace(/&/g, ' '));
  if (mensaje !== '') {
    return 'El nombre del establecimiento: ' + mensaje;
  }
  return '';
};

// ---- Texto libre (mensajes, descripciones, notas) ----
// Permite casi todo, pero rechaza HTML, SQL y comandos.
// opciones: { etiqueta, minimo, maximo, obligatorio, maxPalabras }
Validar.textoLibre = function (valor, opciones) {
  var etiqueta = opciones.etiqueta;
  var minimo = opciones.minimo;
  var maximo = opciones.maximo;
  var obligatorio = opciones.obligatorio;
  var maxPalabras = opciones.maxPalabras;
  var texto;
  var mensaje;

  if (minimo === undefined) {
    minimo = 0;
  }
  if (maximo === undefined) {
    maximo = 1000;
  }
  if (valor === null || valor === undefined || valor === '') {
    if (obligatorio === true) {
      return etiqueta + ': es obligatorio.';
    }
    return '';
  }
  if (!Validar.esTexto(valor)) {
    return etiqueta + ': no tiene un formato válido.';
  }
  texto = valor.trim();
  if (texto === '') {
    if (obligatorio === true) {
      return etiqueta + ': no puede tener solo espacios.';
    }
    return '';
  }
  if (Validar.tieneCaracteresDeControl(texto, true)) {
    return etiqueta + ': contiene caracteres no permitidos.';
  }
  if (texto.length < minimo) {
    return etiqueta + ': debe tener al menos ' + minimo + ' caracteres.';
  }
  if (texto.length > maximo) {
    return etiqueta + ': no puede tener más de ' + maximo + ' caracteres.';
  }
  if (maxPalabras !== undefined && Validar.contarPalabras(texto) > maxPalabras) {
    return etiqueta + ': no puede tener más de ' + maxPalabras + ' palabras.';
  }
  if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/.test(texto)) {
    return etiqueta + ': debe tener letras o números.';
  }
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }
  return '';
};

// ---- Nombre de un artículo ("Otro", insumo urgente, banco, titular) ----
// Letras, números, espacios y algunos símbolos simples.
Validar.nombreCorto = function (valor, etiqueta, maximo, obligatorio) {
  var texto;
  var mensaje;

  mensaje = Validar.textoBasico(valor, etiqueta, 2, maximo, obligatorio);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);
  if (texto === '') {
    return '';
  }

  // Primero se buscan inyecciones, para dar un mensaje más claro.
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,\-\/()]+$/.test(texto)) {
    return etiqueta + ': solo puede tener letras, números y los símbolos . , - / ( )';
  }
  if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(texto)) {
    return etiqueta + ': debe tener al menos una letra.';
  }
  mensaje = Validar.inyeccion(texto);
  if (mensaje !== '') {
    return etiqueta + ': ' + mensaje;
  }
  return '';
};

// ---- Texto de búsqueda ----
// En las búsquedas se permite poco: letras, números y espacios.
Validar.busqueda = function (valor) {
  var texto = Validar.limpiar(valor);
  if (texto === '') {
    return '';
  }
  if (texto.length > 60) {
    return 'La búsqueda no puede tener más de 60 caracteres.';
  }
  if (Validar.inyeccion(texto) !== '') {
    return 'La búsqueda contiene texto no permitido.';
  }
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,\-]+$/.test(texto)) {
    return 'La búsqueda solo puede tener letras, números, espacios, punto, coma y guion.';
  }
  return Validar.inyeccion(texto);
};

// ---- Dato de redes sociales (usuario o enlace) ----
Validar.redSocial = function (valor, etiqueta) {
  var texto;
  var mensaje;

  mensaje = Validar.textoBasico(valor, etiqueta, 2, 150, false);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);
  if (texto === '') {
    return '';
  }
  if (!/^[A-Za-z0-9@._\-\/:?=&%]+$/.test(texto)) {
    return etiqueta + ': tiene caracteres no permitidos.';
  }
  if (/^https?:\/\//i.test(texto) === false && texto.indexOf('/') !== -1 && texto.indexOf('.') === -1) {
    return etiqueta + ': no parece un enlace ni un usuario.';
  }
  // En los enlaces se permite ? = & : /, así que solo se buscan patrones peligrosos.
  if (/javascript\s*:|data\s*:|vbscript\s*:|\.\.\//i.test(texto)) {
    return etiqueta + ': tiene un enlace no permitido.';
  }
  if (Validar.coincideAlguno(texto, [/--/, /;/, /\bscript\b/i, /\bon[a-z]+\s*=/i, /\bunion\b/i, /\bselect\b/i])) {
    return etiqueta + ': contiene texto no permitido.';
  }
  return '';
};

// ---- Dirección web (sitio web) ----
Validar.sitioWeb = function (valor) {
  var texto;
  var mensaje;

  mensaje = Validar.textoBasico(valor, 'Sitio web', 4, 200, false);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);
  if (texto === '') {
    return '';
  }
  if (!/^https?:\/\/[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+(\/[A-Za-z0-9._~\-\/%?=&#]*)?$/i.test(texto)) {
    return 'El sitio web debe empezar con http:// o https:// y ser una dirección válida.';
  }
  if (Validar.coincideAlguno(texto, [/--/, /;/, /\bscript\b/i, /\bon[a-z]+\s*=/i, /javascript\s*:/i])) {
    return 'El sitio web contiene texto no permitido.';
  }
  return '';
};


// ---- CLABE interbancaria ----
// 18 dígitos. El último es un dígito de control que se calcula con los otros 17:
//   se multiplica cada dígito por 3, 7, 1, 3, 7, 1... y se toma solo la última cifra
//   de cada resultado; se suman todas, y el dígito de control es lo que falta
//   para llegar a la siguiente decena.
Validar.clabe = function (valor, obligatorio) {
  var texto;
  var pesos = [3, 7, 1];
  var suma = 0;
  var i;
  var producto;
  var digitoControl;

  if (valor === null || valor === undefined || valor === '') {
    if (obligatorio === true) {
      return 'La CLABE es obligatoria.';
    }
    return '';
  }
  if (!Validar.esTexto(valor)) {
    return 'La CLABE no tiene un formato válido.';
  }
  texto = valor.replace(/\s/g, '');
  if (texto === '') {
    if (obligatorio === true) {
      return 'La CLABE es obligatoria.';
    }
    return '';
  }
  if (!Validar.soloDigitos(texto)) {
    return 'La CLABE solo puede tener números.';
  }
  if (texto.length !== 18) {
    return 'La CLABE debe tener exactamente 18 dígitos.';
  }
  for (i = 0; i < 17; i++) {
    producto = parseInt(texto.charAt(i), 10) * pesos[i % 3];
    suma = suma + (producto % 10);
  }
  digitoControl = (10 - (suma % 10)) % 10;
  if (digitoControl !== parseInt(texto.charAt(17), 10)) {
    return 'La CLABE no es válida: el dígito de control no coincide.';
  }
  return '';
};

// ---- Fecha de nacimiento ----
// Debe ser una fecha real, no futura, y la persona debe tener 18 años o más.
Validar.fechaNacimiento = function (valor) {
  var texto;
  var fecha;
  var hoy;
  var edad;
  var cumple;

  if (valor === null || valor === undefined || valor === '') {
    return 'La fecha de nacimiento es obligatoria.';
  }
  if (!Validar.esTexto(valor)) {
    return 'La fecha de nacimiento no tiene un formato válido.';
  }
  texto = valor.trim();
  fecha = Validar.crearFecha(texto);
  if (fecha === null) {
    return 'La fecha de nacimiento no es una fecha válida.';
  }
  hoy = Validar.hoy();
  if (fecha.getTime() > hoy.getTime()) {
    return 'La fecha de nacimiento no puede ser futura.';
  }
  edad = hoy.getFullYear() - fecha.getFullYear();
  cumple = new Date(hoy.getFullYear(), fecha.getMonth(), fecha.getDate());
  if (hoy.getTime() < cumple.getTime()) {
    edad = edad - 1;
  }
  if (edad < Validar.EDAD_MINIMA) {
    return 'Debes tener al menos ' + Validar.EDAD_MINIMA + ' años para crear una cuenta.';
  }
  if (edad > Validar.EDAD_MAXIMA) {
    return 'La fecha de nacimiento no es válida.';
  }
  return '';
};

// ---- Fecha de entrega ----
// Debe ser hoy o después, y no más de 30 días adelante.
Validar.fechaEntrega = function (valor) {
  var fecha;
  var hoy;
  var limite;

  if (valor === null || valor === undefined || valor === '') {
    return 'La fecha de entrega es obligatoria.';
  }
  if (!Validar.esTexto(valor)) {
    return 'La fecha de entrega no tiene un formato válido.';
  }
  fecha = Validar.crearFecha(valor.trim());
  if (fecha === null) {
    return 'La fecha de entrega no es una fecha válida.';
  }
  hoy = Validar.hoy();
  limite = Validar.sumarDias(hoy, 30);
  if (fecha.getTime() < hoy.getTime()) {
    return 'La fecha de entrega no puede ser anterior a hoy.';
  }
  if (fecha.getTime() > limite.getTime()) {
    return 'La fecha de entrega no puede ser más de 30 días adelante.';
  }
  return '';
};

// ---- Fecha de caducidad ----
// obligatoria: true para los alimentos. Debe ser posterior a hoy.
Validar.caducidad = function (valor, obligatoria) {
  var fecha;
  var hoy;

  if (valor === null || valor === undefined || valor === '') {
    if (obligatoria === true) {
      return 'La fecha de caducidad es obligatoria para los alimentos.';
    }
    return '';
  }
  if (!Validar.esTexto(valor)) {
    return 'La fecha de caducidad no tiene un formato válido.';
  }
  fecha = Validar.crearFecha(valor.trim());
  if (fecha === null) {
    return 'La fecha de caducidad no es una fecha válida.';
  }
  hoy = Validar.hoy();
  if (fecha.getTime() <= hoy.getTime()) {
    return 'La fecha de caducidad debe ser posterior a hoy.';
  }
  if (fecha.getFullYear() > hoy.getFullYear() + 20) {
    return 'La fecha de caducidad es demasiado lejana.';
  }
  return '';
};

// ---- Fecha de una transferencia ----
// No puede ser futura ni de hace más de un año.
Validar.fechaTransferencia = function (valor) {
  var fecha;
  var hoy;
  var limite;

  if (valor === null || valor === undefined || valor === '') {
    return 'La fecha de la transferencia es obligatoria.';
  }
  if (!Validar.esTexto(valor)) {
    return 'La fecha de la transferencia no tiene un formato válido.';
  }
  fecha = Validar.crearFecha(valor.trim());
  if (fecha === null) {
    return 'La fecha de la transferencia no es una fecha válida.';
  }
  hoy = Validar.hoy();
  limite = Validar.sumarDias(hoy, -365);
  if (fecha.getTime() > hoy.getTime()) {
    return 'La fecha de la transferencia no puede ser futura.';
  }
  if (fecha.getTime() < limite.getTime()) {
    return 'La fecha de la transferencia no puede ser de hace más de un año.';
  }
  return '';
};

// ---- Número entero (cantidades) ----
Validar.entero = function (valor, etiqueta, minimo, maximo) {
  var texto;
  var numero;

  if (valor === null || valor === undefined || valor === '') {
    return etiqueta + ': es obligatoria.';
  }
  texto = Validar.aTexto(valor).trim();
  if (texto === '') {
    return etiqueta + ': es obligatoria.';
  }
  if (!/^-?[0-9]+$/.test(texto)) {
    return etiqueta + ': debe ser un número entero, sin decimales ni letras.';
  }
  if (texto.length > 9) {
    return etiqueta + ': es demasiado grande.';
  }
  numero = parseInt(texto, 10);
  if (numero < minimo) {
    return etiqueta + ': debe ser al menos ' + minimo + '.';
  }
  if (numero > maximo) {
    return etiqueta + ': no puede ser mayor a ' + maximo + '.';
  }
  return '';
};

// ---- Cantidad de un artículo ----
Validar.cantidad = function (valor) {
  return Validar.entero(valor, 'Cantidad', 1, Validar.CANTIDAD_MAXIMA);
};

// ---- Monto de dinero ----
// Número mayor a 0, con máximo 2 decimales, hasta $100,000.
Validar.monto = function (valor) {
  var texto;
  var numero;

  if (valor === null || valor === undefined || valor === '') {
    return 'El monto es obligatorio.';
  }
  texto = Validar.aTexto(valor).trim();
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(texto)) {
    return 'El monto debe ser un número positivo con máximo 2 decimales.';
  }
  numero = parseFloat(texto);
  if (numero <= 0) {
    return 'El monto debe ser mayor a $0.';
  }
  if (numero > Validar.MONTO_MAXIMO) {
    return 'El monto máximo es $100,000.';
  }
  return '';
};

// ---- Clave de rastreo de una transferencia ----
// Solo letras y números, entre 6 y 30 caracteres.
Validar.claveRastreo = function (valor) {
  var texto;
  var mensaje;

  mensaje = Validar.textoBasico(valor, 'Clave de rastreo', 6, 30, true);
  if (mensaje !== '') {
    return mensaje;
  }
  texto = Validar.limpiar(valor);
  if (!/^[A-Za-z0-9]+$/.test(texto)) {
    return 'La clave de rastreo solo puede tener letras y números, sin espacios ni símbolos.';
  }
  return '';
};

// ---- Selección de una lista (menús desplegables) ----
// Revisa que el valor sea uno de los permitidos. Así nadie inventa una opción
// que no existe en el menú.
Validar.seleccion = function (valor, permitidos, etiqueta) {
  var i;

  if (valor === null || valor === undefined || valor === '') {
    return 'Debes elegir ' + etiqueta + '.';
  }
  if (!Validar.esTexto(valor)) {
    return etiqueta + ': no tiene un formato válido.';
  }
  for (i = 0; i < permitidos.length; i++) {
    if (valor === permitidos[i]) {
      return '';
    }
  }
  return 'La opción elegida en ' + etiqueta + ' no es válida.';
};

// ---- Identificadores (números de la base de datos) ----
// Revisa que un id sea un número entero positivo.
Validar.idNumerico = function (valor, etiqueta) {
  var texto = Validar.aTexto(valor).trim();
  if (!/^[0-9]{1,12}$/.test(texto)) {
    return etiqueta + ': el valor no es válido.';
  }
  if (parseInt(texto, 10) < 1) {
    return etiqueta + ': el valor no es válido.';
  }
  return '';
};

// ---- Línea de insumos urgentes ----
// Recibe el texto de la caja (un insumo por línea) y revisa que sean máximo 10.
Validar.insumosUrgentes = function (valor) {
  var lineas;
  var i;
  var linea;
  var mensaje;
  var contador = 0;

  if (valor === null || valor === undefined || valor === '') {
    return '';
  }
  if (!Validar.esTexto(valor)) {
    return 'Los insumos urgentes no tienen un formato válido.';
  }
  lineas = valor.split('\n');
  for (i = 0; i < lineas.length; i++) {
    linea = Validar.limpiar(lineas[i]);
    if (linea === '') {
      continue;
    }
    contador = contador + 1;
    if (contador > 10) {
      return 'Máximo 10 insumos urgentes.';
    }
    mensaje = Validar.nombreCorto(linea, 'Insumo "' + linea.substring(0, 20) + '"', 100, true);
    if (mensaje !== '') {
      return mensaje;
    }
  }
  return '';
};


// ---- Horario de un centro ----
// Formatos válidos (los genera horario.js):
//   "Lunes a viernes, 09:00 a 17:00"
//   "Lunes, miércoles, sábado, 10:00 a 14:00"
//   "Sábado, 10:00 a 14:00"
Validar.indiceDia = function (nombre) {
  var i;
  var buscado = nombre.trim().toLowerCase();
  for (i = 0; i < Validar.DIAS_SEMANA.length; i++) {
    if (Validar.DIAS_SEMANA[i] === buscado) {
      return i;
    }
  }
  return -1;
};

// Convierte "09:30" en minutos desde medianoche (570). Regresa -1 si no es una hora válida.
Validar.horaAMinutos = function (texto) {
  var partes;
  var horas;
  var minutos;
  if (!/^[0-9]{2}:[0-9]{2}$/.test(texto)) {
    return -1;
  }
  partes = texto.split(':');
  horas = parseInt(partes[0], 10);
  minutos = parseInt(partes[1], 10);
  if (horas > 23 || minutos > 59) {
    return -1;
  }
  return horas * 60 + minutos;
};

Validar.horario = function (valor, obligatorio) {
  var texto;
  var posicion;
  var parteDias;
  var parteHoras;
  var horas;
  var abre;
  var cierra;
  var lista;
  var i;
  var rango;
  var primero;
  var ultimo;

  if (valor === null || valor === undefined || valor === '') {
    if (obligatorio === true) {
      return 'El horario es obligatorio.';
    }
    return '';
  }
  if (!Validar.esTexto(valor)) {
    return 'El horario no tiene un formato válido.';
  }
  texto = Validar.limpiar(valor);
  if (texto.length > 150) {
    return 'El horario es demasiado largo.';
  }

  // Se separa en dos partes con la última coma: los días y las horas.
  posicion = texto.lastIndexOf(',');
  if (posicion === -1) {
    return 'El horario debe tener días y horas. Elígelos con los botones.';
  }
  parteDias = texto.substring(0, posicion);
  parteHoras = texto.substring(posicion + 1).trim();

  // Las horas deben verse como "09:00 a 17:00".
  horas = parteHoras.split(' a ');
  if (horas.length !== 2) {
    return 'El horario debe indicar la hora de apertura y de cierre.';
  }
  abre = Validar.horaAMinutos(horas[0].trim());
  cierra = Validar.horaAMinutos(horas[1].trim());
  if (abre === -1 || cierra === -1) {
    return 'Las horas del horario no son válidas.';
  }
  if (abre < 5 * 60 || cierra > 23 * 60 + 30) {
    return 'El horario debe estar entre las 05:00 y las 23:30.';
  }
  if (abre >= cierra) {
    return 'La hora de apertura debe ser anterior a la de cierre.';
  }

  // Los días pueden ser un rango ("Lunes a viernes") o una lista ("Lunes, miércoles").
  if (parteDias.indexOf(' a ') !== -1) {
    rango = parteDias.split(' a ');
    if (rango.length !== 2) {
      return 'Los días del horario no son válidos.';
    }
    primero = Validar.indiceDia(rango[0]);
    ultimo = Validar.indiceDia(rango[1]);
    if (primero === -1 || ultimo === -1) {
      return 'Los días del horario no son válidos.';
    }
    if (primero >= ultimo) {
      return 'El rango de días del horario no es válido.';
    }
  } else {
    lista = parteDias.split(',');
    if (lista.length > 7) {
      return 'El horario tiene demasiados días.';
    }
    for (i = 0; i < lista.length; i++) {
      if (Validar.indiceDia(lista[i]) === -1) {
        return 'Los días del horario no son válidos.';
      }
    }
  }
  return '';
};


// ---- Archivos (solo en el navegador, y también el tamaño y tipo en el servidor) ----
// Revisa el tamaño y el tipo declarado. La revisión de los primeros bytes
// (la "firma" del archivo) está en Validar.revisarFirma.
// tiposPermitidos: por ejemplo ['image/jpeg', 'image/png', 'application/pdf']
Validar.archivo = function (nombre, tipo, tamano, tiposPermitidos, obligatorio) {
  var extension;
  var i;
  var permitido;
  var megas;

  if (nombre === null || nombre === undefined || nombre === '') {
    if (obligatorio === true) {
      return 'Debes elegir un archivo.';
    }
    return '';
  }
  if (!Validar.esTexto(nombre)) {
    return 'El nombre del archivo no es válido.';
  }
  if (nombre.length > 150) {
    return 'El nombre del archivo es demasiado largo.';
  }
  if (nombre.indexOf('/') !== -1 || nombre.indexOf('\\') !== -1 || nombre.indexOf('..') !== -1) {
    return 'El nombre del archivo no es válido.';
  }
  if (Validar.tieneCaracteresDeControl(nombre, false)) {
    return 'El nombre del archivo no es válido.';
  }
  // Nombres con doble extensión como "foto.php.jpg" o "virus.exe.png".
  if (/\.(php|exe|js|html?|sh|bat|cmd|py|jar|msi|svg)\./i.test(nombre)) {
    return 'El nombre del archivo no es válido.';
  }

  // Tipo del archivo.
  permitido = false;
  for (i = 0; i < tiposPermitidos.length; i++) {
    if (tipo === tiposPermitidos[i]) {
      permitido = true;
    }
  }
  if (!permitido) {
    return 'Tipo de archivo no permitido. Solo se aceptan imágenes JPG, PNG, WebP o PDF.';
  }

  // La extensión debe coincidir con el tipo.
  extension = nombre.substring(nombre.lastIndexOf('.') + 1).toLowerCase();
  if (tipo === 'image/jpeg' && extension !== 'jpg' && extension !== 'jpeg') {
    return 'La extensión del archivo no coincide con su tipo.';
  }
  if (tipo === 'image/png' && extension !== 'png') {
    return 'La extensión del archivo no coincide con su tipo.';
  }
  if (tipo === 'image/webp' && extension !== 'webp') {
    return 'La extensión del archivo no coincide con su tipo.';
  }
  if (tipo === 'application/pdf' && extension !== 'pdf') {
    return 'La extensión del archivo no coincide con su tipo.';
  }

  // Tamaño.
  if (tamano === 0) {
    return 'El archivo está vacío.';
  }
  if (tamano > Validar.MB_MAXIMOS * 1024 * 1024) {
    megas = (tamano / (1024 * 1024)).toFixed(1);
    return 'El archivo pesa ' + megas + ' MB y el máximo es ' + Validar.MB_MAXIMOS + ' MB.';
  }
  return '';
};

// Revisa los primeros bytes del archivo. Cada tipo de archivo empieza con una
// "firma" fija. Si alguien renombra un virus.exe a foto.jpg, la firma no coincide.
//   JPEG: FF D8 FF
//   PNG:  89 50 4E 47
//   WebP: "RIFF" ... "WEBP"
//   PDF:  "%PDF-"
// bytes: arreglo de números con los primeros 12 bytes del archivo.
Validar.firmaCorrecta = function (bytes, tipo) {
  if (tipo === 'image/jpeg') {
    return bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
  }
  if (tipo === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
  }
  if (tipo === 'image/webp') {
    return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
           bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  }
  if (tipo === 'application/pdf') {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2D;
  }
  return false;
};

// Revisa un archivo elegido en un <input type="file"> (solo en el navegador).
// Cuando termina, llama a la función "alTerminar" con el mensaje ('' si está bien).
Validar.revisarArchivo = function (archivo, tiposPermitidos, obligatorio, alTerminar) {
  var mensaje;
  var lector;
  var pedazo;

  if (!archivo) {
    if (obligatorio === true) {
      alTerminar('Debes elegir un archivo.');
    } else {
      alTerminar('');
    }
    return;
  }
  mensaje = Validar.archivo(archivo.name, archivo.type, archivo.size, tiposPermitidos, obligatorio);
  if (mensaje !== '') {
    alTerminar(mensaje);
    return;
  }
  // Se leen solo los primeros 12 bytes para revisar la firma.
  lector = new FileReader();
  lector.onload = function () {
    var bytes = new Uint8Array(lector.result);
    if (Validar.firmaCorrecta(bytes, archivo.type)) {
      alTerminar('');
    } else {
      alTerminar('El contenido del archivo no corresponde a un ' + archivo.type + ' real.');
    }
  };
  lector.onerror = function () {
    alTerminar('No se pudo leer el archivo.');
  };
  pedazo = archivo.slice(0, 12);
  lector.readAsArrayBuffer(pedazo);
};

// Tipos de archivo permitidos (los usan las páginas y el servidor).
Validar.TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
Validar.TIPOS_DOCUMENTO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];


// ----------------------------------------------------------------------------
// 6. Mostrar los errores en la página (solo funciona en el navegador)
// ----------------------------------------------------------------------------

// Muestra un mensaje de error debajo de un campo y lo marca en rojo.
// Si el mensaje está vacío, quita el error.
//   campo: el elemento <input>, <select> o <textarea>
Validar.mostrarError = function (campo, mensaje) {
  var aviso;
  var contenedor;

  if (!campo || typeof document === 'undefined') {
    return;
  }
  // setCustomValidity hace que el navegador no deje enviar el formulario.
  campo.setCustomValidity(mensaje);

  contenedor = campo.parentNode;
  aviso = contenedor.querySelector('.error-campo[data-para="' + campo.id + '"]');

  if (mensaje === '') {
    campo.classList.remove('invalido');
    if (aviso) {
      aviso.parentNode.removeChild(aviso);
    }
    return;
  }

  campo.classList.add('invalido');
  if (!aviso) {
    aviso = document.createElement('small');
    aviso.className = 'error-campo';
    aviso.setAttribute('data-para', campo.id);
    aviso.setAttribute('role', 'alert');
    contenedor.appendChild(aviso);
  }
  // textContent escribe el mensaje como texto simple (nunca como HTML).
  aviso.textContent = mensaje;
};

// Revisa un campo con una función de validación y muestra el error.
// Regresa true si el campo está bien.
//   revisar: una función SIN parámetros que regresa el mensaje.
Validar.probarCampo = function (campo, revisar) {
  var mensaje = revisar();
  Validar.mostrarError(campo, mensaje);
  return mensaje === '';
};

// Conecta un campo para que se revise cada vez que el usuario escribe o sale del campo.
Validar.vigilar = function (campo, revisar) {
  if (!campo) {
    return;
  }
  campo.addEventListener('input', function () {
    Validar.probarCampo(campo, revisar);
  });
  campo.addEventListener('blur', function () {
    Validar.probarCampo(campo, revisar);
  });
  campo.addEventListener('change', function () {
    Validar.probarCampo(campo, revisar);
  });
};

// Limpia todos los errores de un formulario.
Validar.limpiarErrores = function (formulario) {
  var avisos;
  var campos;
  var i;

  avisos = formulario.querySelectorAll('.error-campo');
  for (i = 0; i < avisos.length; i++) {
    avisos[i].parentNode.removeChild(avisos[i]);
  }
  campos = formulario.querySelectorAll('.invalido');
  for (i = 0; i < campos.length; i++) {
    campos[i].classList.remove('invalido');
    if (campos[i].setCustomValidity) {
      campos[i].setCustomValidity('');
    }
  }
};


// ----------------------------------------------------------------------------
// 7. Para que Node.js (el servidor) pueda usar este archivo
// ----------------------------------------------------------------------------
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Validar;
}
