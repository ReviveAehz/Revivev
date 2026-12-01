// Pruebas del comprobante en PDF. Se ejecutan con:  node --test
const test = require('node:test');
const assert = require('node:assert');
const { generarComprobante, armarFolio, nombreDeArchivo, textoPdf, fechaLarga } = require('../src/comprobante');

function datosDePrueba(cantidadDeArticulos) {
  const articulos = [];
  for (let i = 1; i <= cantidadDeArticulos; i++) {
    articulos.push({ nombre: 'Cobijas matrimoniales de lana ' + i, categoria: 'Ropa', cantidad: 4, estado: 'Entregado' });
  }
  return {
    folio: 'REV-2026-000123', donacionId: 15,
    donante: { nombre: 'Ana María Pérez López', correo: 'ana@gmail.com', telefono: '5512345678' },
    centro: { nombre: 'Casa Hogar San José', responsable: 'Luis Gómez', ubicacion: 'Calle 5 de Mayo #12, Col. Centro, CDMX', correo: 'casa@gmail.com', telefono: '5598765432' },
    fechaEntrega: '2026-12-05', horaEntrega: '10:30:00', confirmadoEn: '2026-12-05T16:40:00Z',
    articulos: articulos
  };
}

test('genera un PDF válido', () => {
  const pdf = generarComprobante(datosDePrueba(3));
  assert.strictEqual(pdf.slice(0, 5).toString(), '%PDF-');
  assert.ok(pdf.length > 1500);
});

test('con muchos artículos pasa a otras páginas', () => {
  const pdf = generarComprobante(datosDePrueba(60));
  assert.strictEqual(pdf.slice(0, 5).toString(), '%PDF-');
  assert.ok(pdf.toString('latin1').indexOf('/Count 3') !== -1 || pdf.toString('latin1').indexOf('/Count 2') !== -1);
});

test('no truena con datos vacíos o raros', () => {
  assert.ok(generarComprobante({}).length > 1000);
  const raro = datosDePrueba(1);
  raro.donante.nombre = ['x'];
  raro.centro.nombre = { a: 1 };
  raro.articulos[0].nombre = '<script>alert(1)</script> 😀 ' + 'x'.repeat(500);
  assert.strictEqual(generarComprobante(raro).slice(0, 5).toString(), '%PDF-');
});

test('apoyos', () => {
  assert.strictEqual(armarFolio(2026, 123), 'REV-2026-000123');
  assert.strictEqual(fechaLarga('2026-12-05'), '5 de diciembre de 2026');
  assert.strictEqual(textoPdf('Hola 😀'), 'Hola ?');
  assert.strictEqual(textoPdf(null), '');
  assert.strictEqual(nombreDeArchivo('REV-2026-000123'), 'comprobante-REV-2026-000123.pdf');
  assert.strictEqual(nombreDeArchivo('../../x'), 'comprobante-x.pdf');
});