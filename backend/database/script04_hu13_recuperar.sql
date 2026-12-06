-- HU13: recuperación de contraseña (versión simple)
-- El usuario confirma su identidad con correo + número de documento y define una contraseña nueva.
-- Ejecutar en SSMS sobre DBSANTARITA.
USE DBSANTARITA
GO

CREATE PROC usp_RecuperarContrasena
(
	@CORREO          VARCHAR(128),
	@NUMERODOCUMENTO VARCHAR(11),
	@PASSWORD        VARCHAR(128),
	@RESULTADO       INT OUTPUT      -- 1 = actualizada, 0 = datos no coinciden
)
AS
	SET NOCOUNT ON
	UPDATE	TM_USUARIO
	SET		PASSWORDUSUARIO = @PASSWORD,
			FECHAMODIFICA   = GETDATE()
	WHERE	CORREO = @CORREO AND NUMERODOCUMENTO = @NUMERODOCUMENTO AND ACTIVO = 1

	SET @RESULTADO = CASE WHEN @@ROWCOUNT = 1 THEN 1 ELSE 0 END
GO
