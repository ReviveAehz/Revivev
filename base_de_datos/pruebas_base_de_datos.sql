-- =====================================================================
--  Pruebas de las reglas de la base de datos.
--  Cómo correrlas: SQL Editor (o psql) DESPUÉS de revive_base_de_datos.sql.
--  Cada prueba intenta guardar algo y dice si la base lo aceptó o lo rechazó.
--  Todo ocurre dentro de una transacción que se deshace al final (ROLLBACK):
--  no queda ningún dato de prueba en la base.
-- =====================================================================
begin;

create temp table resultados (n serial, prueba text, esperado text, obtenido text, ok boolean);

-- Ejecuta una instrucción y anota si fue ACEPTADA o RECHAZADA.
create function pg_temp.probar(nombre text, instruccion text, esperado text) returns void language plpgsql as $$
declare obtenido text;
begin
  begin
    execute instruccion;
    obtenido := 'aceptada';
  exception when others then
    obtenido := 'rechazada';
  end;
  insert into resultados (prueba, esperado, obtenido, ok) values (nombre, esperado, obtenido, obtenido = esperado);
end $$;

-- hash de bcrypt de ejemplo (60 caracteres)
\set hash '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234'

-- ---------- cuentas ----------
select pg_temp.probar('usuario con gmail y hash bcrypt', $q$insert into usuarios (id, correo, contrasena_hash, rol) values ('00000000-0000-0000-0000-000000000001', 'donante1@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'donante')$q$, 'aceptada');
select pg_temp.probar('usuario con correo yahoo', $q$insert into usuarios (correo, contrasena_hash, rol) values ('x@yahoo.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'donante')$q$, 'rechazada');
select pg_temp.probar('correo con mayúsculas', $q$insert into usuarios (correo, contrasena_hash, rol) values ('Mayus@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'donante')$q$, 'rechazada');
select pg_temp.probar('contraseña en texto normal (sin bcrypt)', $q$insert into usuarios (correo, contrasena_hash, rol) values ('plano@gmail.com', 'MiClave123', 'donante')$q$, 'rechazada');
select pg_temp.probar('correo repetido', $q$insert into usuarios (correo, contrasena_hash, rol) values ('donante1@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'donante')$q$, 'rechazada');
select pg_temp.probar('rol admin (no existe)', $q$insert into usuarios (correo, contrasena_hash, rol) values ('adm@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'admin')$q$, 'rechazada');
insert into usuarios (id, correo, contrasena_hash, rol) values ('00000000-0000-0000-0000-000000000002', 'centro1@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'centro');

-- ---------- donantes ----------
select pg_temp.probar('donante mayor de 18', $q$insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion, telefono) values ('00000000-0000-0000-0000-000000000001', 'Ana María', 'Pérez', 'López', '1995-05-10', 'Ciudad de México, CDMX', '5512345678')$q$, 'aceptada');
insert into usuarios (id, correo, contrasena_hash, rol) values ('00000000-0000-0000-0000-000000000003', 'menor@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'donante');
select pg_temp.probar('donante de 17 años', format($q$insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion) values ('00000000-0000-0000-0000-000000000003', 'Luis', 'Gómez', 'Ruiz', %L, 'Ciudad de México, CDMX')$q$, (hoy_mx() - interval '17 years')::date), 'rechazada');
select pg_temp.probar('nombre con números', $q$insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion) values ('00000000-0000-0000-0000-000000000003', 'Luis123', 'Gómez', 'Ruiz', '1990-01-01', 'Ciudad de México, CDMX')$q$, 'rechazada');
select pg_temp.probar('nombre con <script>', $q$insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion) values ('00000000-0000-0000-0000-000000000003', '<script>alert(1)</script>', 'Gómez', 'Ruiz', '1990-01-01', 'Ciudad de México, CDMX')$q$, 'rechazada');
select pg_temp.probar('nombre con '' OR ''1''=''1', $q$insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion) values ('00000000-0000-0000-0000-000000000003', ''' OR ''1''=''1', 'Gómez', 'Ruiz', '1990-01-01', 'Ciudad de México, CDMX')$q$, 'rechazada');
select pg_temp.probar('teléfono de 9 dígitos', $q$insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion, telefono) values ('00000000-0000-0000-0000-000000000003', 'Luis', 'Gómez', 'Ruiz', '1990-01-01', 'Ciudad de México, CDMX', '551234567')$q$, 'rechazada');

-- ---------- centros ----------
select pg_temp.probar('centro con horario correcto', $q$insert into centros (usuario_id, nombre, tipo_id, ubicacion, horario, responsable) values ('00000000-0000-0000-0000-000000000002', 'Casa Hogar San José', 2, 'Calle 5 de Mayo 12, CDMX', 'Lunes a viernes, 09:00 a 17:00', 'Luis Gómez')$q$, 'aceptada');
insert into usuarios (id, correo, contrasena_hash, rol) values ('00000000-0000-0000-0000-000000000004', 'centro2@gmail.com', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', 'centro');
select pg_temp.probar('horario con apertura posterior al cierre', $q$insert into centros (usuario_id, nombre, tipo_id, ubicacion, horario, responsable) values ('00000000-0000-0000-0000-000000000004', 'Centro Dos', 1, 'Calle 5 de Mayo 12, CDMX', 'Lunes a viernes, 17:00 a 09:00', 'Luis Gómez')$q$, 'rechazada');
select pg_temp.probar('horario en texto libre', $q$insert into centros (usuario_id, nombre, tipo_id, ubicacion, horario, responsable) values ('00000000-0000-0000-0000-000000000004', 'Centro Dos', 1, 'Calle 5 de Mayo 12, CDMX', 'todo el dia', 'Luis Gómez')$q$, 'rechazada');
select pg_temp.probar('descripción con <b>', $q$insert into centros (usuario_id, nombre, tipo_id, ubicacion, horario, responsable, descripcion) values ('00000000-0000-0000-0000-000000000004', 'Centro Dos', 1, 'Calle 5 de Mayo 12, CDMX', 'Lunes, 09:00 a 17:00', 'Luis Gómez', '<b>hola</b>')$q$, 'rechazada');
insert into centro_documentos (centro_id) values ('00000000-0000-0000-0000-000000000002');
select pg_temp.probar('aprobar centro sin documentos ni contactos', $q$update centros set verificacion = 'aprobado' where usuario_id = '00000000-0000-0000-0000-000000000002'$q$, 'rechazada');
select pg_temp.probar('CLABE válida', $q$insert into cuentas_bancarias (centro_id, banco, titular, clabe) values ('00000000-0000-0000-0000-000000000002', 'BBVA', 'Casa Hogar San José', '002010077777777771')$q$, 'aceptada');
select pg_temp.probar('CLABE con dígito de control incorrecto', $q$insert into cuentas_bancarias (centro_id, banco, titular, clabe) values ('00000000-0000-0000-0000-000000000002', 'BBVA', 'Casa Hogar San José', '002010077777777779')$q$, 'rechazada');
select pg_temp.probar('contacto teléfono inválido', $q$insert into centro_contactos (centro_id, tipo, valor) values ('00000000-0000-0000-0000-000000000002', 'telefono', '123')$q$, 'rechazada');
insert into centro_contactos (centro_id, tipo, valor) values ('00000000-0000-0000-0000-000000000002', 'telefono', '5598765432'), ('00000000-0000-0000-0000-000000000002', 'correo', 'casa@gmail.com');
insert into archivos (usuario_id, nombre, tipo, tamano, datos) values ('00000000-0000-0000-0000-000000000002', 'domicilio.pdf', 'application/pdf', 5, '\x255044462d'), ('00000000-0000-0000-0000-000000000002', 'ine.pdf', 'application/pdf', 5, '\x255044462d');
update centro_documentos set comprobante_domicilio_id = (select min(id) from archivos), identificacion_id = (select max(id) from archivos) where centro_id = '00000000-0000-0000-0000-000000000002';
select pg_temp.probar('aprobar centro completo', $q$update centros set verificacion = 'aprobado' where usuario_id = '00000000-0000-0000-0000-000000000002'$q$, 'aceptada');
select pg_temp.probar('tipo de centro que no existe', $q$insert into centros (usuario_id, nombre, tipo_id, ubicacion, horario, responsable) values ('00000000-0000-0000-0000-000000000004', 'Centro Tres', 99, 'Calle 5 de Mayo 12, CDMX', 'Lunes, 09:00 a 17:00', 'Luis Gómez')$q$, 'rechazada');
select pg_temp.probar('artículo que no existe en el catálogo', $q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion) values ('00000000-0000-0000-0000-000000000001', 9999, 1, 'nuevo')$q$, 'rechazada');
select pg_temp.probar('insumo urgente normal', $q$insert into insumos_urgentes (centro_id, nombre) values ('00000000-0000-0000-0000-000000000002', 'Pañales')$q$, 'aceptada');
insert into insumos_urgentes (centro_id, nombre) select '00000000-0000-0000-0000-000000000002', 'Insumo ' || g from generate_series(1, 9) g;
select pg_temp.probar('insumo urgente número 11', $q$insert into insumos_urgentes (centro_id, nombre) values ('00000000-0000-0000-0000-000000000002', 'Extra')$q$, 'rechazada');

-- ---------- archivos ----------
select pg_temp.probar('archivo con tipo exe', $q$insert into archivos (usuario_id, nombre, tipo, tamano, datos) values ('00000000-0000-0000-0000-000000000001', 'virus.exe', 'application/x-msdownload', 2, '\x4d5a')$q$, 'rechazada');
select pg_temp.probar('archivo de más de 5 MB', $q$insert into archivos (usuario_id, nombre, tipo, tamano, datos) values ('00000000-0000-0000-0000-000000000001', 'grande.png', 'image/png', 5242881, '\x00')$q$, 'rechazada');
select pg_temp.probar('archivo con tamaño que no coincide', $q$insert into archivos (usuario_id, nombre, tipo, tamano, datos) values ('00000000-0000-0000-0000-000000000001', 'a.png', 'image/png', 10, '\x89504e47')$q$, 'rechazada');
select pg_temp.probar('nombre de archivo con ../', $q$insert into archivos (usuario_id, nombre, tipo, tamano, datos) values ('00000000-0000-0000-0000-000000000001', '../a.png', 'image/png', 4, '\x89504e47')$q$, 'rechazada');

-- ---------- inventario ----------
select pg_temp.probar('artículo de ropa normal', $q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Ropa' and t.nombre='Camisa'), 4, 'nuevo')$q$, 'aceptada');
select pg_temp.probar('cantidad 1000', $q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Ropa' and t.nombre='Camisa'), 1000, 'nuevo')$q$, 'rechazada');
select pg_temp.probar('cantidad 0', $q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Ropa' and t.nombre='Camisa'), 0, 'nuevo')$q$, 'rechazada');
select pg_temp.probar('alimento sin caducidad', $q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Alimentos' and t.nombre='Pasta'), 2, 'nuevo')$q$, 'rechazada');
select pg_temp.probar('alimento con caducidad ayer', format($q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion, caducidad) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Alimentos' and t.nombre='Pasta'), 2, 'nuevo', %L)$q$, hoy_mx() - 1), 'rechazada');
select pg_temp.probar('alimento con caducidad futura', format($q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion, caducidad) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Alimentos' and t.nombre='Pasta'), 2, 'nuevo', %L)$q$, hoy_mx() + 60), 'aceptada');
select pg_temp.probar('nota con <script>', $q$insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion, notas) values ('00000000-0000-0000-0000-000000000001', (select t.id from tipos_articulo t join categorias c on c.id=t.categoria_id where c.nombre='Ropa' and t.nombre='Camisa'), 1, 'nuevo', '<script>x</script>')$q$, 'rechazada');

-- ---------- donaciones ----------
select pg_temp.probar('entrega en 3 días', format($q$insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', %L, '10:00')$q$, hoy_mx() + 3), 'aceptada');
select pg_temp.probar('entrega en 31 días', format($q$insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', %L, '10:00')$q$, hoy_mx() + 31), 'rechazada');
select pg_temp.probar('entrega ayer', format($q$insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', %L, '10:00')$q$, hoy_mx() - 1), 'rechazada');
select pg_temp.probar('entrega hoy con menos de 1 hora', format($q$insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', %L, %L)$q$, hoy_mx(), ((now() at time zone 'America/Mexico_City') + interval '10 minutes')::time), 'rechazada');
select pg_temp.probar('el donante aparece en la bandeja', $q$select 1/ (select count(*)::int from bandeja_centro where centro_id = '00000000-0000-0000-0000-000000000002')$q$, 'aceptada');
insert into donacion_articulos (articulo_id, donacion_id) values ((select min(id) from articulos), (select min(id) from donaciones));
select pg_temp.probar('pasar de pendiente a entregado (saltando un paso)', $q$update donacion_articulos set estado = 'entregado'$q$, 'rechazada');
select pg_temp.probar('pasar de pendiente a listo para entregar', $q$update donacion_articulos set estado = 'listo_para_entregar'$q$, 'aceptada');
select pg_temp.probar('eliminar cuenta con entregas pendientes', $q$delete from usuarios where id = '00000000-0000-0000-0000-000000000001'$q$, 'rechazada');
select pg_temp.probar('pasar de listo a entregado', $q$update donacion_articulos set estado = 'entregado'$q$, 'aceptada');
select pg_temp.probar('regresar de entregado a pendiente', $q$update donacion_articulos set estado = 'pendiente'$q$, 'rechazada');
select pg_temp.probar('entregado_en se llena solo', $q$select 1/(select count(*)::int from donacion_articulos where entregado_en is not null)$q$, 'aceptada');

-- ---------- dinero ----------
select pg_temp.probar('transferencia de $500', format($q$insert into transferencias (donante_id, cuenta_id, monto, fecha_transferencia, clave_rastreo) values ('00000000-0000-0000-0000-000000000001', (select min(id) from cuentas_bancarias), 500, %L, 'ABC123XYZ')$q$, hoy_mx()), 'aceptada');
select pg_temp.probar('transferencia de $100,000.01', format($q$insert into transferencias (donante_id, cuenta_id, monto, fecha_transferencia) values ('00000000-0000-0000-0000-000000000001', (select min(id) from cuentas_bancarias), 100000.01, %L)$q$, hoy_mx()), 'rechazada');
select pg_temp.probar('transferencia de $0', format($q$insert into transferencias (donante_id, cuenta_id, monto, fecha_transferencia) values ('00000000-0000-0000-0000-000000000001', (select min(id) from cuentas_bancarias), 0, %L)$q$, hoy_mx()), 'rechazada');
select pg_temp.probar('transferencia con fecha futura', format($q$insert into transferencias (donante_id, cuenta_id, monto, fecha_transferencia) values ('00000000-0000-0000-0000-000000000001', (select min(id) from cuentas_bancarias), 10, %L)$q$, hoy_mx() + 1), 'rechazada');
select pg_temp.probar('la referencia DON-0001 se genera sola', $q$select 1/(select count(*)::int from transferencias where referencia ~ '^DON-[0-9]{4}$')$q$, 'aceptada');

-- ---------- contacto y mensajes ----------
select pg_temp.probar('mensaje de contacto normal', $q$insert into mensajes_contacto (nombre, correo, asunto, mensaje) values ('Ana Pérez', 'ana@gmail.com', 'Tengo una duda', 'Quiero saber cómo donar ropa.')$q$, 'aceptada');
select pg_temp.probar('mensaje de contacto de 5 caracteres', $q$insert into mensajes_contacto (nombre, correo, asunto, mensaje) values ('Ana Pérez', 'ana@gmail.com', 'Tengo una duda', 'Hola.')$q$, 'rechazada');
select pg_temp.probar('mensaje de contacto de 1001 caracteres', $q$insert into mensajes_contacto (nombre, correo, asunto, mensaje) values ('Ana Pérez', 'ana@gmail.com', 'Tengo una duda', repeat('a', 1001))$q$, 'rechazada');
select pg_temp.probar('mensaje de contacto con <script>', $q$insert into mensajes_contacto (nombre, correo, asunto, mensaje) values ('Ana Pérez', 'ana@gmail.com', 'Tengo una duda', '<script>alert(1)</script>')$q$, 'rechazada');

-- ---------- comprobantes ----------
select pg_temp.probar('comprobante con folio válido', $q$insert into comprobantes (donacion_id, folio, donante_id, centro_id) select id, 'REV-2026-000001', donante_id, centro_id from donaciones limit 1$q$, 'aceptada');
select pg_temp.probar('segundo comprobante de la misma donación', $q$insert into comprobantes (donacion_id, folio, donante_id, centro_id) select id, 'REV-2026-000002', donante_id, centro_id from donaciones limit 1$q$, 'rechazada');
select pg_temp.probar('comprobante con folio inválido', $q$insert into comprobantes (donacion_id, folio, donante_id, centro_id) select id, 'XYZ', donante_id, centro_id from donaciones limit 1$q$, 'rechazada');

-- ---------- resultado ----------
select n as "#", prueba, esperado, obtenido, case when ok then 'OK' else '*** FALLÓ ***' end as resultado from resultados order by n;
select count(*) filter (where ok) as correctas, count(*) filter (where not ok) as fallidas, count(*) as total from resultados;

rollback;