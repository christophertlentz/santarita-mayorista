import json
import datetime
from decimal import Decimal
import pyodbc

# Lambda: 1884_sr_productos
# HU03 catálogo, HU04 detalle, HU08 mantenimiento, HU09 stock
# Rutas: GET/POST /productos · GET/PUT /productos/{id} · PUT /productos/{id}/stock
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


# ---------- CATÁLOGO (HU03, HU04, HU08, HU09) ----------
def leer_productos(cur):
    cur.execute("exec usp_ListarPresentaciones")
    pres = {}
    for p in filas(cur):
        item = {"tipo": p["TIPO"], "unidades": p["UNIDADES"], "precio": p["PRECIO"]}
        if p["DESDECANTIDAD"] is not None and p["PRECIOESCALA"] is not None:
            item["desdeCantidad"] = p["DESDECANTIDAD"]
            item["precioEscala"] = p["PRECIOESCALA"]
        pres.setdefault(p["IDPRODUCTO"], []).append(item)
    cur.execute("exec usp_ListarProductos")
    return [{
        "id": p["IDPRODUCTO"], "nombre": p["NOMBRE"], "marca": p["MARCA"], "categoria": p["CATEGORIA"],
        "stock": p["STOCK"], "stockMinimo": p["STOCKMINIMO"], "imagen": p["IMAGEN"],
        "presentaciones": pres.get(p["IDPRODUCTO"], []),
    } for p in filas(cur)]


def listar_productos(cur):
    return respuesta(leer_productos(cur))


def obtener_producto(cur, id_producto):
    producto = next((p for p in leer_productos(cur) if p["id"] == id_producto), None)
    if producto is None:
        return error("0404", "Producto no encontrado")
    return respuesta(producto)


def guardar_producto(cur, b, id_producto=0):
    cur.execute("""SET NOCOUNT ON; DECLARE @id INT = ?;
                   EXEC usp_GuardarProducto @id OUTPUT, ?, ?, ?, ?, ?, ?;
                   SELECT @id""",
                id_producto, b.get("nombre"), b.get("marca"), b.get("categoria"),
                b.get("stock", 0), b.get("stockMinimo", 0), json.dumps(b.get("presentaciones", [])))
    resultado = cur.fetchone()[0]
    if resultado == -1:
        return error("0409", "Ya existe un producto con ese nombre.")
    if resultado is None or resultado < 0:
        return error("0500", "No se pudo guardar el producto.")
    return obtener_producto(cur, resultado)


def actualizar_stock(cur, id_producto, b):
    stock = b.get("stock")
    if not isinstance(stock, int) or stock < 0:
        return error("0400", "El stock debe ser un número entero mayor o igual a 0.")
    cur.execute("exec usp_ActualizarStock ?, ?", id_producto, stock)
    return respuesta({"id": id_producto, "stock": stock})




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
        if partes == ["productos"] and metodo == "GET":
            r = listar_productos(cur)
        elif partes == ["productos"] and metodo == "POST":
            r = guardar_producto(cur, body)
        elif len(partes) == 2 and partes[0] == "productos" and metodo == "GET":
            r = obtener_producto(cur, int(partes[1]))
        elif len(partes) == 2 and partes[0] == "productos" and metodo == "PUT":
            r = guardar_producto(cur, body, int(partes[1]))
        elif len(partes) == 3 and partes[0] == "productos" and partes[2] == "stock" and metodo == "PUT":
            r = actualizar_stock(cur, int(partes[1]), body)
        conn.close()
        return r if r else error("0404", f"Ruta no encontrada: {metodo} /{'/'.join(partes)}", 404)
    except Exception as e:
        return error("0500", str(e), 500)
