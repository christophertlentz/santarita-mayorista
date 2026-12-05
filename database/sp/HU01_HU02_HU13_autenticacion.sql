/* =============================================================================
   Procedimientos almacenados de autenticación (HU01, HU02, HU13)
   Responsable: Yean

   Convención de respuesta (igual al ResponseBase de la API):
     - Cada procedimiento devuelve una fila con CodigoError ('0000' = éxito).
     - Códigos usados (los mismos que ya maneja el frontend):
         0409  el documento o el correo ya están registrados (HU01, escenario 3)
         0410  enlace de recuperación inexistente, vencido o ya usado (HU13, escenario 3)
     - La contraseña llega ya convertida en hash BCrypt desde la API.
       Los tokens de recuperación llegan como SHA-256 (hex, 64 caracteres).
   ============================================================================= */

USE SantaRitaMayorista;
GO

/* -----------------------------------------------------------------------------
   HU01 - Registrar cliente mayorista
   POST /api/clientes
   ----------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_RegistrarCliente
    @TipoDocumento      CHAR(3),
    @NumeroDocumento    VARCHAR(11),
    @NombreNegocio      NVARCHAR(120),
    @NombreContacto     NVARCHAR(120),
    @Direccion          NVARCHAR(200),
    @Telefono           VARCHAR(15),
    @Correo             VARCHAR(120),
    @PasswordHash       VARCHAR(100),
    @AceptaPrivacidad   BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Correo = LOWER(LTRIM(RTRIM(@Correo)));

    IF @AceptaPrivacidad = 0
    BEGIN
        SELECT '0400' AS CodigoError, N'Debes aceptar el aviso de privacidad.' AS MensajeError, CAST(NULL AS INT) AS IdUsuario;
        RETURN;
    END

    -- HU01, escenario 3: el documento ya tiene una cuenta
    IF EXISTS (SELECT 1 FROM dbo.Cliente WHERE NumeroDocumento = @NumeroDocumento)
    BEGIN
        SELECT '0409' AS CodigoError,
               N'Ya tienes una cuenta con ese ' + RTRIM(@TipoDocumento) + N'.' AS MensajeError,
               CAST(NULL AS INT) AS IdUsuario;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM dbo.Usuario WHERE Correo = @Correo)
    BEGIN
        SELECT '0409' AS CodigoError, N'Ya tienes una cuenta con ese correo.' AS MensajeError, CAST(NULL AS INT) AS IdUsuario;
        RETURN;
    END

    DECLARE @IdRolCliente TINYINT = (SELECT IdRol FROM dbo.Rol WHERE Codigo = 'cliente');
    DECLARE @IdUsuario INT;

    BEGIN TRANSACTION;

        INSERT INTO dbo.Usuario (Correo, PasswordHash, Nombre, Telefono, IdRol)
        VALUES (@Correo, @PasswordHash, LTRIM(RTRIM(@NombreContacto)), @Telefono, @IdRolCliente);

        SET @IdUsuario = SCOPE_IDENTITY();

        INSERT INTO dbo.Cliente (IdUsuario, TipoDocumento, NumeroDocumento, NombreNegocio, Direccion,
                                 AceptaPrivacidad, FechaAceptaPrivacidad)
        VALUES (@IdUsuario, @TipoDocumento, @NumeroDocumento, LTRIM(RTRIM(@NombreNegocio)),
                LTRIM(RTRIM(@Direccion)), @AceptaPrivacidad, SYSUTCDATETIME());

    COMMIT TRANSACTION;

    SELECT '0000' AS CodigoError, N'' AS MensajeError, @IdUsuario AS IdUsuario;
END
GO

/* -----------------------------------------------------------------------------
   HU02 - Obtener usuario por correo (para el login)
   POST /api/auth/login
   La API compara la contraseña con PasswordHash y, si coincide y Activo = 1, emite el JWT.
   Si el correo no existe no devuelve filas.
   ----------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_ObtenerUsuarioPorCorreo
    @Correo VARCHAR(120)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT u.IdUsuario,
           u.Correo,
           u.PasswordHash,
           u.Nombre,
           u.Telefono,
           u.Activo,
           r.Codigo        AS Rol,
           r.EsInterno,
           c.TipoDocumento,
           c.NumeroDocumento,
           c.NombreNegocio,
           c.Direccion,
           c.LineaCredito,
           c.SaldoDeuda
    FROM dbo.Usuario u
    INNER JOIN dbo.Rol r     ON r.IdRol = u.IdRol
    LEFT  JOIN dbo.Cliente c ON c.IdUsuario = u.IdUsuario
    WHERE u.Correo = LOWER(LTRIM(RTRIM(@Correo)));
END
GO

/* -----------------------------------------------------------------------------
   HU13 - Generar token de recuperación
   POST /api/auth/recuperar
   Si el correo no existe o la cuenta está desactivada, no hace nada; la API responde
   igual en todos los casos (escenario 1). EnlaceGenerado indica a la API si debe
   enviar (o registrar en el log) el correo.
   ----------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_GenerarTokenRecuperacion
    @Correo            VARCHAR(120),
    @TokenHash         CHAR(64),
    @MinutosVigencia   INT = 30
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @IdUsuario INT = (
        SELECT IdUsuario FROM dbo.Usuario
        WHERE Correo = LOWER(LTRIM(RTRIM(@Correo))) AND Activo = 1
    );

    IF @IdUsuario IS NULL
    BEGIN
        SELECT '0000' AS CodigoError, CAST(0 AS BIT) AS EnlaceGenerado;
        RETURN;
    END

    INSERT INTO dbo.TokenRecuperacion (IdUsuario, TokenHash, FechaExpira)
    VALUES (@IdUsuario, @TokenHash, DATEADD(MINUTE, @MinutosVigencia, SYSUTCDATETIME()));

    SELECT '0000' AS CodigoError, CAST(1 AS BIT) AS EnlaceGenerado;
END
GO

/* -----------------------------------------------------------------------------
   HU13 - Validar el enlace al abrirlo (escenario 3)
   POST /api/auth/validar-enlace
   ----------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_ValidarTokenRecuperacion
    @TokenHash CHAR(64)
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1 FROM dbo.TokenRecuperacion
        WHERE TokenHash = @TokenHash AND Usado = 0 AND FechaExpira > SYSUTCDATETIME()
    )
        SELECT '0000' AS CodigoError;
    ELSE
        SELECT '0410' AS CodigoError;
END
GO

/* -----------------------------------------------------------------------------
   HU13 - Restablecer la contraseña (escenarios 2 y 3)
   POST /api/auth/restablecer
   Actualiza la contraseña e invalida TODOS los enlaces pendientes de esa cuenta.
   ----------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_RestablecerPassword
    @TokenHash      CHAR(64),
    @PasswordHash   VARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IdUsuario INT;

    BEGIN TRANSACTION;

        -- UPDLOCK evita que el mismo enlace se use dos veces a la vez
        SELECT @IdUsuario = IdUsuario
        FROM dbo.TokenRecuperacion WITH (UPDLOCK, ROWLOCK)
        WHERE TokenHash = @TokenHash AND Usado = 0 AND FechaExpira > SYSUTCDATETIME();

        IF @IdUsuario IS NULL
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT '0410' AS CodigoError;
            RETURN;
        END

        UPDATE dbo.Usuario
        SET PasswordHash = @PasswordHash
        WHERE IdUsuario = @IdUsuario;

        UPDATE dbo.TokenRecuperacion
        SET Usado = 1
        WHERE IdUsuario = @IdUsuario AND Usado = 0;

    COMMIT TRANSACTION;

    SELECT '0000' AS CodigoError;
END
GO
