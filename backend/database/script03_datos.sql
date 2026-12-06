USE DBSANTARITA
GO
/* =========================================================
   DISTRIBUIDORA SANTA RITA - Script 03: DATOS DE PRUEBA
   Ejecutar UNA SOLA VEZ, con DBSANTARITA seleccionada,
   después de los scripts 01 y 02. Datos ficticios.
   ========================================================= */

-- Usuarios de prueba (los mismos del frontend)
INSERT INTO TM_USUARIO(TIPODOCUMENTO, NUMERODOCUMENTO, NOMBRENEGOCIO, NOMBRECONTACTO, DIRECCION, TELEFONO, CORREO, PASSWORDUSUARIO, ROL, LINEACREDITO, SALDODEUDA)
VALUES
('RUC', '10456789012', 'Bodega Doña Rosa',         'Rosa Fernández', 'Av. Augusto B. Leguía 123, Olmos', '987654321', 'cliente@santarita.pe',  'Cliente123',  'cliente',       1500, 0),
('DNI', '40123456',    'Distribuidora Santa Rita', 'Ana Torres',     'Olmos, Lambayeque',                '912345678', 'admin@santarita.pe',    'Admin123',    'administrador', 0, 0),
('DNI', '41234567',    'Distribuidora Santa Rita', 'Luis Ramos',     'Olmos, Lambayeque',                '923456789', 'despacho@santarita.pe', 'Despacho123', 'despachador',   0, 0),
('DNI', '42345678',    'Distribuidora Santa Rita', 'Carmen Díaz',    'Olmos, Lambayeque',                '934567890', 'gerencia@santarita.pe', 'Gerente123',  'gerente',       0, 0)
GO

-- Productos (IDs 1 a 12, igual que el frontend)
INSERT INTO TM_PRODUCTO(NOMBRE, MARCA, CATEGORIA, STOCK, STOCKMINIMO)
VALUES
('Arroz extra 5 kg',          'Valle Norte',      'Abarrotes',           120, 30),
('Azúcar rubia 1 kg',         'Dulce Sol',        'Abarrotes',           300, 50),
('Aceite vegetal 1 L',        'Oro del Campo',    'Abarrotes',           144, 24),
('Fideo spaghetti 500 g',     'Pastas del Norte', 'Abarrotes',           240, 40),
('Gaseosa 3 L',               'Refresco Andino',  'Bebidas',              96, 24),
('Agua mineral 625 ml',       'Agua Pura',        'Bebidas',               0, 30),
('Leche evaporada 400 g',     'Vaca Feliz',       'Lácteos y conservas', 480, 96),
('Atún en aceite 140 g',      'Mar del Sur',      'Lácteos y conservas', 192, 48),
('Detergente en polvo 900 g', 'Blanco Total',     'Limpieza',             60, 24),
('Lejía 1 L',                 'Blanco Total',     'Limpieza',            144, 24),
('Jabón de tocador 90 g',     'Suave Piel',       'Cuidado personal',    288, 72),
('Galletas de soda',          'Crocante',         'Golosinas',           400, 80)
GO

INSERT INTO TM_PRESENTACION(IDPRODUCTO, TIPO, UNIDADES, PRECIO, DESDECANTIDAD, PRECIOESCALA)
VALUES
(1,  'Unidad',       1,  19.50, NULL, NULL),
(1,  'Saco x 10',    10, 185.00, 5,   179.00),
(2,  'Unidad',       1,   4.20, NULL, NULL),
(2,  'Paquete x 10', 10,  40.00, 5,    38.50),
(3,  'Unidad',       1,   8.90, NULL, NULL),
(3,  'Caja x 12',    12, 102.00, 5,    98.00),
(4,  'Unidad',       1,   2.80, NULL, NULL),
(4,  'Paquete x 20', 20,  52.00, NULL, NULL),
(5,  'Unidad',       1,   9.50, NULL, NULL),
(5,  'Paquete x 6',  6,   54.00, 5,    51.00),
(6,  'Unidad',       1,   1.50, NULL, NULL),
(6,  'Paquete x 15', 15,  19.50, NULL, NULL),
(7,  'Unidad',       1,   3.90, NULL, NULL),
(7,  'Caja x 48',    48, 180.00, 3,   174.00),
(8,  'Unidad',       1,   5.50, NULL, NULL),
(8,  'Caja x 48',    48, 252.00, NULL, NULL),
(9,  'Unidad',       1,   9.80, NULL, NULL),
(9,  'Caja x 12',    12, 112.00, NULL, NULL),
(10, 'Unidad',       1,   3.20, NULL, NULL),
(10, 'Caja x 12',    12,  36.00, 5,    34.50),
(11, 'Unidad',       1,   2.50, NULL, NULL),
(11, 'Caja x 72',    72, 165.00, NULL, NULL),
(12, 'Unidad',       1,   1.20, NULL, NULL),
(12, 'Caja x 40',    40,  44.00, 5,    42.00)
GO
