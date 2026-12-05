# API de autenticación (HU01, HU02, HU13, JWT y roles)

Lambdas en **Python 3.13** para API Gateway, con **RDS SQL Server**. Responsable: Yean.

| Método | Ruta                       | Handler                   | Protegida |
|--------|----------------------------|---------------------------|-----------|
| POST   | `/api/clientes`            | `handlers.registrar`      | No (HU01) |
| POST   | `/api/auth/login`          | `handlers.login`          | No (HU02) |
| POST   | `/api/auth/recuperar`      | `handlers.recuperar`      | No (HU13) |
| POST   | `/api/auth/validar-enlace` | `handlers.validar_enlace` | No (HU13) |
| POST   | `/api/auth/restablecer`    | `handlers.restablecer`    | No (HU13) |
| GET    | `/api/auth/yo`             | `handlers.yo`             | Sí (prueba del token) |
| —      | Autorizador JWT            | `authorizer.handler`      | —         |

Todas responden con `ResponseBase`: `{ isSuccess, errorCode, errorMessage, data }`.

Códigos: `0400` datos inválidos · `0401` credenciales incorrectas o sin token · `0403` cuenta desactivada o rol sin permiso · `0409` documento o correo ya registrado · `0410` enlace de recuperación vencido o usado · `0500` error del servidor.

## Cómo protege su endpoint cada integrante

1. En API Gateway, en el método, **Autorización → `autorizador-jwt`**.
2. Copia la carpeta `comun/` en el paquete de tu Lambda y revisa el rol al inicio del handler:

```python
from comun.roles import exigir_rol

def handler(event, context):
    usuario, denegado = exigir_rol(event, "administrador")   # uno o varios roles
    if denegado:
        return denegado          # 401 sin sesión, 403 si el rol no corresponde
    id_usuario = usuario["idUsuario"]
    ...
```

Roles: `cliente`, `administrador`, `despachador`, `gerente`.

En Angular no hay que hacer nada: el interceptor agrega `Authorization: Bearer <token>` a toda llamada a `environment.apiUrl`.

## Probar en local (sin AWS)

1. Base de datos: SQL Server Express local (o Docker) y ejecutar, en orden:
   `database/01_schema.sql`, `database/02_seed.sql`, `database/sp/HU01_HU02_HU13_autenticacion.sql`.
2. API:
   ```bash
   cd backend/auth
   python -m venv .venv
   .venv\Scripts\activate            # Windows  (Linux: source .venv/bin/activate)
   pip install -r requirements.txt pytest
   copy .env.example .env            # completa DB_PASSWORD y JWT_SECRET
   python servidor_local.py          # http://localhost:3000
   ```
3. Frontend: en `src/environments/environment.development.ts` pon `usarMock: false` y ejecuta `ng serve`.
4. Pruebas (no necesitan base de datos): `python -m pytest -q`.

Cuentas de prueba: `cliente@santarita.pe / Cliente123`, `admin@santarita.pe / Admin123`,
`despacho@santarita.pe / Despacho123`, `gerencia@santarita.pe / Gerente123`.

Para HU13 en local, el enlace de recuperación aparece en la consola del servidor (`[Correo simulado]`). En AWS aparece en CloudWatch Logs.

## Desplegar en AWS

### 1. Paquete .zip (uno solo para todas las Lambdas de autenticación)

Las librerías se descargan para Linux, que es donde corre Lambda:

```bash
cd backend/auth
pip install -r requirements.txt -t paquete --platform manylinux2014_x86_64 --only-binary=:all: --python-version 3.13
copy handlers.py authorizer.py paquete\
xcopy comun paquete\comun\ /E /I
# Comprime el CONTENIDO de "paquete" (no la carpeta) en auth.zip
```

### 2. Funciones Lambda (runtime Python 3.13, x86_64)

Sube `auth.zip` a cada una y cambia solo el **controlador**:
`auth-login` → `handlers.login`, `auth-registrar` → `handlers.registrar`, `auth-recuperar` → `handlers.recuperar`,
`auth-validar-enlace` → `handlers.validar_enlace`, `auth-restablecer` → `handlers.restablecer`,
`auth-yo` → `handlers.yo`, `autorizador-jwt` → `authorizer.handler`.

- **Variables de entorno**: las de `.env.example`. `JWT_SECRET` debe ser el mismo en `auth-login` y en `autorizador-jwt`. `FRONTEND_URL` y `CORS_ORIGIN` = URL del frontend publicado.
- **Tiempo de espera**: 15 s (la primera conexión a RDS tarda).
- **Rol de ejecución**: en AWS Academy, `LabRole`.

### 3. API Gateway (API REST)

1. Crea los recursos y métodos de la tabla, con **integración de proxy de Lambda**.
2. **Autorizadores → Crear**: tipo Lambda, función `autorizador-jwt`, carga útil **Token**, origen `Authorization`, caché de 300 s.
3. En `GET /api/auth/yo` (y en los endpoints protegidos de todos), **Autorización → `autorizador-jwt`**.
4. **Habilitar CORS** en cada recurso, con el origen del frontend.
5. **Implementar la API** en una etapa (por ejemplo `dev`). La URL de invocación va en `src/environments/environment.ts` como `apiUrl`, con `usarMock: false`.

### 4. Conexión con RDS

- Lambda sin VPC llega a RDS si la instancia tiene **acceso público** y el grupo de seguridad abre el puerto **1433**. Para la demo es lo más simple. Al terminar, ciérralo.
- La contraseña de la BD va solo en las variables de entorno de la Lambda y en tu `.env`, nunca en el repositorio.

## Seguridad aplicada

- Contraseñas con **BCrypt** (costo 10). Nunca se guardan ni se devuelven en texto plano.
- **JWT HS256** con `sub` (id), `rol`, `exp` (8 h, ajustable con `JWT_MINUTOS`) e `iss`.
- Login: el mismo mensaje si falla el correo o la contraseña, y el mismo tiempo de respuesta (también compara cuando el correo no existe).
- Recuperación: la BD guarda solo el **SHA-256 del token**. El enlace vence a los 30 min, sirve una sola vez y, al usarse, invalida los demás enlaces pendientes de esa cuenta.
- Las validaciones del formulario se repiten en el servidor.
- Toda consulta pasa por procedimientos almacenados con parámetros (sin SQL concatenado).
