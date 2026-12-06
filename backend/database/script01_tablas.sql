USE DBSANTARITA
GO
/* =========================================================
   DISTRIBUIDORA SANTA RITA - Script 01: TABLAS
   Base de datos: DBSANTARITA (SQL Server en Amazon RDS)
   Ejecutar con la base DBSANTARITA seleccionada.
   ========================================================= */

-- Usuarios del sistema: clientes (bodegueros) y personal
CREATE TABLE TM_USUARIO
(
	IDUSUARIO        INT PRIMARY KEY IDENTITY(1,1),
	TIPODOCUMENTO    VARCHAR(3)    NOT NULL,          -- RUC / DNI
	NUMERODOCUMENTO  VARCHAR(11)   NOT NULL UNIQUE,
	NOMBRENEGOCIO    VARCHAR(128)  NOT NULL,
	NOMBRECONTACTO   VARCHAR(128)  NOT NULL,
	DIRECCION        VARCHAR(256),
	TELEFONO         VARCHAR(9),
	CORREO           VARCHAR(128)  NOT NULL UNIQUE,
	PASSWORDUSUARIO  VARCHAR(128)  NOT NULL,
	ROL              VARCHAR(16)   NOT NULL,          -- cliente / administrador / despachador / gerente
	LINEACREDITO     DECIMAL(10,2) NOT NULL DEFAULT 0,
	SALDODEUDA       DECIMAL(10,2) NOT NULL DEFAULT 0,
	ACTIVO           BIT           NOT NULL DEFAULT 1,
	FECHACREA        DATETIME      NOT NULL DEFAULT GETDATE(),
	FECHAMODIFICA    DATETIME
)
GO

-- Catálogo de productos (stock en unidades)
CREATE TABLE TM_PRODUCTO
(
	IDPRODUCTO       INT PRIMARY KEY IDENTITY(1,1),
	NOMBRE           VARCHAR(128)  NOT NULL UNIQUE,
	MARCA            VARCHAR(64)   NOT NULL,
	CATEGORIA        VARCHAR(64)   NOT NULL,
	STOCK            INT           NOT NULL DEFAULT 0,
	STOCKMINIMO      INT           NOT NULL DEFAULT 0,
	IMAGEN           VARCHAR(256),
	ACTIVO           BIT           NOT NULL DEFAULT 1,
	FECHACREA        DATETIME      NOT NULL DEFAULT GETDATE(),
	FECHAMODIFICA    DATETIME
)
GO

-- Presentaciones de venta de cada producto y su precio por volumen
CREATE TABLE TM_PRESENTACION
(
	IDPRESENTACION   INT PRIMARY KEY IDENTITY(1,1),
	IDPRODUCTO       INT           NOT NULL,
	TIPO             VARCHAR(64)   NOT NULL,          -- Unidad, Caja x 12...
	UNIDADES         INT           NOT NULL,
	PRECIO           DECIMAL(10,2) NOT NULL,
	DESDECANTIDAD    INT,                             -- opcional
	PRECIOESCALA     DECIMAL(10,2),                   -- opcional
	FOREIGN KEY (IDPRODUCTO) REFERENCES TM_PRODUCTO(IDPRODUCTO)
)
GO

-- Cabecera del pedido
CREATE TABLE TM_PEDIDO
(
	IDPEDIDO         INT PRIMARY KEY IDENTITY(1,1),
	NUMERO           VARCHAR(16),                     -- PED-0001
	IDUSUARIO        INT           NOT NULL,          -- cliente
	FECHA            DATETIME      NOT NULL DEFAULT GETDATE(),
	TIPOENTREGA      VARCHAR(32)   NOT NULL,          -- Reparto / Recojo en almacén
	FORMAPAGO        VARCHAR(16)   NOT NULL,          -- Contado / Crédito
	TOTAL            DECIMAL(10,2) NOT NULL,
	ESTADO           VARCHAR(16)   NOT NULL DEFAULT 'Pendiente',
	FOREIGN KEY (IDUSUARIO) REFERENCES TM_USUARIO(IDUSUARIO)
)
GO

-- Detalle del pedido
CREATE TABLE TD_PEDIDO_DETALLE
(
	IDDETALLE        INT PRIMARY KEY IDENTITY(1,1),
	IDPEDIDO         INT           NOT NULL,
	IDPRODUCTO       INT           NOT NULL,
	PRESENTACION     VARCHAR(64)   NOT NULL,
	UNIDADES         INT           NOT NULL,          -- unidades por presentación
	CANTIDAD         INT           NOT NULL,
	PRECIOUNITARIO   DECIMAL(10,2) NOT NULL,
	SUBTOTAL         DECIMAL(10,2) NOT NULL,
	FOREIGN KEY (IDPEDIDO)   REFERENCES TM_PEDIDO(IDPEDIDO),
	FOREIGN KEY (IDPRODUCTO) REFERENCES TM_PRODUCTO(IDPRODUCTO)
)
GO

-- Historial de estados del pedido (HU07, HU10)
CREATE TABLE TD_PEDIDO_ESTADO
(
	IDHISTORIAL      INT PRIMARY KEY IDENTITY(1,1),
	IDPEDIDO         INT           NOT NULL,
	ESTADO           VARCHAR(16)   NOT NULL,
	FECHA            DATETIME      NOT NULL DEFAULT GETDATE(),
	IDUSUARIO        INT,                             -- quién cambió el estado
	FOREIGN KEY (IDPEDIDO) REFERENCES TM_PEDIDO(IDPEDIDO)
)
GO
