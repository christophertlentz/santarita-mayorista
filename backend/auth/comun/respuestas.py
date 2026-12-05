"""Respuestas para API Gateway (integración proxy) con el formato ResponseBase del frontend:

    { "isSuccess": true, "errorCode": "0000", "errorMessage": "", "data": { ... } }
"""

import json
from decimal import Decimal

from . import config


def _json_default(valor):
    if isinstance(valor, Decimal):
        return float(valor)
    raise TypeError(f"No se puede convertir a JSON: {type(valor).__name__}")


def _respuesta(status: int, cuerpo: dict) -> dict:
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": config.cors_origin(),
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        },
        "body": json.dumps(cuerpo, default=_json_default, ensure_ascii=False),
    }


def ok(data=None, status: int = 200) -> dict:
    return _respuesta(
        status, {"isSuccess": True, "errorCode": "0000", "errorMessage": "", "data": data}
    )


def error(codigo: str, mensaje: str, status: int = 400) -> dict:
    return _respuesta(
        status, {"isSuccess": False, "errorCode": codigo, "errorMessage": mensaje, "data": None}
    )


def leer_cuerpo(event: dict) -> dict | None:
    """Devuelve el JSON del cuerpo, o None si no es un objeto JSON válido."""
    cuerpo = event.get("body") or ""
    if event.get("isBase64Encoded"):
        import base64

        cuerpo = base64.b64decode(cuerpo).decode("utf-8")
    try:
        datos = json.loads(cuerpo)
    except (ValueError, TypeError):
        return None
    return datos if isinstance(datos, dict) else None
