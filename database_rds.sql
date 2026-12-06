/* ============================================================================
   Santa Rita Mayorista — Script de Base de Datos MVP (10 Tablas Núcleo)
   Motor objetivo : Microsoft SQL Server (Amazon RDS)
   Proyecto       : Distribuidora Santa Rita S.A.C. (Olmos, Lambayeque)
   Basado en      : ANALISIS_BD.md y archivos mock de Angular
   ============================================================================
   Notas de ejecución en Amazon RDS:
   1. Si la base de datos aún no existe en tu instancia RDS, descomenta el
      bloque de creación y selección de base de datos al inicio.
   2. En Amazon RDS, SQL Server gestiona automáticamente las rutas de archivos
      (.mdf / .ldf), por lo que NO se deben especificar rutas físicas (ON PRIMARY).
   3. La collation Modern_Spanish_CI_AI permite búsquedas insensibles a
      mayúsculas y tildes (ej.: buscar "azucar" encuentra "Azúcar rubia 1 kg").
   ============================================================================ */

/*
-- Descomentar solo si aún no creaste la base de datos en Amazon RDS:
IF DB_ID(N'SantaRitaMayoristaDB') IS NULL
BEGIN
    CREATE DATABASE [SantaRitaMayoristaDB]
        COLLATE Modern_Spanish_CI_AI;
END
GO

USE [SantaRitaMayoristaDB];
GO
*/

SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================================
   SECCIÓN 1: CREACIÓN DE SECUENCIA Y TABLAS NÚCLEO (MVP — 10 TABLAS)
   Orden estricto por dependencias de llaves foráneas:
     1. Roles
     2. Usuarios
     3. Clientes
     4. Categorias
     5. Marcas
     6. Productos
     7. PresentacionesProducto
     8. Pedidos (+ Secuencia SeqNumeroPedido)
     9. DetallePedido
    10. ConsultasContacto
   ============================================================================ */

-- ----------------------------------------------------------------------------
-- 1. Tabla: Roles
-- Catálogo de perfiles de acceso (Customer.rol en Angular)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Roles (
    rol_id       TINYINT IDENTITY(1,1) NOT NULL,
    codigo       VARCHAR(30)           NOT NULL,
    nombre       NVARCHAR(50)          NOT NULL,
    descripcion  NVARCHAR(200)         NULL,
    activo       BIT                   NOT NULL CONSTRAINT DF_Roles_Activo DEFAULT (1),

    CONSTRAINT PK_Roles PRIMARY KEY CLUSTERED (rol_id),
    CONSTRAINT UQ_Roles_Codigo UNIQUE (codigo)
);
GO

-- ----------------------------------------------------------------------------
-- 2. Tabla: Usuarios
-- Credenciales e identidad para clientes mayoristas y personal interno
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Usuarios (
    usuario_id          INT IDENTITY(1,1) NOT NULL,
    rol_id              TINYINT           NOT NULL,
    tipo_documento      VARCHAR(10)       NOT NULL,
    numero_documento    VARCHAR(11)       NOT NULL,
    nombre_contacto     NVARCHAR(120)     NOT NULL,
    telefono            VARCHAR(15)       NOT NULL,
    correo              NVARCHAR(150)     NOT NULL,
    password_hash       NVARCHAR(255)     NOT NULL,
    activo              BIT               NOT NULL CONSTRAINT DF_Usuarios_Activo DEFAULT (1),
    ultimo_acceso       DATETIME2(0)      NULL,
    fecha_creacion      DATETIME2(0)      NOT NULL CONSTRAINT DF_Usuarios_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_actualizacion DATETIME2(0)      NULL,

    CONSTRAINT PK_Usuarios PRIMARY KEY CLUSTERED (usuario_id),
    CONSTRAINT FK_Usuarios_Roles FOREIGN KEY (rol_id) REFERENCES dbo.Roles (rol_id),
    CONSTRAINT UQ_Usuarios_NumeroDocumento UNIQUE (numero_documento),
    CONSTRAINT UQ_Usuarios_Correo UNIQUE (correo),
    CONSTRAINT CK_Usuarios_TipoDocumento CHECK (tipo_documento IN ('RUC', 'DNI')),
    CONSTRAINT CK_Usuarios_DocumentoLongitud CHECK (
        (tipo_documento = 'DNI' AND LEN(numero_documento) = 8)
        OR (tipo_documento = 'RUC' AND LEN(numero_documento) = 11)
    )
);
GO

