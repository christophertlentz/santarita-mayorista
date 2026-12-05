"""Contraseñas (BCrypt), tokens de recuperación (SHA-256) y JWT (HS256)."""

import hashlib
import secrets
import time

import bcrypt
import jwt

from . import config

# Hash de una contraseña cualquiera: si el correo no existe se compara igual contra este,
# para que la respuesta tarde lo mismo y no revele qué correos están registrados.
_HASH_FALSO = bcrypt.hashpw(b"no-existe-esta-cuenta", bcrypt.gensalt(10)).decode()

EMISOR = "santarita-mayorista"


# --- Contraseñas -------------------------------------------------------------

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(10)).decode()


def verificar_password(password: str, password_hash: str | None) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), (password_hash or _HASH_FALSO).encode())
    except ValueError:
        return False


# --- Tokens de recuperación (HU13) -------------------------------------------

def nuevo_token_recuperacion() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """SHA-256 en hexadecimal (64 caracteres): es lo único que se guarda en la BD."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# --- JWT ---------------------------------------------------------------------

def crear_jwt(id_usuario: int, rol: str, correo: str, nombre: str) -> tuple[str, int]:
    """Devuelve el token y su fecha de expiración (segundos desde 1970)."""
    ahora = int(time.time())
    expira = ahora + config.jwt_minutos() * 60
    claims = {
        "sub": str(id_usuario),
        "rol": rol,
        "correo": correo,
        "nombre": nombre,
        "iss": EMISOR,
        "iat": ahora,
        "exp": expira,
    }
    return jwt.encode(claims, config.jwt_secret(), algorithm="HS256"), expira


def leer_jwt(token: str) -> dict:
    """Valida firma, emisor y expiración. Lanza jwt.InvalidTokenError si algo falla."""
    return jwt.decode(
        token,
        config.jwt_secret(),
        algorithms=["HS256"],
        issuer=EMISOR,
        options={"require": ["sub", "rol", "exp", "iss"]},
    )
