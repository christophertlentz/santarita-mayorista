"""Control de roles para los endpoints protegidos (lo usan todos los integrantes).

El autorizador de API Gateway (authorizer.py) ya validó el JWT y deja el usuario en
event["requestContext"]["authorizer"]. Cada Lambda solo revisa si el rol le sirve:

    from comun.roles import exigir_rol

    def handler(event, context):
        usuario, denegado = exigir_rol(event, "administrador")
        if denegado:
            return denegado
        ...  # usuario["idUsuario"], usuario["rol"], usuario["correo"]
"""

from . import respuestas

ROLES = ("cliente", "administrador", "despachador", "gerente")
ROLES_INTERNOS = ("administrador", "despachador", "gerente")


def usuario_actual(event: dict) -> dict | None:
    contexto = (event.get("requestContext") or {}).get("authorizer") or {}
    # API REST: el contexto viene plano. API HTTP con autorizador Lambda: viene dentro de "lambda".
    contexto = contexto.get("lambda", contexto)
    if not contexto.get("idUsuario") or not contexto.get("rol"):
        return None
    return {
        "idUsuario": int(contexto["idUsuario"]),
        "rol": contexto["rol"],
        "correo": contexto.get("correo", ""),
    }


def exigir_rol(event: dict, *roles_permitidos: str) -> tuple[dict | None, dict | None]:
    """Devuelve (usuario, None) si puede pasar, o (None, respuesta_de_error) si no."""
    usuario = usuario_actual(event)
    if usuario is None:
        return None, respuestas.error("0401", "Inicia sesión para continuar.", 401)
    if roles_permitidos and usuario["rol"] not in roles_permitidos:
        return None, respuestas.error("0403", "No tienes permiso para esta acción.", 403)
    return usuario, None
