// ============================================================================
// validaciones.js
// Todas las reglas para revisar lo que escribe el usuario.
//
// Este archivo se usa en DOS lugares:
//   1. En el navegador (las páginas lo cargan con <script>): avisa rápido al usuario.
//   2. En el servidor (Node.js lo carga con require): vuelve a revisar todo antes de
//      guardar en la base de datos, porque el navegador se puede saltar.
//
// Cómo funcionan las funciones:
//   - Cada función recibe el valor y devuelve un TEXTO.
//   - Si el texto está vacío ('') significa que el valor es correcto.
//   - Si el texto NO está vacío, es el mensaje de error que se le muestra al usuario.
//
// Ejemplo:
//   var mensaje = Validar.correo('hola@gmail.com');
//   if (mensaje !== '') { alert(mensaje); }
// ====================================================