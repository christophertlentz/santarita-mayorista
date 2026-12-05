"""Servidor local para probar las Lambdas sin desplegar en AWS.

Imita a API Gateway: convierte cada petición HTTP en el "event" de Lambda, ejecuta el
autorizador en las rutas protegidas y devuelve la respuesta tal cual.

    python servidor_local.py          → http://localhost:3000

Lee la configuración del archivo .env (copia .env.example).
"""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def _cargar_env():
    archivo = Path(__file__).with_name(".env")
    if not archivo.exists():
        return
    for linea in archivo.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if linea and not linea.startswith("#") and "=" in linea:
            clave, _, valor = linea.partition("=")
            os.environ.setdefault(clave.strip(), valor.strip())


_cargar_env()

import authorizer  # noqa: E402  (después de cargar .env)
import handlers  # noqa: E402
from comun import respuestas  # noqa: E402

# (método, ruta) → (función, ¿protegida?)
RUTAS = {
    ("POST", "/api/clientes"): (handlers.registrar, False),
    ("POST", "/api/auth/login"): (handlers.login, False),
    ("POST", "/api/auth/recuperar"): (handlers.recuperar, False),
    ("POST", "/api/auth/validar-enlace"): (handlers.validar_enlace, False),
    ("POST", "/api/auth/restablecer"): (handlers.restablecer, False),
    ("GET", "/api/auth/yo"): (handlers.yo, True),
}

ARN_LOCAL = "arn:aws:execute-api:local:000000000000:local/dev/{metodo}{ruta}"


class Manejador(BaseHTTPRequestHandler):
    def _enviar(self, respuesta: dict):
        self.send_response(respuesta["statusCode"])
        for clave, valor in respuesta.get("headers", {}).items():
            self.send_header(clave, valor)
        self.end_headers()
        self.wfile.write(respuesta.get("body", "").encode("utf-8"))

    def _atender(self, metodo: str):
        ruta = self.path.split("?", 1)[0]
        destino = RUTAS.get((metodo, ruta))
        if destino is None:
            return self._enviar(respuestas.error("0404", "Ruta no encontrada.", 404))

        funcion, protegida = destino
        largo = int(self.headers.get("Content-Length") or 0)
        event = {
            "httpMethod": metodo,
            "path": ruta,
            "headers": dict(self.headers),
            "body": self.rfile.read(largo).decode("utf-8") if largo else None,
            "requestContext": {},
        }

        if protegida:
            try:
                politica = authorizer.handler(
                    {
                        "authorizationToken": self.headers.get("Authorization", ""),
                        "methodArn": ARN_LOCAL.format(metodo=metodo, ruta=ruta),
                    },
                    None,
                )
            except Exception:
                # Lo mismo que responde API Gateway cuando el autorizador rechaza el token
                return self._enviar(respuestas.error("0401", "Unauthorized", 401))
            event["requestContext"]["authorizer"] = politica["context"]

        self._enviar(funcion(event, None))

    def do_OPTIONS(self):  # preflight de CORS
        self._enviar(respuestas.ok())

    def do_GET(self):
        self._atender("GET")

    def do_POST(self):
        self._atender("POST")


if __name__ == "__main__":
    puerto = int(os.environ.get("PUERTO", "3000"))
    print(f"API local en http://localhost:{puerto}  (Ctrl+C para detener)")
    ThreadingHTTPServer(("localhost", puerto), Manejador).serve_forever()
