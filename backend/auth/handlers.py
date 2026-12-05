"""Endpoints públicos de autenticación (HU01, HU02, HU13).

Todos van en el mismo paquete .zip; en cada Lambda solo cambia el "Controlador" (handler):

    POST /api/clientes              → handlers.registrar          (HU01)
    POST /api/auth/login            → handlers.login              (HU02)
    POST /api/auth/recuperar        → handlers.recuperar          (HU13)
    POST /api/auth/validar-enlace   → handlers.validar_enlace     (HU13)
    POST /api/auth/restablecer      → handlers.restablecer        (HU13)

Protegido con el autorizador JWT (sirve para probar el token y los roles):

    GET  /api/auth/yo               → handlers.yo
"""

import logging
import re

from comun import config, db, respuestas, seguridad
from comun.roles import exigir_rol

log = logging.getLogger()
log.setLevel(logging.INFO)

MINUTOS_VIGENCIA_ENLACE = 30

# Mismas reglas que los formularios de Angular: se repiten en el servidor
# porque cualquiera puede llamar a la API sin pasar por el frontend.
RE_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
RE_PASSWORD = re.compile(r"^(?=.*[A-Za-z])(?=.*\d).{8,72}$")  # BCrypt usa hasta 72 bytes
RE_TELEFONO = re.compile(r"^9\d{8}$")
RE_RUC = re.compile(r"^(10|20)\d{9}$")
RE_DNI = re.compile(r"^\d{8}$")

CREDENCIALES_INCORRECTAS = "Correo o contraseña incorrectos"
ENLACE_INVALIDO = "Este enlace venció o ya fue usado. Solicita uno nuevo."
MENSAJE_RECUPERACION = "Si el correo existe, te enviamos un enlace para crear una contraseña nueva."

# Datos que se muestran para el personal interno (no tiene negocio ni documento de cliente)
NEGOCIO_DISTRIBUIDORA = "Distribuidora Santa Rita"


def _texto(datos: dict, campo: str) -> str:
    valor = datos.get(campo)
    return valor.strip() if isinstance(valor, str) else ""


def _error_interno(e: Exception) -> dict:
    log.exception("Error no controlado: %s", e)
    return respuestas.error("0500", "Ocurrió un problema. Inténtalo de nuevo en unos minutos.", 500)


def _usuario_publico(fila: dict) -> dict:
    """Arma el objeto Customer que usa el frontend. Nunca incluye el hash de la contraseña."""
    es_cliente = fila["Rol"] == "cliente"
    return {
        "id": fila["IdUsuario"],
        "tipoDocumento": fila["TipoDocumento"] or "DNI",
        "numeroDocumento": fila["NumeroDocumento"] or "",
        "nombreNegocio": fila["NombreNegocio"] if es_cliente else NEGOCIO_DISTRIBUIDORA,
        "nombreContacto": fila["Nombre"],
        "direccion": fila["Direccion"] or "",
        "telefono": fila["Telefono"] or "",
        "correo": fila["Correo"],
        "lineaCredito": fila["LineaCredito"] or 0,
        "saldoDeuda": fila["SaldoDeuda"] or 0,
        "rol": fila["Rol"],
    }


# --- HU02: inicio de sesión -------------------------------------------------

def login(event, context):
    datos = respuestas.leer_cuerpo(event)
    if datos is None:
        return respuestas.error("0400", "Solicitud no válida.")

    correo = _texto(datos, "correo").lower()
    password = datos.get("password") if isinstance(datos.get("password"), str) else ""
    if not correo or not password:
        return respuestas.error("0400", "Ingresa tu correo y tu contraseña.")

    try:
        filas = db.ejecutar_sp("usp_ObtenerUsuarioPorCorreo", {"Correo": correo})
    except Exception as e:
        return _error_interno(e)

    fila = filas[0] if filas else None
    # Se compara siempre (aunque el correo no exista) para que el tiempo de respuesta no lo delate
    password_ok = seguridad.verificar_password(password, fila["PasswordHash"] if fila else None)

    # HU02, escenario 2: el mensaje no dice cuál de los dos datos falló
    if not fila or not password_ok:
        return respuestas.error("0401", CREDENCIALES_INCORRECTAS, 401)

    # HU15, escenario 3: cuenta desactivada
    if not fila["Activo"]:
        return respuestas.error(
            "0403", "Tu cuenta está desactivada. Comunícate con la distribuidora.", 403
        )

    token, expira = seguridad.crear_jwt(fila["IdUsuario"], fila["Rol"], fila["Correo"], fila["Nombre"])
    return respuestas.ok({"token": token, "expira": expira, "usuario": _usuario_publico(fila)})


# --- HU01: registro de cliente ----------------------------------------------

