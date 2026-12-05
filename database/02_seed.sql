/* =============================================================================
   SantaRita Mayorista - Datos de prueba
   Sección: AUTENTICACIÓN Y CUENTAS (mismas cuentas que customers.mock.ts del frontend)

   Contraseñas de prueba (las mismas del mock):
     cliente@santarita.pe   / Cliente123
     admin@santarita.pe     / Admin123
     despacho@santarita.pe  / Despacho123
     gerencia@santarita.pe  / Gerente123
   En la tabla solo se guarda su hash BCrypt (costo 10).
   ============================================================================= */

USE SantaRitaMayorista;
GO

MERGE dbo.Rol AS destino
USING (VALUES
    (1, 'cliente',       N'Cliente mayorista', 0),
    (2, 'administrador', N'Administrador',     1),
    (3, 'despachador',   N'Despachador',       1),
    (4, 'gerente',       N'Gerente',           1)
) AS origen (IdRol, Codigo, Nombre, EsInterno)
ON destino.IdRol = origen.IdRol
WHEN NOT MATCHED THEN
    INSERT (IdRol, Codigo, Nombre, EsInterno)
    VALUES (origen.IdRol, origen.Codigo, origen.Nombre, origen.EsInterno);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Usuario)
BEGIN
    SET IDENTITY_INSERT dbo.Usuario ON;

    INSERT INTO dbo.Usuario (IdUsuario, Correo, PasswordHash, Nombre, Telefono, IdRol) VALUES
    (1, 'cliente@santarita.pe',  '$2a$10$8ZW6E5740K9fvCyfv8donOlqR4HklRTCK/ufRc7R5JHYa4AkKHx6.', N'Rosa Fernández', '987654321', 1),
    (2, 'admin@santarita.pe',    '$2a$10$OUYpcJHklWQdPZApAvMkqeVnuUTjA/lJIPAKabM43yFlBUckjY8GK', N'Ana Torres',     '912345678', 2),
    (3, 'despacho@santarita.pe', '$2a$10$icKgGK5jsGnp5KuR3PmX2e8MI7ceBbwSl5MaKRWNTa/AlB7FNKQum', N'Luis Ramos',     '923456789', 3),
    (4, 'gerencia@santarita.pe', '$2a$10$Lx2lJcHTnhwVtNPIe2hU5ewMrwc0Z1tDVdsoDYzKL4XL34S7L.LrC', N'Carmen Díaz',    '934567890', 4);

    SET IDENTITY_INSERT dbo.Usuario OFF;

    INSERT INTO dbo.Cliente (IdUsuario, TipoDocumento, NumeroDocumento, NombreNegocio, Direccion,
                             LineaCredito, SaldoDeuda, AceptaPrivacidad, FechaAceptaPrivacidad)
    VALUES (1, 'RUC', '10456789012', N'Bodega Doña Rosa', N'Av. Augusto B. Leguía 123, Olmos',
            1500, 0, 1, SYSUTCDATETIME());
END
GO
