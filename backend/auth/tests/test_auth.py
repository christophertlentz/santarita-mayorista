"""Pruebas de las Lambdas de autenticación sin base de datos real.

FakeDB imita los procedimientos almacenados de database/sp/HU01_HU02_HU13_autenticacion.sql.

    cd backend/auth
    python -m pytest -q
"""

import json
import time

import pytest

import authorizer
import handlers
from comun import db, seguridad

SECRETO = "s" * 40


class FakeDB:
    def __init__(self):
        self.usuarios = {
            "cliente@santarita.pe": dict(
                IdUsuario=1, Correo="cliente@santarita.pe", Nombre="Rosa Fernández",
                PasswordHash=seguridad.hash_password("Cliente123"), Telefono="987654321",
                Activo=True, Rol="cliente", EsInterno=False, TipoDocumento="RUC",
                NumeroDocumento="10456789012", NombreNegocio="Bodega Doña Rosa",
                Direccion="Olmos", LineaCredito=1500, SaldoDeuda=0,
            ),
            "admin@santarita.pe": dict(
                IdUsuario=2, Correo="admin@santarita.pe", Nombre="Ana Torres",
                PasswordHash=seguridad.hash_password("Admin123"), Telefono="912345678",
                Activo=True, Rol="administrador", EsInterno=True, TipoDocumento=None,
                NumeroDocumento=None, NombreNegocio=None, Direccion=None,
                LineaCredito=None, SaldoDeuda=None,
            ),
        }
        self.tokens = []  # dicts: hash, correo, expira, usado
        self.llamadas = []

    def __call__(self, nombre, p):
        self.llamadas.append((nombre, p))
        return getattr(self, nombre)(**p)

    def usp_ObtenerUsuarioPorCorreo(self, Correo):
        u = self.usuarios.get(Correo)
        return [dict(u)] if u else []

    def usp_RegistrarCliente(self, **p):
        if any(u["NumeroDocumento"] == p["NumeroDocumento"] for u in self.usuarios.values()):
            return [dict(CodigoError="0409", MensajeError=f"Ya tienes una cuenta con ese {p['TipoDocumento']}.", IdUsuario=None)]
        if p["Correo"] in self.usuarios:
            return [dict(CodigoError="0409", MensajeError="Ya tienes una cuenta con ese correo.", IdUsuario=None)]
        nuevo = len(self.usuarios) + 1
        self.usuarios[p["Correo"]] = dict(
            IdUsuario=nuevo, Correo=p["Correo"], Nombre=p["NombreContacto"],
            PasswordHash=p["PasswordHash"], Telefono=p["Telefono"], Activo=True, Rol="cliente",
            EsInterno=False, TipoDocumento=p["TipoDocumento"], NumeroDocumento=p["NumeroDocumento"],
            NombreNegocio=p["NombreNegocio"], Direccion=p["Direccion"], LineaCredito=0, SaldoDeuda=0,
        )
        return [dict(CodigoError="0000", MensajeError="", IdUsuario=nuevo)]

    def usp_GenerarTokenRecuperacion(self, Correo, TokenHash, MinutosVigencia):
        u = self.usuarios.get(Correo)
        if not u or not u["Activo"]:
            return [dict(CodigoError="0000", EnlaceGenerado=False)]
        self.tokens.append(dict(hash=TokenHash, correo=Correo, expira=time.time() + MinutosVigencia * 60, usado=False))
        return [dict(CodigoError="0000", EnlaceGenerado=True)]

    def _vigente(self, TokenHash):
        return next((t for t in self.tokens if t["hash"] == TokenHash and not t["usado"] and t["expira"] > time.time()), None)

    def usp_ValidarTokenRecuperacion(self, TokenHash):
        return [dict(CodigoError="0000" if self._vigente(TokenHash) else "0410")]

    def usp_RestablecerPassword(self, TokenHash, PasswordHash):
        t = self._vigente(TokenHash)
        if not t:
            return [dict(CodigoError="0410")]
        self.usuarios[t["correo"]]["PasswordHash"] = PasswordHash
        for otro in self.tokens:
            if otro["correo"] == t["correo"]:
                otro["usado"] = True
        return [dict(CodigoError="0000")]


