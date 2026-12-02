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

const path = require('path');
const modulo = require(path.join(__dirname, '..', 'public', 'lib', 'jspdf.umd.min.js'));
const jsPDF = modulo.jsPDF || modulo.default || modulo;


// ----------------------------------------------------------------------------
// 1. Funciones de apoyo
// ----------------------------------------------------------------------------

// Nombres de los meses para escribir las fechas.
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Deja un texto seguro para ponerlo en el PDF:
//   - Si no es un texto, lo convierte (o lo deja vacío).
//   - Quita los caracteres de control.
//   - Cambia por "?" los caracteres que la fuente básica del PDF no puede dibujar
//     (por ejemplo emojis). Los acentos y la ñ sí se dibujan bien.
//   - Corta el texto si es demasiado largo.
function textoPdf(valor, maximo) {
  let texto = '';
  let resultado = '';
  let i = 0;
  let codigo = 0;

  if (valor === null || valor === undefined) {
    return '';
  }
  if (typeof valor === 'string' || typeof valor === 'number') {
    texto = String(valor);
  } else {
    return '';
  }
  if (maximo === undefined) {
    maximo = 200;
  }
  texto = texto.replace(/\s+/g, ' ').trim();
  for (i = 0; i < texto.length; i++) {
    codigo = texto.charCodeAt(i);
    if (codigo < 32 || codigo === 127) {
      continue;
    }
    if (codigo >= 0xDC00 && codigo <= 0xDFFF) {
      continue; // segunda mitad de un emoji: ya se puso un ? con la primera mitad
    }
    if (codigo > 255) {
      resultado = resultado + '?';
    } else {
      resultado = resultado + texto.charAt(i);
    }
  }
  if (resultado.length > maximo) {
    resultado = resultado.substring(0, maximo - 3) + '...';
  }
  return resultado;
}

// Convierte "2026-11-28" en "28 de noviembre de 2026".
function fechaLarga(texto) {
  const partes = String(texto || '').substring(0, 10).split('-');
  if (partes.length !== 3) {
    return '';
  }
  const mes = parseInt(partes[1], 10);
  if (isNaN(mes) || mes < 1 || mes > 12) {
    return '';
  }
  return parseInt(partes[2], 10) + ' de ' + MESES[mes - 1] + ' de ' + partes[0];
}

// Convierte "14:30:00" en "14:30".
function horaCorta(texto) {
  return String(texto || '').substring(0, 5);
}

// Convierte una fecha con hora (de la base de datos) en un texto con la hora de la Ciudad de México.
function fechaHora(valor) {
  if (!valor) {
    return '';
  }
  const fecha = new Date(valor);
  if (isNaN(fecha.getTime())) {
    return '';
  }
  return fecha.toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  });
}

// Arma el folio: REV-2026-000123 (año y número de comprobante con 6 dígitos).
function armarFolio(anio, numero) {
  let texto = String(numero);
  while (texto.length < 6) {
    texto = '0' + texto;
  }
  return 'REV-' + anio + '-' + texto;
}


// ----------------------------------------------------------------------------
// 2. Dibujar el PDF
// ----------------------------------------------------------------------------

// Medidas de la hoja (en milímetros, tamaño carta A4).
const ANCHO = 210;
const ALTO = 297;
const MARGEN = 18;
const LIMITE_INFERIOR = 270; // a partir de aquí se cambia de página

// Colores (iguales a los de la página).
const AZUL_OSCURO = [13, 71, 161];
const AZUL_CLARO = [227, 242, 253];
const GRIS = [59, 74, 90];
const NEGRO = [0, 0, 0];