-- ----------------------------------------------------------------------------
-- 3. Tabla: Clientes
-- Extensión comercial 1:1 de Usuarios exclusiva para el rol 'cliente'
-- (Nota MVP: zona_id se omite al no incluir la tabla complementaria ZonasReparto)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Clientes (
    cliente_id                  INT IDENTITY(1,1) NOT NULL,
    usuario_id                  INT               NOT NULL,
    nombre_negocio              NVARCHAR(150)     NOT NULL,
    direccion                   NVARCHAR(250)     NOT NULL,
    linea_credito               DECIMAL(12,2)     NOT NULL CONSTRAINT DF_Clientes_LineaCredito DEFAULT (0.00),
    saldo_deuda                 DECIMAL(12,2)     NOT NULL CONSTRAINT DF_Clientes_SaldoDeuda DEFAULT (0.00),
    acepta_privacidad           BIT               NOT NULL CONSTRAINT DF_Clientes_AceptaPrivacidad DEFAULT (1),
    fecha_aceptacion_privacidad DATETIME2(0)      NOT NULL CONSTRAINT DF_Clientes_FechaAceptacionPrivacidad DEFAULT (SYSUTCDATETIME()),
    activo                      BIT               NOT NULL CONSTRAINT DF_Clientes_Activo DEFAULT (1),
    fecha_creacion              DATETIME2(0)      NOT NULL CONSTRAINT DF_Clientes_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_actualizacion         DATETIME2(0)      NULL,

    CONSTRAINT PK_Clientes PRIMARY KEY CLUSTERED (cliente_id),
    CONSTRAINT UQ_Clientes_Usuario UNIQUE (usuario_id),
    CONSTRAINT FK_Clientes_Usuarios FOREIGN KEY (usuario_id) REFERENCES dbo.Usuarios (usuario_id),
    CONSTRAINT CK_Clientes_LineaCredito CHECK (linea_credito >= 0),
    CONSTRAINT CK_Clientes_SaldoDeuda CHECK (saldo_deuda >= 0)
);
GO

-- ----------------------------------------------------------------------------
-- 4. Tabla: Categorias
-- Catálogo normalizado de categorías de productos y tarjetas del Home
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Categorias (
    categoria_id        INT IDENTITY(1,1) NOT NULL,
    nombre              NVARCHAR(80)      NOT NULL,
    descripcion         NVARCHAR(250)     NULL,
    icono               VARCHAR(50)       NULL,
    activo              BIT               NOT NULL CONSTRAINT DF_Categorias_Activo DEFAULT (1),
    fecha_creacion      DATETIME2(0)      NOT NULL CONSTRAINT DF_Categorias_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_actualizacion DATETIME2(0)      NULL,

    CONSTRAINT PK_Categorias PRIMARY KEY CLUSTERED (categoria_id),
    CONSTRAINT UQ_Categorias_Nombre UNIQUE (nombre)
);
GO

-- ----------------------------------------------------------------------------
-- 5. Tabla: Marcas
-- Catálogo normalizado de marcas comerciales
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Marcas (
    marca_id       INT IDENTITY(1,1) NOT NULL,
    nombre         NVARCHAR(80)      NOT NULL,
    activo         BIT               NOT NULL CONSTRAINT DF_Marcas_Activo DEFAULT (1),
    fecha_creacion DATETIME2(0)      NOT NULL CONSTRAINT DF_Marcas_FechaCreacion DEFAULT (SYSUTCDATETIME()),

    CONSTRAINT PK_Marcas PRIMARY KEY CLUSTERED (marca_id),
    CONSTRAINT UQ_Marcas_Nombre UNIQUE (nombre)
);
GO

-- ----------------------------------------------------------------------------
-- 6. Tabla: Productos
-- Maestro de productos con stock expresado en unidades base
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Productos (
    producto_id              INT IDENTITY(1,1) NOT NULL,
    sku                      VARCHAR(30)       NULL,
    nombre                   NVARCHAR(150)     NOT NULL,
    marca_id                 INT               NOT NULL,
    categoria_id             INT               NOT NULL,
    descripcion              NVARCHAR(500)     NULL,
    stock_unidades           INT               NOT NULL CONSTRAINT DF_Productos_StockUnidades DEFAULT (0),
    stock_minimo             INT               NOT NULL CONSTRAINT DF_Productos_StockMinimo DEFAULT (0),
    imagen_url               NVARCHAR(500)     NULL,
    activo                   BIT               NOT NULL CONSTRAINT DF_Productos_Activo DEFAULT (1),
    fecha_creacion           DATETIME2(0)      NOT NULL CONSTRAINT DF_Productos_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_actualizacion      DATETIME2(0)      NULL,
    usuario_actualizacion_id INT               NULL,

    CONSTRAINT PK_Productos PRIMARY KEY CLUSTERED (producto_id),
    CONSTRAINT UQ_Productos_Nombre UNIQUE (nombre),
    CONSTRAINT FK_Productos_Marcas FOREIGN KEY (marca_id) REFERENCES dbo.Marcas (marca_id),
    CONSTRAINT FK_Productos_Categorias FOREIGN KEY (categoria_id) REFERENCES dbo.Categorias (categoria_id),
    CONSTRAINT FK_Productos_UsuarioActualizacion FOREIGN KEY (usuario_actualizacion_id) REFERENCES dbo.Usuarios (usuario_id),
    CONSTRAINT CK_Productos_StockUnidades CHECK (stock_unidades >= 0),
    CONSTRAINT CK_Productos_StockMinimo CHECK (stock_minimo >= 0)
);
GO

