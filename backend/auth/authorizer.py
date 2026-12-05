"""Autorizador Lambda de API Gateway (tipo TOKEN, origen: cabecera Authorization).

Valida el JWT ("Bearer <token>") y, si es válido, deja pasar la petición con el
usuario en el contexto (idUsuario, rol, correo). Si no, API Gateway responde 401.
Revisar el ROL es tarea de cada endpoint (ver comun/roles.py).
"""

import jwt

from comun import seguridad


def handler(event, context):
    cabecera = event.get("authorizationToken") or ""
    tipo, _, token = cabecera.partition(" ")
    if tipo.lower() != "bearer" or not token:
        raise Exception("Unauthorized")  # API Gateway lo convierte en 401

    try:
        claims = seguridad.leer_jwt(token)
    except jwt.InvalidTokenError:
        raise Exception("Unauthorized")

    return {
        "principalId": claims["sub"],
        "policyDocument": {
            "Version": "2012-10-17",
            "Statement": [
                {
                    "Action": "execute-api:Invoke",
                    "Effect": "Allow",
                    # Toda la API de esta etapa: así la respuesta del autorizador
                    # se puede guardar en caché y servir para cualquier endpoint
                    "Resource": _todas_las_rutas(event["methodArn"]),
                }
            ],
        },
        "context": {
            "idUsuario": claims["sub"],
            "rol": claims["rol"],
            "correo": claims.get("correo", ""),
        },
    }


def _todas_las_rutas(method_arn: str) -> str:
    # arn:aws:execute-api:region:cuenta:apiId/etapa/METODO/ruta → arn:...:apiId/etapa/*/*
    base, _, ruta = method_arn.partition("/")
    etapa = ruta.split("/", 1)[0]
    return f"{base}/{etapa}/*/*"
