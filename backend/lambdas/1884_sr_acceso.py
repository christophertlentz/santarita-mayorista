import json
import datetime
from decimal import Decimal
import pyodbc

# Lambda: 1884_sr_acceso
# HU01 registro, HU02 inicio de sesión, HU13 recuperar contraseña
# Rutas: POST /login · POST /registro · POST /recuperar
# Integración proxy de API Gateway. Respuesta: ResponseBase { isSuccess, errorCode, errorMessage, data }

CONEXION = ("Driver={ODBC Driver 18 for SQL Server};"
            "Server=dweb-1884.cfbjv0yi5fxa.us-east-1.rds.amazonaws.com;"
            "Database=DBSANTARITA;"
            "UID=admin;"
            "PWD=TU_CONTRASEÑA;"
            "TrustServerCertificate=yes;")

CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
}


# ---------- utilidades ----------
def convertir(valor):
    if isinstance(valor, Decimal):
        return float(valor)
    if isinstance(valor, (datetime.datetime, datetime.date)):
        return valor.isoformat()
    return valor


def respuesta(data=None, ok=True, codigo="0000", mensaje="", status=200):
    cuerpo = {"isSuccess": ok, "errorCode": codigo, "errorMessage": mensaje, "data": data}
    return {"statusCode": status, "headers": CORS, "body": json.dumps(cuerpo, default=convertir)}


def error(codigo, mensaje, status=200):
    return respuesta(None, False, codigo, mensaje, status)


def filas(cursor):
    cols = [c[0] for c in cursor.description]
    return [dict(zip(cols, [convertir(v) for v in r])) for r in cursor.fetchall()]


def conectar():
    # autocommit: cada procedimiento maneja su propia transacción
    return pyodbc.connect(CONEXION, autocommit=True)


# ---------- ACCESO (HU01, HU02) ----------
def a_usuario(u):
    return {
        "id": u["IDUSUARIO"], "tipoDocumento": u["TIPODOCUMENTO"], "numeroDocumento": u["NUMERODOCUMENTO"],
        "nombreNegocio": u["NOMBRENEGOCIO"], "nombreContacto": u["NOMBRECONTACTO"],
        "direccion": u["DIRECCION"], "telefono": u["TELEFONO"], "correo": u["CORREO"],
        "rol": u["ROL"], "lineaCredito": u["LINEACREDITO"], "saldoDeuda": u["SALDODEUDA"],
    }


def login(cur, body):
    cur.execute("exec usp_Login ?, ?", body.get("correo", ""), body.get("password", ""))
    r = filas(cur)
    if not r:
        return error("0401", "Correo o contraseña incorrectos.")
    return respuesta(a_usuario(r[0]))


def registrar_cliente(cur, b):
    cur.execute("""SET NOCOUNT ON; DECLARE @id INT;
                   EXEC usp_RegistrarCliente @id OUTPUT, ?, ?, ?, ?, ?, ?, ?, ?;
                   SELECT @id""",
                b.get("tipoDocumento"), b.get("numeroDocumento"), b.get("nombreNegocio"),
                b.get("nombreContacto"), b.get("direccion"), b.get("telefono"),
                b.get("correo"), b.get("password"))
    nuevo = cur.fetchone()[0]
    if not nuevo:
        return error("0409", "El documento o el correo ya están registrados.")
    return respuesta({"id": nuevo})


def recuperar(cur, b):
    # HU13 (versión simple): correo + documento confirman la identidad
    correo = (b.get("correo") or "").strip()
    documento = (b.get("numeroDocumento") or "").strip()
    nueva = b.get("password") or ""
    if not correo or not documento or len(nueva) < 6:
        return error("0400", "Ingresa correo, número de documento y una contraseña de al menos 6 caracteres.")
    cur.execute("""SET NOCOUNT ON; DECLARE @r INT;
                   EXEC usp_RecuperarContrasena ?, ?, ?, @r OUTPUT;
                   SELECT @r""", correo, documento, nueva)
    if cur.fetchone()[0] != 1:
        return error("0404", "El correo y el documento no coinciden con ninguna cuenta.")
    return respuesta({"actualizado": True})



# ---------- ENRUTADOR ----------
def lambda_handler(event, context):
    metodo = event.get("httpMethod", "GET")
    if metodo == "OPTIONS":
        return {"statusCode": 200, "headers": CORS, "body": ""}

    partes = [p for p in (event.get("path") or "").strip("/").split("/") if p]
    query = event.get("queryStringParameters") or {}
    try:
        body = json.loads(event.get("body") or "{}")
    except ValueError:
        return error("0400", "El cuerpo de la petición no es un JSON válido.", 400)

    try:
        conn = conectar()
        cur = conn.cursor()
        r = None
        if partes == ["login"] and metodo == "POST":
            r = login(cur, body)
        elif partes == ["registro"] and metodo == "POST":
            r = registrar_cliente(cur, body)
        elif partes == ["recuperar"] and metodo == "POST":
            r = recuperar(cur, body)
        conn.close()
        return r if r else error("0404", f"Ruta no encontrada: {metodo} /{'/'.join(partes)}", 404)
    except Exception as e:
        return error("0500", str(e), 500)