-- Índice único filtrado para sku: permite múltiples NULL pero exige unicidad si se informa
CREATE UNIQUE NONCLUSTERED INDEX UQ_Productos_Sku
    ON dbo.Productos (sku)
    WHERE sku IS NOT NULL;
GO

-- ----------------------------------------------------------------------------
-- 7. Tabla: PresentacionesProducto
-- Presentaciones de venta (Unidad, Paquete, Caja, Saco) y precios por volumen
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.PresentacionesProducto (
    presentacion_id       INT IDENTITY(1,1) NOT NULL,
    producto_id           INT               NOT NULL,
    tipo                  NVARCHAR(60)      NOT NULL,
    unidades_equivalentes INT               NOT NULL,
    precio                DECIMAL(10,2)     NOT NULL,
    desde_cantidad        INT               NULL,
    precio_escala         DECIMAL(10,2)     NULL,
    es_predeterminada     BIT               NOT NULL CONSTRAINT DF_PresentacionesProducto_EsPredeterminada DEFAULT (0),
    orden                 TINYINT           NOT NULL CONSTRAINT DF_PresentacionesProducto_Orden DEFAULT (1),
    activo                BIT               NOT NULL CONSTRAINT DF_PresentacionesProducto_Activo DEFAULT (1),
    fecha_creacion        DATETIME2(0)      NOT NULL CONSTRAINT DF_PresentacionesProducto_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_actualizacion   DATETIME2(0)      NULL,

    CONSTRAINT PK_PresentacionesProducto PRIMARY KEY CLUSTERED (presentacion_id),
    CONSTRAINT FK_PresentacionesProducto_Productos FOREIGN KEY (producto_id) REFERENCES dbo.Productos (producto_id),
    CONSTRAINT UQ_Presentacion_Producto_Tipo UNIQUE (producto_id, tipo),
    CONSTRAINT CK_PresentacionesProducto_Unidades CHECK (unidades_equivalentes >= 1),
    CONSTRAINT CK_PresentacionesProducto_Precio CHECK (precio > 0),
    CONSTRAINT CK_PresentacionesProducto_DesdeCantidad CHECK (desde_cantidad IS NULL OR desde_cantidad >= 2),
    CONSTRAINT CK_PresentacionesProducto_PrecioEscala CHECK (precio_escala IS NULL OR precio_escala > 0),
    CONSTRAINT CK_PresentacionesProducto_Orden CHECK (orden >= 1),
    CONSTRAINT CK_Presentacion_Escala CHECK (
        (desde_cantidad IS NULL AND precio_escala IS NULL)
        OR (desde_cantidad IS NOT NULL AND precio_escala IS NOT NULL AND precio_escala < precio)
    )
);
GO

-- ----------------------------------------------------------------------------
-- Secuencia para correlativo de códigos de pedido (PED-0001, PED-0002, ...)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE dbo.SeqNumeroPedido
    AS INT
    START WITH 1
    INCREMENT BY 1
    MINVALUE 1
    NO CYCLE
    CACHE 10;
GO

