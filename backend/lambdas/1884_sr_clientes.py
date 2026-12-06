import json
import datetime
from decimal import Decimal
import pyodbc

# Lambda: 1884_sr_clientes
# HU11 clientes y línea de crédito
# Rutas: GET /clientes · PUT /clientes/{id}/credito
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


# ---------- CLIENTES Y CRÉDITO (HU11) ----------
def listar_clientes(cur):
    cur.execute("exec usp_ListarClientes")
    return respuesta([{
        "id": c["IDUSUARIO"], "tipoDocumento": c["TIPODOCUMENTO"], "numeroDocumento": c["NUMERODOCUMENTO"],
        "nombreNegocio": c["NOMBRENEGOCIO"], "nombreContacto": c["NOMBRECONTACTO"],
        "telefono": c["TELEFONO"], "correo": c["CORREO"], "lineaCredito": c["LINEACREDITO"],
        "saldoDeuda": c["SALDODEUDA"], "disponible": c["DISPONIBLE"],
    } for c in filas(cur)])


def actualizar_credito(cur, id_usuario, b):
    cur.execute("""SET NOCOUNT ON; DECLARE @r INT;
                   EXEC usp_ActualizarLineaCredito ?, ?, @r OUTPUT;
                   SELECT @r""", id_usuario, b.get("lineaCredito"))
    if cur.fetchone()[0] != 1:
        return error("0400", "La línea de crédito no puede ser negativa ni menor que la deuda actual.")
    return respuesta({"id": id_usuario, "lineaCredito": b.get("lineaCredito")})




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
        if partes == ["clientes"] and metodo == "GET":
            r = listar_clientes(cur)
        elif len(partes) == 3 and partes[0] == "clientes" and partes[2] == "credito" and metodo == "PUT":
            r = actualizar_credito(cur, int(partes[1]), body)
        conn.close()
        return r if r else error("0404", f"Ruta no encontrada: {metodo} /{'/'.join(partes)}", 404)
    except Exception as e:
        return error("0500", str(e), 500)
