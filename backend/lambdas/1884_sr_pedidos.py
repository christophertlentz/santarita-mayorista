import json
import datetime
from decimal import Decimal
import pyodbc

# Lambda: 1884_sr_pedidos
# HU06 registrar pedido, HU07 seguimiento, HU10 estados
# Rutas: POST/GET /pedidos · GET /pedidos/{id}/detalle · PUT /pedidos/{id}/estado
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


# ---------- PEDIDOS (HU06, HU07, HU10) ----------
def insertar_pedido(cur, b):
    items = [{
        "idProducto": i.get("idProducto"), "presentacion": i.get("presentacion"),
        "unidades": i.get("unidades"), "cantidad": i.get("cantidad"),
        "precioUnitario": i.get("precioUnitario"),
    } for i in b.get("items", [])]
    if not items:
        return error("0400", "El pedido no tiene productos.")
    cur.execute("""SET NOCOUNT ON; DECLARE @id INT;
                   EXEC usp_InsertarPedido @id OUTPUT, ?, ?, ?, ?;
                   SELECT @id""",
                b.get("idUsuario"), b.get("tipoEntrega"), b.get("formaPago"), json.dumps(items))
    id_pedido = cur.fetchone()[0]
    if id_pedido == -1:
        return error("0409", "No hay stock suficiente para uno de los productos.")
    if id_pedido == -2:
        return error("0402", "La línea de crédito disponible no alcanza para este pedido.")
    if id_pedido is None or id_pedido < 0:
        return error("0500", "No se pudo registrar el pedido.")
    return respuesta({"id": id_pedido, "numero": "PED-" + str(id_pedido).zfill(4)})


def a_pedido(p):
    return {
        "id": p["IDPEDIDO"], "numero": p["NUMERO"], "clienteId": p["IDUSUARIO"],
        "nombreNegocio": p["NOMBRENEGOCIO"], "fecha": p["FECHA"], "tipoEntrega": p["TIPOENTREGA"],
        "formaPago": p["FORMAPAGO"], "total": p["TOTAL"], "estado": p["ESTADO"],
    }


def listar_pedidos(cur, query):
    id_usuario = int(query.get("idUsuario", 0) or 0)   # 0 = todos (despachador)
    cur.execute("exec usp_ListarPedidos ?", id_usuario)
    return respuesta([a_pedido(p) for p in filas(cur)])


def detalle_pedido(cur, id_pedido):
    cur.execute("exec usp_ListarDetallePedido ?", id_pedido)
    return respuesta([{
        "idProducto": d["IDPRODUCTO"], "nombre": d["NOMBRE"], "presentacion": d["PRESENTACION"],
        "unidades": d["UNIDADES"], "cantidad": d["CANTIDAD"],
        "precioUnitario": d["PRECIOUNITARIO"], "subtotal": d["SUBTOTAL"],
    } for d in filas(cur)])


ESTADOS = ["Pendiente", "Preparado", "En reparto", "Entregado"]


def actualizar_estado(cur, id_pedido, b):
    estado = b.get("estado")
    if estado not in ESTADOS:
        return error("0400", "Estado no válido.")
    cur.execute("exec usp_ActualizarEstadoPedido ?, ?, ?", id_pedido, estado, b.get("idUsuario"))
    return respuesta({"id": id_pedido, "estado": estado})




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
        if partes == ["pedidos"] and metodo == "POST":
            r = insertar_pedido(cur, body)
        elif partes == ["pedidos"] and metodo == "GET":
            r = listar_pedidos(cur, query)
        elif len(partes) == 3 and partes[0] == "pedidos" and partes[2] == "detalle" and metodo == "GET":
            r = detalle_pedido(cur, int(partes[1]))
        elif len(partes) == 3 and partes[0] == "pedidos" and partes[2] == "estado" and metodo == "PUT":
            r = actualizar_estado(cur, int(partes[1]), body)
        conn.close()
        return r if r else error("0404", f"Ruta no encontrada: {metodo} /{'/'.join(partes)}", 404)
    except Exception as e:
        return error("0500", str(e), 500)
