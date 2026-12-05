/* =============================================================================
   SantaRita Mayorista - Esquema de la base de datos (SQL Server / T-SQL)
   -----------------------------------------------------------------------------
   Sección: AUTENTICACIÓN Y CUENTAS (HU01, HU02, HU13, JWT y roles)
   Responsable: Yean

   Las demás tablas del modelo (Categoria, Producto, Presentacion, PrecioEscala,
   Pedido, DetallePedido, HistorialEstadoPedido, MovimientoCredito) se agregan
   debajo de esta sección.

   Se puede ejecutar varias veces: solo crea lo que no existe.
   ============================================================================= */

IF DB_ID('SantaRitaMayorista') IS NULL
    CREATE DATABASE SantaRitaMayorista;
GO

USE SantaRitaMayorista;
GO

/* -----------------------------------------------------------------------------
   Rol: el código es el mismo que usa el frontend y el que viaja en el JWT
   ----------------------------------------------------------------------------- */
IF OBJECT_ID('dbo.Rol', 'U') IS NULL
CREATE TABLE dbo.Rol (
    IdRol       TINYINT       NOT NULL CONSTRAINT PK_Rol PRIMARY KEY,
    Codigo      VARCHAR(20)   NOT NULL CONSTRAINT UQ_Rol_Codigo UNIQUE,  -- cliente, administrador, despachador, gerente
    Nombre      NVARCHAR(50)  NOT NULL,
    EsInterno   BIT           NOT NULL   -- 1 = personal de la distribuidora (panel interno)
);
GO

/* -----------------------------------------------------------------------------
   Usuario: toda cuenta que puede iniciar sesión (clientes y personal)
   - PasswordHash: BCrypt generado por la API. Nunca la contraseña en texto plano.
   - Activo = 0: cuenta desactivada (HU15); el login la rechaza (HU02).
   ----------------------------------------------------------------------------- */
IF OBJECT_ID('dbo.Usuario', 'U') IS NULL
CREATE TABLE dbo.Usuario (
    IdUsuario       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Usuario PRIMARY KEY,
    Correo          VARCHAR(120)      NOT NULL CONSTRAINT UQ_Usuario_Correo UNIQUE,
    PasswordHash    VARCHAR(100)      NOT NULL,
    Nombre          NVARCHAR(120)     NOT NULL,   -- nombre de la persona (contacto del cliente o trabajador)
    Telefono        VARCHAR(15)       NULL,
    IdRol           TINYINT           NOT NULL CONSTRAINT FK_Usuario_Rol REFERENCES dbo.Rol (IdRol),
    Activo          BIT               NOT NULL CONSTRAINT DF_Usuario_Activo DEFAULT (1),
    FechaRegistro   DATETIME2(0)      NOT NULL CONSTRAINT DF_Usuario_FechaRegistro DEFAULT (SYSUTCDATETIME())
);
GO

/* -----------------------------------------------------------------------------
   Cliente: datos del negocio mayorista (bodega) asociado a un usuario con rol cliente
   - AceptaPrivacidad / FechaAceptaPrivacidad: consentimiento según la Ley 29733 (HU01)
   ----------------------------------------------------------------------------- */
IF OBJECT_ID('dbo.Cliente', 'U') IS NULL
CREATE TABLE dbo.Cliente (
    IdCliente               INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Cliente PRIMARY KEY,
    IdUsuario               INT               NOT NULL CONSTRAINT UQ_Cliente_Usuario UNIQUE
                                              CONSTRAINT FK_Cliente_Usuario REFERENCES dbo.Usuario (IdUsuario),
    TipoDocumento           CHAR(3)           NOT NULL CONSTRAINT CK_Cliente_TipoDocumento CHECK (TipoDocumento IN ('RUC', 'DNI')),
    NumeroDocumento         VARCHAR(11)       NOT NULL CONSTRAINT UQ_Cliente_NumeroDocumento UNIQUE,
    NombreNegocio           NVARCHAR(120)     NOT NULL,
    Direccion               NVARCHAR(200)     NOT NULL,
    LineaCredito            DECIMAL(10,2)     NOT NULL CONSTRAINT DF_Cliente_LineaCredito DEFAULT (0),
    SaldoDeuda              DECIMAL(10,2)     NOT NULL CONSTRAINT DF_Cliente_SaldoDeuda DEFAULT (0),
    AceptaPrivacidad        BIT               NOT NULL,
    FechaAceptaPrivacidad   DATETIME2(0)      NOT NULL,
    CONSTRAINT CK_Cliente_Documento CHECK (
        (TipoDocumento = 'RUC' AND LEN(NumeroDocumento) = 11) OR
        (TipoDocumento = 'DNI' AND LEN(NumeroDocumento) = 8)
    )
);
GO

/* -----------------------------------------------------------------------------
   TokenRecuperacion (HU13)
   - TokenHash: SHA-256 (hex) del token que va en el enlace. El token en sí no se guarda.
   - Vence a los 30 minutos y sirve una sola vez.
   ----------------------------------------------------------------------------- */
IF OBJECT_ID('dbo.TokenRecuperacion', 'U') IS NULL
CREATE TABLE dbo.TokenRecuperacion (
    IdToken         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TokenRecuperacion PRIMARY KEY,
    IdUsuario       INT               NOT NULL CONSTRAINT FK_TokenRecuperacion_Usuario REFERENCES dbo.Usuario (IdUsuario),
    TokenHash       CHAR(64)          NOT NULL CONSTRAINT UQ_TokenRecuperacion_Hash UNIQUE,
    FechaCreacion   DATETIME2(0)      NOT NULL CONSTRAINT DF_TokenRecuperacion_Fecha DEFAULT (SYSUTCDATETIME()),
    FechaExpira     DATETIME2(0)      NOT NULL,
    Usado           BIT               NOT NULL CONSTRAINT DF_TokenRecuperacion_Usado DEFAULT (0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_TokenRecuperacion_Usuario')
    CREATE INDEX IX_TokenRecuperacion_Usuario ON dbo.TokenRecuperacion (IdUsuario, Usado);
GO
