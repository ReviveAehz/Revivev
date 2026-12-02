// Lee las variables privadas del archivo .env antes de iniciar el servidor.
// Así las contraseñas no se escriben dentro del código.
var fs = require('fs');
var path = require('path');

var ARCHIVO_ENV = path.join(__dirname, '..', '.env');

if (fs.existsSync(ARCHIVO_ENV)) {
  var lineas = fs.readFileSync(ARCHIVO_ENV, 'utf8').split(/\r?\n/);

  for (var i = 0; i < lineas.length; i++) {
    var texto = lineas[i].trim();

    // Se ignoran las líneas vacías, los comentarios y las que no tienen "=".
    if (texto === '' || texto.charAt(0) === '#' || texto.indexOf('=') === -1) {
      continue;
    }

    var indice = texto.indexOf('=');
    var nombre = texto.slice(0, indice).trim();
    var valor = texto.slice(indice + 1).trim().replace(/^["']|["']$/g, '');

    // Si la variable ya existe (por ejemplo, la puso Render), no se sobrescribe.
    if (process.env[nombre] === undefined) {
      process.env[nombre] = valor;
    }
  }
}