def registrar(event, context):
    datos = respuestas.leer_cuerpo(event)
    if datos is None:
        return respuestas.error("0400", "Solicitud no válida.")

    tipo = _texto(datos, "tipoDocumento").upper()
    numero = _texto(datos, "numeroDocumento")
    correo = _texto(datos, "correo").lower()
    password = datos.get("password") if isinstance(datos.get("password"), str) else ""
    campos = {
        "nombreNegocio": _texto(datos, "nombreNegocio"),
        "nombreContacto": _texto(datos, "nombreContacto"),
        "direccion": _texto(datos, "direccion"),
    }

    errores = []
    if tipo not in ("RUC", "DNI"):
        errores.append("tipo de documento")
    elif not (RE_RUC if tipo == "RUC" else RE_DNI).match(numero):
        errores.append("RUC (11 dígitos, empieza con 10 o 20)" if tipo == "RUC" else "DNI (8 dígitos)")
    if not RE_TELEFONO.match(_texto(datos, "telefono")):
        errores.append("celular (9 dígitos, empieza con 9)")
    if not RE_CORREO.match(correo) or len(correo) > 120:
        errores.append("correo")
    if not RE_PASSWORD.match(password):
        errores.append("contraseña (8 caracteres o más, con letras y números)")
    for campo, valor in campos.items():
        if not valor or len(valor) > (200 if campo == "direccion" else 120):
            errores.append(campo)
    if datos.get("aceptaPrivacidad") is not True:
        errores.append("aceptación del aviso de privacidad")

    if errores:
        return respuestas.error("0400", "Revisa estos datos: " + ", ".join(errores) + ".")

    try:
        fila = db.ejecutar_sp(
            "usp_RegistrarCliente",
            {
                "TipoDocumento": tipo,
                "NumeroDocumento": numero,
                "NombreNegocio": campos["nombreNegocio"],
                "NombreContacto": campos["nombreContacto"],
                "Direccion": campos["direccion"],
                "Telefono": _texto(datos, "telefono"),
                "Correo": correo,
                "PasswordHash": seguridad.hash_password(password),
                "AceptaPrivacidad": True,
            },
        )[0]
    except Exception as e:
        return _error_interno(e)

    # HU01, escenario 3: el documento o el correo ya tienen cuenta
    if fila["CodigoError"] != "0000":
        status = 409 if fila["CodigoError"] == "0409" else 400
        return respuestas.error(fila["CodigoError"], fila["MensajeError"], status)

    return respuestas.ok({"id": fila["IdUsuario"]}, 201)


# --- HU13: recuperación de contraseña ---------------------------------------

def recuperar(event, context):
    datos = respuestas.leer_cuerpo(event) or {}
    correo = _texto(datos, "correo").lower()

    if not RE_CORREO.match(correo):
        return respuestas.error("0400", "Ingresa un correo válido.")

    token = seguridad.nuevo_token_recuperacion()
    try:
        fila = db.ejecutar_sp(
            "usp_GenerarTokenRecuperacion",
            {
                "Correo": correo,
                "TokenHash": seguridad.hash_token(token),
                "MinutosVigencia": MINUTOS_VIGENCIA_ENLACE,
            },
        )[0]
    except Exception as e:
        return _error_interno(e)

    if fila["EnlaceGenerado"]:
        enlace = f"{config.frontend_url()}/restablecer?token={token}"
        # Correo simulado para la demo: el enlace queda en CloudWatch Logs.
        # Para enviarlo de verdad, aquí va la llamada a Amazon SES.
        log.info("[Correo simulado] Para: %s | Enlace: %s", correo, enlace)

    # HU13, escenario 1: la misma respuesta exista o no la cuenta
    return respuestas.ok({"mensaje": MENSAJE_RECUPERACION})


def validar_enlace(event, context):
    datos = respuestas.leer_cuerpo(event) or {}
    token = _texto(datos, "token")
    if not token:
        return respuestas.error("0410", ENLACE_INVALIDO, 410)

    try:
        fila = db.ejecutar_sp(
            "usp_ValidarTokenRecuperacion", {"TokenHash": seguridad.hash_token(token)}
        )[0]
    except Exception as e:
        return _error_interno(e)

    if fila["CodigoError"] != "0000":
        return respuestas.error("0410", ENLACE_INVALIDO, 410)
    return respuestas.ok()


def restablecer(event, context):
    datos = respuestas.leer_cuerpo(event) or {}
    token = _texto(datos, "token")
    password = datos.get("password") if isinstance(datos.get("password"), str) else ""

    if not token:
        return respuestas.error("0410", ENLACE_INVALIDO, 410)
    if not RE_PASSWORD.match(password):
        return respuestas.error(
            "0400", "La contraseña debe tener 8 caracteres o más, con letras y números."
        )

    try:
        fila = db.ejecutar_sp(
            "usp_RestablecerPassword",
            {
                "TokenHash": seguridad.hash_token(token),
                "PasswordHash": seguridad.hash_password(password),
            },
        )[0]
    except Exception as e:
        return _error_interno(e)

    # HU13, escenario 3: el enlace ya se usó o venció
    if fila["CodigoError"] != "0000":
        return respuestas.error("0410", ENLACE_INVALIDO, 410)
    return respuestas.ok()


# --- Usuario de la sesión (protegido) ---------------------------------------

def yo(event, context):
    """Devuelve quién es el dueño del token. Útil para probar el autorizador y los roles."""
    usuario, denegado = exigir_rol(event)  # cualquier rol con sesión válida
    if denegado:
        return denegado
    return respuestas.ok(usuario)
