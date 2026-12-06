import json
import datetime
from decimal import Decimal
import pyodbc

# Lambda: 1884_sr_reportes
# HU12 reportes de ventas
# Rutas: GET /reportes?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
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


# ---------- REPORTES (HU12) ----------
def reportes(cur, query):
    hoy = datetime.date.today()
    desde = query.get("desde") or (hoy - datetime.timedelta(days=30)).isoformat()
    hasta = query.get("hasta") or hoy.isoformat()
    cur.execute("exec usp_ReporteResumen ?, ?", desde, hasta)
    r = filas(cur)[0]
    resumen = {"totalVendido": r["TOTALVENDIDO"], "pedidos": r["PEDIDOS"], "ticketPromedio": r["TICKETPROMEDIO"]}
    cur.execute("exec usp_ReporteTopProductos ?, ?", desde, hasta)
    top_productos = [{"nombre": p["NOMBRE"], "unidades": p["UNIDADESVENDIDAS"], "monto": p["MONTO"]} for p in filas(cur)]
    cur.execute("exec usp_ReporteTopClientes ?, ?", desde, hasta)
    top_clientes = [{"nombreNegocio": c["NOMBRENEGOCIO"], "pedidos": c["PEDIDOS"], "monto": c["MONTO"]} for c in filas(cur)]
    return respuesta({"desde": desde, "hasta": hasta, "resumen": resumen,
                      "topProductos": top_productos, "topClientes": top_clientes})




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
        if partes == ["reportes"] and metodo == "GET":
            r = reportes(cur, query)
        conn.close()
        return r if r else error("0404", f"Ruta no encontrada: {metodo} /{'/'.join(partes)}", 404)
    except Exception as e:
        return error("0500", str(e), 500)