-- ----------------------------------------------------------------------------
-- 8. Tabla: Pedidos
-- Cabecera de pedidos mayoristas.
-- Nota: tipo_entrega, forma_pago, metodo_pago y tipo_comprobante aceptan NULL
--       y/o cuentan con DEFAULT para no bloquear las primeras pruebas mientras
--       se completa el formulario de Checkout en Angular.
-- (Nota MVP: zona_id se omite al no incluir la tabla complementaria ZonasReparto)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.Pedidos (
    pedido_id                  INT IDENTITY(1,1) NOT NULL,
    numero_pedido              VARCHAR(20)       NOT NULL CONSTRAINT DF_Pedidos_NumeroPedido DEFAULT (
        'PED-' + RIGHT('0000' + CAST(NEXT VALUE FOR dbo.SeqNumeroPedido AS VARCHAR(10)), 4)
    ),
    cliente_id                 INT               NOT NULL,
    fecha_pedido               DATETIME2(0)      NOT NULL CONSTRAINT DF_Pedidos_FechaPedido DEFAULT (SYSUTCDATETIME()),
    tipo_entrega               NVARCHAR(30)      NULL     CONSTRAINT DF_Pedidos_TipoEntrega DEFAULT (N'Reparto'),
    direccion_entrega_snapshot NVARCHAR(250)     NULL,
    forma_pago                 NVARCHAR(20)      NULL     CONSTRAINT DF_Pedidos_FormaPago DEFAULT (N'Contado'),
    metodo_pago                NVARCHAR(30)      NULL,
    tipo_comprobante           VARCHAR(15)       NULL     CONSTRAINT DF_Pedidos_TipoComprobante DEFAULT ('Boleta'),
    estado                     NVARCHAR(20)      NOT NULL CONSTRAINT DF_Pedidos_Estado DEFAULT (N'Pendiente'),
    subtotal_lista             DECIMAL(12,2)     NOT NULL CONSTRAINT DF_Pedidos_SubtotalLista DEFAULT (0.00),
    descuento_volumen          DECIMAL(12,2)     NOT NULL CONSTRAINT DF_Pedidos_DescuentoVolumen DEFAULT (0.00),
    total                      DECIMAL(12,2)     NOT NULL,
    observaciones              NVARCHAR(500)     NULL,
    despachador_id             INT               NULL,
    fecha_entrega_estimada     DATE              NULL,
    fecha_entrega_real         DATETIME2(0)      NULL,
    fecha_creacion             DATETIME2(0)      NOT NULL CONSTRAINT DF_Pedidos_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_actualizacion        DATETIME2(0)      NULL,

    CONSTRAINT PK_Pedidos PRIMARY KEY CLUSTERED (pedido_id),
    CONSTRAINT UQ_Pedidos_NumeroPedido UNIQUE (numero_pedido),
    CONSTRAINT FK_Pedidos_Clientes FOREIGN KEY (cliente_id) REFERENCES dbo.Clientes (cliente_id),
    CONSTRAINT FK_Pedidos_Despachador FOREIGN KEY (despachador_id) REFERENCES dbo.Usuarios (usuario_id),
    CONSTRAINT CK_Pedidos_TipoEntrega CHECK (tipo_entrega IS NULL OR tipo_entrega IN (N'Reparto', N'Recojo en almacén')),
    CONSTRAINT CK_Pedidos_FormaPago CHECK (forma_pago IS NULL OR forma_pago IN (N'Contado', N'Crédito')),
    CONSTRAINT CK_Pedidos_MetodoPago CHECK (metodo_pago IS NULL OR metodo_pago IN (N'Efectivo', N'Transferencia', N'Yape', N'Plin', N'Línea de crédito')),
    CONSTRAINT CK_Pedidos_TipoComprobante CHECK (tipo_comprobante IS NULL OR tipo_comprobante IN ('Boleta', 'Factura')),
    CONSTRAINT CK_Pedidos_Estado CHECK (estado IN (N'Pendiente', N'Preparado', N'En reparto', N'Entregado', N'Cancelado')),
    CONSTRAINT CK_Pedidos_SubtotalLista CHECK (subtotal_lista >= 0),
    CONSTRAINT CK_Pedidos_DescuentoVolumen CHECK (descuento_volumen >= 0),
    CONSTRAINT CK_Pedidos_Total CHECK (total > 0)
);
GO

-- ----------------------------------------------------------------------------
-- 9. Tabla: DetallePedido
-- Líneas de detalle con snapshot de producto, presentación y precios
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.DetallePedido (
    detalle_id                     INT IDENTITY(1,1) NOT NULL,
    pedido_id                      INT               NOT NULL,
    producto_id                    INT               NOT NULL,
    presentacion_id                INT               NOT NULL,
    nombre_producto_snapshot       NVARCHAR(150)     NOT NULL,
    tipo_presentacion_snapshot     NVARCHAR(60)      NOT NULL,
    unidades_equivalentes_snapshot INT               NOT NULL,
    cantidad                       INT               NOT NULL,
    precio_normal_unitario         DECIMAL(10,2)     NOT NULL,
    precio_unitario_aplicado       DECIMAL(10,2)     NOT NULL,
    aplico_escala                  BIT               NOT NULL CONSTRAINT DF_DetallePedido_AplicoEscala DEFAULT (0),
    subtotal                       DECIMAL(12,2)     NOT NULL,

    CONSTRAINT PK_DetallePedido PRIMARY KEY CLUSTERED (detalle_id),
    CONSTRAINT FK_DetallePedido_Pedidos FOREIGN KEY (pedido_id) REFERENCES dbo.Pedidos (pedido_id),
    CONSTRAINT FK_DetallePedido_Productos FOREIGN KEY (producto_id) REFERENCES dbo.Productos (producto_id),
    CONSTRAINT FK_DetallePedido_Presentaciones FOREIGN KEY (presentacion_id) REFERENCES dbo.PresentacionesProducto (presentacion_id),
    CONSTRAINT UQ_DetallePedido_Pedido_Presentacion UNIQUE (pedido_id, presentacion_id),
    CONSTRAINT CK_DetallePedido_UnidadesEquivalentes CHECK (unidades_equivalentes_snapshot >= 1),
    CONSTRAINT CK_DetallePedido_Cantidad CHECK (cantidad >= 1),
    CONSTRAINT CK_DetallePedido_PrecioNormal CHECK (precio_normal_unitario > 0),
    CONSTRAINT CK_DetallePedido_PrecioAplicado CHECK (precio_unitario_aplicado > 0),
    CONSTRAINT CK_DetallePedido_Subtotal CHECK (subtotal > 0)
);
GO

