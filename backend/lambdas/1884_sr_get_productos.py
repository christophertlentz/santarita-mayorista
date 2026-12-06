import json
import pyodbc

# Lambda: 1884_sr_get_productos (HU03, HU04)
# Lista el catálogo de productos con sus presentaciones.
# Devuelve el mismo formato que usa el frontend: ResponseBase<Product[]>

CONEXION = ("Driver={ODBC Driver 18 for SQL Server};"
            "Server=dweb-1884.cfbjv0yi5fxa.us-east-1.rds.amazonaws.com;"
            "Database=DBSANTARITA;"
            "UID=admin;"
            "PWD=TU_CONTRASEÑA;"
            "TrustServerCertificate=yes;")


def lambda_handler(event, context):
    try:
        conn = pyodbc.connect(CONEXION)
        cursor = conn.cursor()

        # 1. Presentaciones de todos los productos, agrupadas por producto
        cursor.execute('exec usp_ListarPresentaciones')
        presentaciones = {}
        for r in cursor.fetchall():
            pres = {"tipo": r[2], "unidades": r[3], "precio": float(r[4])}
            if r[5] is not None and r[6] is not None:
                pres["desdeCantidad"] = r[5]
                pres["precioEscala"] = float(r[6])
            presentaciones.setdefault(r[1], []).append(pres)

        # 2. Productos
        cursor.execute('exec usp_ListarProductos')
        data = []
        for r in cursor.fetchall():
            data.append({
                "id": r[0],
                "nombre": r[1],
                "marca": r[2],
                "categoria": r[3],
                "stock": r[4],
                "stockMinimo": r[5],
                "imagen": r[6],
                "presentaciones": presentaciones.get(r[0], [])
            })

        conn.close()
        return {"isSuccess": True, "errorCode": "0000", "errorMessage": "", "data": data}

    except Exception as e:
        return {"isSuccess": False, "errorCode": "0500", "errorMessage": str(e), "data": []}