// Dibuja el encabezado azul de la primera página.
function dibujarEncabezado(doc, folio) {
  doc.setFillColor(AZUL_OSCURO[0], AZUL_OSCURO[1], AZUL_OSCURO[2]);
  doc.rect(0, 0, ANCHO, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text('Revive', MARGEN, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text('Comprobante de donación', MARGEN, 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Folio', ANCHO - MARGEN, 15, { align: 'right' });
  doc.setFontSize(15);
  doc.text(folio, ANCHO - MARGEN, 24, { align: 'right' });

  doc.setTextColor(NEGRO[0], NEGRO[1], NEGRO[2]);
}

// Dibuja un título de sección con una línea abajo. Regresa la nueva posición vertical.
function dibujarTitulo(doc, texto, y) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(AZUL_OSCURO[0], AZUL_OSCURO[1], AZUL_OSCURO[2]);
  doc.text(texto, MARGEN, y);
  doc.setDrawColor(AZUL_OSCURO[0], AZUL_OSCURO[1], AZUL_OSCURO[2]);
  doc.setLineWidth(0.5);
  doc.line(MARGEN, y + 2, ANCHO - MARGEN, y + 2);
  doc.setTextColor(NEGRO[0], NEGRO[1], NEGRO[2]);
  return y + 9;
}

// Dibuja una línea "Etiqueta: valor". Regresa la nueva posición vertical.
function dibujarDato(doc, etiqueta, valor, x, y, ancho) {
  let lineas = [];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(etiqueta, x, y);
  doc.setFont('helvetica', 'normal');
  lineas = doc.splitTextToSize(valor === '' ? 'No registrado' : valor, ancho);
  doc.text(lineas, x, y + 5);
  return y + 5 + lineas.length * 4.6 + 2;
}

// Dibuja los números de página en todas las hojas.
function dibujarPies(doc) {
  const total = doc.getNumberOfPages();
  let pagina = 1;
  for (pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.line(MARGEN, 284, ANCHO - MARGEN, 284);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(GRIS[0], GRIS[1], GRIS[2]);
    doc.text('Revive - Equipo 7. Documento generado automáticamente.', MARGEN, 289);
    doc.text('Página ' + pagina + ' de ' + total, ANCHO - MARGEN, 289, { align: 'right' });
  }
}

// Dibuja la fila de títulos de la tabla de artículos. Regresa la nueva posición vertical.
function dibujarCabeceraTabla(doc, y) {
  doc.setFillColor(AZUL_CLARO[0], AZUL_CLARO[1], AZUL_CLARO[2]);
  doc.rect(MARGEN, y - 5, ANCHO - 2 * MARGEN, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('#', MARGEN + 2, y);
  doc.text('Artículo', MARGEN + 12, y);
  doc.text('Categoría', MARGEN + 85, y);
  doc.text('Cantidad', MARGEN + 128, y);
  doc.text('Estado', MARGEN + 150, y);
  return y + 8;
}


// ----------------------------------------------------------------------------
// 3. Función principal
// ----------------------------------------------------------------------------

// Genera el comprobante y regresa un Buffer con el PDF.
//
// datos = {
//   folio:        'REV-2026-000123',
//   donacionId:   15,
//   donante:      { nombre, correo, telefono, ubicacion },
//   centro:       { nombre, ubicacion, responsable, telefono, correo, horario },
//   fechaEntrega: '2026-12-05',
//   horaEntrega:  '10:30:00',
//   confirmadoEn: '2026-12-05T16:40:00Z',     (cuando el centro confirmó)
//   articulos:    [ { nombre, categoria, cantidad, estado } ]
// }
function generarComprobante(datos) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const folio = textoPdf(datos.folio, 20);
  const donante = datos.donante || {};
  const centro = datos.centro || {};
  const articulos = Array.isArray(datos.articulos) ? datos.articulos : [];
  const mitad = (ANCHO - 2 * MARGEN) / 2;
  let y = 46;
  let yIzquierda = 0;
  let yDerecha = 0;
  let i = 0;
  let fila = null;
  let lineasNombre = [];
  let alto = 0;
  let totalUnidades = 0;

  dibujarEncabezado(doc, folio);

  // ---- Datos de la donación ----
  y = dibujarTitulo(doc, 'Datos de la donación', y);
  yIzquierda = dibujarDato(doc, 'Número de donación', '#' + textoPdf(datos.donacionId, 12), MARGEN, y, mitad - 4);
  yDerecha = dibujarDato(doc, 'Entrega programada',
    fechaLarga(datos.fechaEntrega) + ', ' + horaCorta(datos.horaEntrega) + ' h', MARGEN + mitad, y, mitad - 4);
  y = Math.max(yIzquierda, yDerecha);
  yIzquierda = dibujarDato(doc, 'Confirmada por el centro el', textoPdf(fechaHora(datos.confirmadoEn), 60), MARGEN, y, mitad - 4);
  yDerecha = dibujarDato(doc, 'Comprobante emitido el', textoPdf(fechaHora(new Date()), 60), MARGEN + mitad, y, mitad - 4);
  y = Math.max(yIzquierda, yDerecha) + 4;

  // ---- Donante y centro, en dos columnas ----
  y = dibujarTitulo(doc, 'Partes', y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Donante', MARGEN, y);
  doc.text('Centro de acopio', MARGEN + mitad, y);
  y = y + 6;

  yIzquierda = dibujarDato(doc, 'Nombre', textoPdf(donante.nombre, 120), MARGEN, y, mitad - 4);
  yIzquierda = dibujarDato(doc, 'Correo', textoPdf(donante.correo, 150), MARGEN, yIzquierda, mitad - 4);
  yIzquierda = dibujarDato(doc, 'Teléfono', textoPdf(donante.telefono, 20), MARGEN, yIzquierda, mitad - 4);

  yDerecha = dibujarDato(doc, 'Establecimiento', textoPdf(centro.nombre, 120), MARGEN + mitad, y, mitad - 4);
  yDerecha = dibujarDato(doc, 'Responsable', textoPdf(centro.responsable, 120), MARGEN + mitad, yDerecha, mitad - 4);
  yDerecha = dibujarDato(doc, 'Ubicación', textoPdf(centro.ubicacion, 255), MARGEN + mitad, yDerecha, mitad - 4);
  yDerecha = dibujarDato(doc, 'Correo', textoPdf(centro.correo, 150), MARGEN + mitad, yDerecha, mitad - 4);
  yDerecha = dibujarDato(doc, 'Teléfono', textoPdf(centro.telefono, 20), MARGEN + mitad, yDerecha, mitad - 4);
  y = Math.max(yIzquierda, yDerecha) + 4;

  // ---- Tabla de artículos ----
  if (y > 215) {
    doc.addPage();
    y = 24;
  }
  y = dibujarTitulo(doc, 'Artículos de la donación', y);
  y = dibujarCabeceraTabla(doc, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  for (i = 0; i < articulos.length; i++) {
    fila = articulos[i] || {};
    lineasNombre = doc.splitTextToSize(textoPdf(fila.nombre, 120), 68);
    alto = Math.max(lineasNombre.length * 4.6, 5) + 3;

    // Si la fila ya no cabe en la hoja, se pasa a una nueva con su cabecera.
    if (y + alto > LIMITE_INFERIOR) {
      doc.addPage();
      y = dibujarCabeceraTabla(doc, 24);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
    }

    doc.text(String(i + 1), MARGEN + 2, y);
    doc.text(lineasNombre, MARGEN + 12, y);
    doc.text(textoPdf(fila.categoria, 30), MARGEN + 85, y);
    doc.text(textoPdf(fila.cantidad, 6), MARGEN + 128, y);
    doc.text(textoPdf(fila.estado, 20), MARGEN + 150, y);

    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.2);
    doc.line(MARGEN, y + alto - 3.5, ANCHO - MARGEN, y + alto - 3.5);

    totalUnidades = totalUnidades + (parseInt(fila.cantidad, 10) || 0);
    y = y + alto;
  }

  // ---- Totales ----
  if (y + 30 > LIMITE_INFERIOR) {
    doc.addPage();
    y = 24;
  }
  y = y + 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Total de artículos: ' + articulos.length + '     Total de unidades: ' + totalUnidades, MARGEN, y);
  y = y + 12;

  // ---- Constancia ----
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(GRIS[0], GRIS[1], GRIS[2]);
  const nota = 'Este comprobante certifica que el centro de acopio indicado confirmó en la plataforma Revive ' +
    'la recepción de los artículos listados. Se genera automáticamente y su folio puede consultarse ' +
    'dentro de la plataforma por el donante y por el centro.';
  doc.text(doc.splitTextToSize(nota, ANCHO - 2 * MARGEN), MARGEN, y);
  doc.setTextColor(NEGRO[0], NEGRO[1], NEGRO[2]);

  dibujarPies(doc);

  return Buffer.from(doc.output('arraybuffer'));
}

// Nombre sugerido para el archivo al descargarlo o adjuntarlo al correo.
function nombreDeArchivo(folio) {
  return 'comprobante-' + String(folio).replace(/[^A-Za-z0-9\-]/g, '') + '.pdf';
}

module.exports = { generarComprobante, armarFolio, nombreDeArchivo, textoPdf, fechaLarga, horaCorta };