@pytest.fixture
def fake(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", SECRETO)
    monkeypatch.setenv("FRONTEND_URL", "http://localhost:4200")
    f = FakeDB()
    monkeypatch.setattr(db, "ejecutar_sp", f)
    return f


def llamar(funcion, cuerpo=None, **extra):
    event = {"body": json.dumps(cuerpo) if cuerpo is not None else None, **extra}
    r = funcion(event, None)
    return r["statusCode"], json.loads(r["body"])


REGISTRO = dict(
    tipoDocumento="RUC", numeroDocumento="20123456789", nombreNegocio="Bodega El Sol",
    nombreContacto="Juan Pérez", direccion="Calle 1, Olmos", telefono="987111222",
    correo="Juan@Correo.pe", password="Clave1234", aceptaPrivacidad=True,
)


# --- HU02 ---------------------------------------------------------------

def test_login_correcto_devuelve_jwt_con_rol(fake):
    status, r = llamar(handlers.login, {"correo": "CLIENTE@santarita.pe ", "password": "Cliente123"})
    assert status == 200 and r["isSuccess"]
    claims = seguridad.leer_jwt(r["data"]["token"])
    assert claims["rol"] == "cliente" and claims["sub"] == "1"
    assert r["data"]["usuario"]["nombreNegocio"] == "Bodega Doña Rosa"
    assert "PasswordHash" not in json.dumps(r)


def test_login_personal_interno(fake):
    status, r = llamar(handlers.login, {"correo": "admin@santarita.pe", "password": "Admin123"})
    assert status == 200
    assert r["data"]["usuario"]["rol"] == "administrador"
    assert r["data"]["usuario"]["nombreNegocio"] == "Distribuidora Santa Rita"


@pytest.mark.parametrize("correo,password", [
    ("cliente@santarita.pe", "Incorrecta1"),
    ("noexiste@santarita.pe", "Cliente123"),
])
def test_login_mismo_mensaje_si_falla_correo_o_clave(fake, correo, password):
    status, r = llamar(handlers.login, {"correo": correo, "password": password})
    assert status == 401 and r["errorCode"] == "0401"
    assert r["errorMessage"] == handlers.CREDENCIALES_INCORRECTAS


def test_login_rechaza_usuario_desactivado(fake):
    fake.usuarios["admin@santarita.pe"]["Activo"] = False
    status, r = llamar(handlers.login, {"correo": "admin@santarita.pe", "password": "Admin123"})
    assert status == 403 and r["errorCode"] == "0403"


def test_login_cuerpo_invalido(fake):
    assert llamar(handlers.login, None)[0] == 400
    assert llamar(handlers.login, {"correo": "a@b.pe"})[0] == 400


# --- HU01 ---------------------------------------------------------------

def test_registro_y_luego_login(fake):
    status, r = llamar(handlers.registrar, REGISTRO)
    assert status == 201 and r["isSuccess"]
    guardado = fake.usuarios["juan@correo.pe"]
    assert guardado["PasswordHash"].startswith("$2") and guardado["PasswordHash"] != "Clave1234"
    status, _ = llamar(handlers.login, {"correo": "juan@correo.pe", "password": "Clave1234"})
    assert status == 200


def test_registro_documento_repetido(fake):
    llamar(handlers.registrar, REGISTRO)
    status, r = llamar(handlers.registrar, {**REGISTRO, "correo": "otro@correo.pe"})
    assert status == 409 and r["errorCode"] == "0409" and "RUC" in r["errorMessage"]


@pytest.mark.parametrize("cambio", [
    {"numeroDocumento": "30123456789"},              # RUC no empieza con 10/20
    {"tipoDocumento": "DNI", "numeroDocumento": "123"},
    {"telefono": "887111222"},
    {"correo": "sin-arroba"},
    {"password": "solotexto"},
    {"aceptaPrivacidad": False},
    {"nombreNegocio": "  "},
])
def test_registro_valida_en_el_servidor(fake, cambio):
    status, r = llamar(handlers.registrar, {**REGISTRO, **cambio})
    assert status == 400 and r["errorCode"] == "0400"
    assert not any(n == "usp_RegistrarCliente" for n, _ in fake.llamadas)


# --- HU13 ---------------------------------------------------------------

def _enlace_de_log(caplog):
    linea = next(r.getMessage() for r in caplog.records if "Correo simulado" in r.getMessage())
    return linea.split("token=")[1]


def test_recuperacion_completa(fake, caplog):
    caplog.set_level("INFO")
    status, r = llamar(handlers.recuperar, {"correo": "cliente@santarita.pe"})
    assert status == 200 and r["data"]["mensaje"] == handlers.MENSAJE_RECUPERACION
    token = _enlace_de_log(caplog)
    assert fake.tokens[0]["hash"] == seguridad.hash_token(token)  # se guarda el hash, no el token
    assert fake.tokens[0]["hash"] != token

    assert llamar(handlers.validar_enlace, {"token": token})[0] == 200
    assert llamar(handlers.restablecer, {"token": token, "password": "Nueva1234"})[0] == 200
    assert llamar(handlers.login, {"correo": "cliente@santarita.pe", "password": "Nueva1234"})[0] == 200
    assert llamar(handlers.login, {"correo": "cliente@santarita.pe", "password": "Cliente123"})[0] == 401

    # Escenario 3: el enlace ya se usó
    status, r = llamar(handlers.restablecer, {"token": token, "password": "Otra12345"})
    assert status == 410 and r["errorMessage"] == handlers.ENLACE_INVALIDO
    assert llamar(handlers.validar_enlace, {"token": token})[0] == 410


def test_recuperacion_misma_respuesta_si_no_existe(fake, caplog):
    caplog.set_level("INFO")
    existe = llamar(handlers.recuperar, {"correo": "cliente@santarita.pe"})
    no_existe = llamar(handlers.recuperar, {"correo": "nadie@santarita.pe"})
    assert existe == no_existe
    assert sum("Correo simulado" in r.getMessage() for r in caplog.records) == 1


def test_enlace_vencido(fake, caplog):
    caplog.set_level("INFO")
    llamar(handlers.recuperar, {"correo": "cliente@santarita.pe"})
    token = _enlace_de_log(caplog)
    fake.tokens[0]["expira"] = time.time() - 1
    assert llamar(handlers.validar_enlace, {"token": token})[0] == 410
    assert llamar(handlers.restablecer, {"token": token, "password": "Nueva1234"})[0] == 410


# --- JWT, autorizador y roles -------------------------------------------

ARN = "arn:aws:execute-api:us-east-1:123456789012:abc123/dev/GET/api/auth/yo"


def _token(fake, correo="cliente@santarita.pe", password="Cliente123"):
    return llamar(handlers.login, {"correo": correo, "password": password})[1]["data"]["token"]


def test_autorizador_acepta_token_valido(fake):
    politica = authorizer.handler({"authorizationToken": f"Bearer {_token(fake)}", "methodArn": ARN}, None)
    assert politica["policyDocument"]["Statement"][0]["Effect"] == "Allow"
    assert politica["policyDocument"]["Statement"][0]["Resource"].endswith("abc123/dev/*/*")
    assert politica["context"] == {"idUsuario": "1", "rol": "cliente", "correo": "cliente@santarita.pe"}


@pytest.mark.parametrize("cabecera", ["", "Bearer", "Basic abc", "Bearer xxx.yyy.zzz"])
def test_autorizador_rechaza(fake, cabecera):
    with pytest.raises(Exception, match="Unauthorized"):
        authorizer.handler({"authorizationToken": cabecera, "methodArn": ARN}, None)


def test_autorizador_rechaza_token_vencido_o_de_otra_clave(fake, monkeypatch):
    import jwt as pyjwt
    vencido = pyjwt.encode({"sub": "1", "rol": "cliente", "iss": seguridad.EMISOR, "exp": int(time.time()) - 10}, SECRETO, algorithm="HS256")
    falso = pyjwt.encode({"sub": "1", "rol": "administrador", "iss": seguridad.EMISOR, "exp": int(time.time()) + 600}, "x" * 40, algorithm="HS256")
    for token in (vencido, falso):
        with pytest.raises(Exception, match="Unauthorized"):
            authorizer.handler({"authorizationToken": f"Bearer {token}", "methodArn": ARN}, None)


def test_exigir_rol(fake):
    from comun.roles import exigir_rol
    contexto = authorizer.handler({"authorizationToken": f"Bearer {_token(fake)}", "methodArn": ARN}, None)["context"]
    event = {"requestContext": {"authorizer": contexto}}

    usuario, denegado = exigir_rol(event, "cliente")
    assert denegado is None and usuario["idUsuario"] == 1

    _, denegado = exigir_rol(event, "administrador")
    assert denegado["statusCode"] == 403

    _, denegado = exigir_rol({"requestContext": {}}, "cliente")
    assert denegado["statusCode"] == 401


def test_endpoint_yo(fake):
    contexto = authorizer.handler({"authorizationToken": f"Bearer {_token(fake, 'admin@santarita.pe', 'Admin123')}", "methodArn": ARN}, None)["context"]
    status, r = llamar(handlers.yo, None, requestContext={"authorizer": contexto})
    assert status == 200 and r["data"]["rol"] == "administrador"
