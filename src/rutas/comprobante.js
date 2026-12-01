// ============================================================================
// comprobante.js
// Genera el comprobante de donación en PDF.
//
// Cuándo se usa: cuando un centro de acopio CONFIRMA una donación, el servidor
// llama a generarComprobante(). El PDF resultante:
//   1. Se envía por correo al donante y al centro (src/correo.js).
//   2. Se puede descargar después desde el panel de cualquiera de los dos.
//
// El PDF no se guarda en un archivo. Se arma en memoria con los datos que vienen
// de la base de datos y se entrega como un Buffer (un bloque de bytes).
//
// Se usa jsPDF, una librería que ya viene incluida en public/lib/ (no hay que instalarla).
// ============================================================================