-- ----------------------------------------------------------------------------
-- 10. Tabla: ConsultasContacto
-- Mensajes comerciales enviados desde el formulario público /contacto
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.ConsultasContacto (
    consulta_id     INT IDENTITY(1,1) NOT NULL,
    cliente_id      INT               NULL,
    nombre_negocio  NVARCHAR(150)     NOT NULL,
    nombre_contacto NVARCHAR(120)     NOT NULL,
    correo          NVARCHAR(150)     NOT NULL,
    telefono        VARCHAR(15)       NOT NULL,
    asunto          NVARCHAR(120)     NOT NULL,
    mensaje         NVARCHAR(600)     NOT NULL,
    estado          NVARCHAR(20)      NOT NULL CONSTRAINT DF_ConsultasContacto_Estado DEFAULT (N'Nuevo'),
    atendido_por_id INT               NULL,
    fecha_creacion  DATETIME2(0)      NOT NULL CONSTRAINT DF_ConsultasContacto_FechaCreacion DEFAULT (SYSUTCDATETIME()),
    fecha_respuesta DATETIME2(0)      NULL,

    CONSTRAINT PK_ConsultasContacto PRIMARY KEY CLUSTERED (consulta_id),
    CONSTRAINT FK_ConsultasContacto_Clientes FOREIGN KEY (cliente_id) REFERENCES dbo.Clientes (cliente_id),
    CONSTRAINT FK_ConsultasContacto_AtendidoPor FOREIGN KEY (atendido_por_id) REFERENCES dbo.Usuarios (usuario_id),
    CONSTRAINT CK_ConsultasContacto_Estado CHECK (estado IN (N'Nuevo', N'En atención', N'Respondido', N'Cerrado'))
);
GO


/* ============================================================================
   SECCIÓN 2: ÍNDICES RECOMENDADOS PARA RENDIMIENTO (TABLAS MVP)
   ============================================================================ */

CREATE NONCLUSTERED INDEX IX_Usuarios_Rol
    ON dbo.Usuarios (rol_id);
GO

CREATE NONCLUSTERED INDEX IX_Productos_Categoria_Activo
    ON dbo.Productos (categoria_id, activo)
    INCLUDE (nombre, marca_id, stock_unidades);
GO

CREATE NONCLUSTERED INDEX IX_Productos_Marca
    ON dbo.Productos (marca_id);
GO

CREATE NONCLUSTERED INDEX IX_Presentaciones_Producto_Activo
    ON dbo.PresentacionesProducto (producto_id, activo, es_predeterminada, orden);
GO

CREATE NONCLUSTERED INDEX IX_Pedidos_Cliente_Fecha
    ON dbo.Pedidos (cliente_id, fecha_pedido DESC);
GO

CREATE NONCLUSTERED INDEX IX_Pedidos_Estado_Fecha
    ON dbo.Pedidos (estado, fecha_pedido DESC);
GO

CREATE NONCLUSTERED INDEX IX_DetallePedido_Pedido
    ON dbo.DetallePedido (pedido_id);
GO

CREATE NONCLUSTERED INDEX IX_ConsultasContacto_Estado_Fecha
    ON dbo.ConsultasContacto (estado, fecha_creacion DESC);
GO


/* ============================================================================
   SECCIÓN 3: DATOS INICIALES (SEED DATA) EXTRAÍDOS DE LOS ARCHIVOS MOCK
   Fuentes:
     - src/app/core/data/customers.mock.ts
     - src/app/core/data/products.mock.ts
     - src/app/pages/public/home/home.ts (descripciones e íconos de categorías)
   ============================================================================ */

SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    -- ------------------------------------------------------------------------
    -- 3.1. Roles (4 perfiles del sistema)
    -- ------------------------------------------------------------------------
    INSERT INTO dbo.Roles (codigo, nombre, descripcion, activo)
    VALUES
        ('cliente',       N'Cliente',       N'Cliente mayorista (bodega o minimarket) con acceso al catálogo, carrito y pedidos.', 1),
        ('administrador', N'Administrador', N'Personal interno encargado del mantenimiento de productos, usuarios y pedidos.', 1),
        ('despachador',   N'Despachador',   N'Personal interno encargado de la preparación y despacho de pedidos en Olmos y caseríos.', 1),
        ('gerente',       N'Gerente',       N'Dirección general con acceso a reportes comerciales y gestión de líneas de crédito.', 1);

    -- ------------------------------------------------------------------------
    -- 3.2. Usuarios (4 cuentas de prueba de customers.mock.ts)
    -- Contraseñas originales hasheadas con bcrypt (cost=12) para pruebas reales:
    --   cliente@santarita.pe  -> Cliente123
    --   admin@santarita.pe    -> Admin123
    --   despacho@santarita.pe -> Despacho123
    --   gerencia@santarita.pe -> Gerente123
    -- ------------------------------------------------------------------------
    INSERT INTO dbo.Usuarios (
        rol_id, tipo_documento, numero_documento, nombre_contacto, telefono, correo, password_hash, activo
    )
    SELECT
        r.rol_id,
        v.tipo_documento,
        v.numero_documento,
        v.nombre_contacto,
        v.telefono,
        v.correo,
        v.password_hash,
        1
    FROM (VALUES
        ('cliente',       'RUC', '10456789012', N'Rosa Fernández', '987654321', N'cliente@santarita.pe',  N'$2b$12$zus.JBsjkzV/C05dp77RVuipH2is2uqoYkzLeoDqMtZZBNnThQDxC'),
        ('administrador', 'DNI', '40123456',    N'Ana Torres',     '912345678', N'admin@santarita.pe',    N'$2b$12$WzQZUca1cjavUM/WHgu7h.goRCJ2h6fNSvHNxGPsTiRN7hkW2uXYe'),
        ('despachador',   'DNI', '41234567',    N'Luis Ramos',     '923456789', N'despacho@santarita.pe', N'$2b$12$tu4OfPvqEFjrGdy/8E4Ox./EtsfhAjdAfbN5XOKgIL30lRmyGOQEy'),
        ('gerente',       'DNI', '42345678',    N'Carmen Díaz',    '934567890', N'gerencia@santarita.pe', N'$2b$12$kU3h4Y/eUDvc/rRrhMWYterRpmBgdmXZD9eaFel7Ho3.I.KRfp0Ty')
    ) AS v (rol_codigo, tipo_documento, numero_documento, nombre_contacto, telefono, correo, password_hash)
    INNER JOIN dbo.Roles AS r
        ON r.codigo = v.rol_codigo;

    -- ------------------------------------------------------------------------
    -- 3.3. Clientes (solo usuarios con rol 'cliente' de customers.mock.ts)
    -- El personal interno (admin, despacho, gerencia) vive solo en Usuarios.
    -- ------------------------------------------------------------------------
    INSERT INTO dbo.Clientes (
        usuario_id, nombre_negocio, direccion, linea_credito, saldo_deuda, acepta_privacidad, activo
    )
    SELECT
        u.usuario_id,
        N'Bodega Doña Rosa',
        N'Av. Augusto B. Leguía 123, Olmos',
        1500.00,
        0.00,
        1,
        1
    FROM dbo.Usuarios AS u
    WHERE u.correo = N'cliente@santarita.pe';

    -- ------------------------------------------------------------------------
    -- 3.4. Categorias (6 categorías de products.mock.ts + metadatos de home.ts)
    -- ------------------------------------------------------------------------
    INSERT INTO dbo.Categorias (nombre, descripcion, icono, activo)
    VALUES
        (N'Abarrotes',           N'Productos indispensables de consumo diario para el hogar y la canasta familiar.', 'bi-basket2-fill', 1),
        (N'Bebidas',             N'Variedad en gaseosas, aguas purificadas y refrescos al por mayor.',              'bi-cup-straw',    1),
        (N'Lácteos y conservas', N'Alimentos envasados de alta duración y demanda diaria ininterrumpida.',          'bi-inboxes-fill', 1),
        (N'Limpieza',            N'Insumos de aseo y desinfección en presentaciones familiares y comerciales.',     'bi-stars',        1),
        (N'Cuidado personal',    N'Artículos de higiene personal de alta frecuencia de compra en mostrador.',       'bi-person-heart', 1),
        (N'Golosinas',           N'Snacks y golosinas que generan compra por impulso y excelente rentabilidad.',    'bi-gift-fill',    1);

    -- ------------------------------------------------------------------------
    -- 3.5. Marcas (11 marcas únicas extraídas de products.mock.ts)
    -- ------------------------------------------------------------------------
    INSERT INTO dbo.Marcas (nombre, activo)
    VALUES
        (N'Valle Norte',      1),
        (N'Dulce Sol',        1),
        (N'Oro del Campo',    1),
        (N'Pastas del Norte', 1),
        (N'Refresco Andino',  1),
        (N'Agua Pura',        1),
        (N'Vaca Feliz',       1),
        (N'Mar del Sur',      1),
        (N'Blanco Total',     1),
        (N'Suave Piel',       1),
        (N'Crocante',         1);

    -- ------------------------------------------------------------------------
    -- 3.6. Productos (12 productos reales de products.mock.ts)
    -- ------------------------------------------------------------------------
    DECLARE @admin_usuario_id INT = (
        SELECT usuario_id FROM dbo.Usuarios WHERE correo = N'admin@santarita.pe'
    );

    INSERT INTO dbo.Productos (
        sku, nombre, marca_id, categoria_id, descripcion, stock_unidades, stock_minimo, imagen_url, activo, usuario_actualizacion_id
    )
    SELECT
        NULL,
        v.nombre,
        m.marca_id,
        c.categoria_id,
        NULL,
        v.stock_unidades,
        0,
        NULL,
        1,
        @admin_usuario_id
    FROM (VALUES
        (N'Arroz extra 5 kg',          N'Valle Norte',      N'Abarrotes',           120),
        (N'Azúcar rubia 1 kg',         N'Dulce Sol',        N'Abarrotes',           300),
        (N'Aceite vegetal 1 L',        N'Oro del Campo',    N'Abarrotes',           144),
        (N'Fideo spaghetti 500 g',     N'Pastas del Norte', N'Abarrotes',           240),
        (N'Gaseosa 3 L',               N'Refresco Andino',  N'Bebidas',              96),
        (N'Agua mineral 625 ml',       N'Agua Pura',        N'Bebidas',               0),
        (N'Leche evaporada 400 g',     N'Vaca Feliz',       N'Lácteos y conservas', 480),
        (N'Atún en aceite 140 g',      N'Mar del Sur',      N'Lácteos y conservas', 192),
        (N'Detergente en polvo 900 g', N'Blanco Total',     N'Limpieza',             60),
        (N'Lejía 1 L',                 N'Blanco Total',     N'Limpieza',            144),
        (N'Jabón de tocador 90 g',     N'Suave Piel',       N'Cuidado personal',    288),
        (N'Galletas de soda',          N'Crocante',         N'Golosinas',           400)
    ) AS v (nombre, marca_nombre, categoria_nombre, stock_unidades)
    INNER JOIN dbo.Marcas AS m
        ON m.nombre = v.marca_nombre
    INNER JOIN dbo.Categorias AS c
        ON c.nombre = v.categoria_nombre;

    -- ------------------------------------------------------------------------
    -- 3.7. PresentacionesProducto (24 presentaciones de products.mock.ts)
    -- ------------------------------------------------------------------------
    INSERT INTO dbo.PresentacionesProducto (
        producto_id, tipo, unidades_equivalentes, precio, desde_cantidad, precio_escala, es_predeterminada, orden, activo
    )
    SELECT
        p.producto_id,
        v.tipo,
        v.unidades_equivalentes,
        v.precio,
        v.desde_cantidad,
        v.precio_escala,
        v.es_predeterminada,
        v.orden,
        1
    FROM (VALUES
        -- 1. Arroz extra 5 kg
        (N'Arroz extra 5 kg',          N'Unidad',       1,  19.50, NULL, NULL,   1, 1),
        (N'Arroz extra 5 kg',          N'Saco x 10',   10, 185.00, 5,    179.00, 0, 2),
        -- 2. Azúcar rubia 1 kg
        (N'Azúcar rubia 1 kg',         N'Unidad',       1,   4.20, NULL, NULL,   1, 1),
        (N'Azúcar rubia 1 kg',         N'Paquete x 10',10,  40.00, 5,     38.50, 0, 2),
        -- 3. Aceite vegetal 1 L
        (N'Aceite vegetal 1 L',        N'Unidad',       1,   8.90, NULL, NULL,   1, 1),
        (N'Aceite vegetal 1 L',        N'Caja x 12',   12, 102.00, 5,     98.00, 0, 2),
        -- 4. Fideo spaghetti 500 g
        (N'Fideo spaghetti 500 g',     N'Unidad',       1,   2.80, NULL, NULL,   1, 1),
        (N'Fideo spaghetti 500 g',     N'Paquete x 20',20,  52.00, NULL, NULL,   0, 2),
        -- 5. Gaseosa 3 L
        (N'Gaseosa 3 L',               N'Unidad',       1,   9.50, NULL, NULL,   1, 1),
        (N'Gaseosa 3 L',               N'Paquete x 6',  6,  54.00, 5,     51.00, 0, 2),
        -- 6. Agua mineral 625 ml
        (N'Agua mineral 625 ml',       N'Unidad',       1,   1.50, NULL, NULL,   1, 1),
        (N'Agua mineral 625 ml',       N'Paquete x 15',15,  19.50, NULL, NULL,   0, 2),
        -- 7. Leche evaporada 400 g
        (N'Leche evaporada 400 g',     N'Unidad',       1,   3.90, NULL, NULL,   1, 1),
        (N'Leche evaporada 400 g',     N'Caja x 48',   48, 180.00, 3,    174.00, 0, 2),
        -- 8. Atún en aceite 140 g
        (N'Atún en aceite 140 g',      N'Unidad',       1,   5.50, NULL, NULL,   1, 1),
        (N'Atún en aceite 140 g',      N'Caja x 48',   48, 252.00, NULL, NULL,   0, 2),
        -- 9. Detergente en polvo 900 g
        (N'Detergente en polvo 900 g', N'Unidad',       1,   9.80, NULL, NULL,   1, 1),
        (N'Detergente en polvo 900 g', N'Caja x 12',   12, 112.00, NULL, NULL,   0, 2),
        -- 10. Lejía 1 L
        (N'Lejía 1 L',                 N'Unidad',       1,   3.20, NULL, NULL,   1, 1),
        (N'Lejía 1 L',                 N'Caja x 12',   12,  36.00, 5,     34.50, 0, 2),
        -- 11. Jabón de tocador 90 g
        (N'Jabón de tocador 90 g',     N'Unidad',       1,   2.50, NULL, NULL,   1, 1),
        (N'Jabón de tocador 90 g',     N'Caja x 72',   72, 165.00, NULL, NULL,   0, 2),
        -- 12. Galletas de soda
        (N'Galletas de soda',          N'Unidad',       1,   1.20, NULL, NULL,   1, 1),
        (N'Galletas de soda',          N'Caja x 40',   40,  44.00, 5,     42.00, 0, 2)
    ) AS v (producto_nombre, tipo, unidades_equivalentes, precio, desde_cantidad, precio_escala, es_predeterminada, orden)
    INNER JOIN dbo.Productos AS p
        ON p.nombre = v.producto_nombre;

    COMMIT TRANSACTION;
    PRINT N'Carga inicial completada correctamente (Roles, Usuarios, Clientes, Categorias, Marcas, Productos y PresentacionesProducto).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
GO

/* ============================================================================
   CONSULTAS RÁPIDAS DE VERIFICACIÓN (OPCIONAL)
   ============================================================================ */
/*
SELECT 'Roles'                  AS Tabla, COUNT(*) AS Registros FROM dbo.Roles
UNION ALL
SELECT 'Usuarios',                        COUNT(*) FROM dbo.Usuarios
UNION ALL
SELECT 'Clientes',                        COUNT(*) FROM dbo.Clientes
UNION ALL
SELECT 'Categorias',                      COUNT(*) FROM dbo.Categorias
UNION ALL
SELECT 'Marcas',                          COUNT(*) FROM dbo.Marcas
UNION ALL
SELECT 'Productos',                       COUNT(*) FROM dbo.Productos
UNION ALL
SELECT 'PresentacionesProducto',          COUNT(*) FROM dbo.PresentacionesProducto
UNION ALL
SELECT 'Pedidos',                         COUNT(*) FROM dbo.Pedidos
UNION ALL
SELECT 'DetallePedido',                   COUNT(*) FROM dbo.DetallePedido
UNION ALL
SELECT 'ConsultasContacto',               COUNT(*) FROM dbo.ConsultasContacto;

-- Ejemplo de inserción mínima en Pedidos (usa SeqNumeroPedido -> 'PED-0001' y defaults de checkout):
-- INSERT INTO dbo.Pedidos (cliente_id, total) VALUES (1, 250.00);
-- SELECT pedido_id, numero_pedido, tipo_entrega, forma_pago, metodo_pago, tipo_comprobante, estado, total FROM dbo.Pedidos;
*/
