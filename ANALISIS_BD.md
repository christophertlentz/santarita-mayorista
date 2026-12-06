# Análisis y Propuesta de Base de Datos (SQL Server / Amazon RDS)

**Proyecto:** Santa Rita Mayorista — Plataforma Web B2B (Distribuidora Santa Rita S.A.C.)  
**Base del análisis:** Maqueta final en Angular (`src/app/**`: modelos, servicios, guards, formularios reactivos y vistas)  
**Motor objetivo:** Microsoft SQL Server (Amazon RDS) conectado desde Backend en Python  

---

## 1. Resumen del análisis del frontend Angular

Tras revisar todos los módulos del proyecto Angular, se identificaron los siguientes flujos funcionales y artefactos que determinan el diseño de la base de datos:

| Módulo / Ruta | Archivos clave analizados | Entidades / Datos involucrados |
| :--- | :--- | :--- |
| **Autenticación y Registro** (`/registro`, `/login`) | `models/customer.ts`, `core/data/customers.mock.ts`, `core/services/auth.service.ts`, `core/guards/auth.guard.ts`, `pages/auth/register/*`, `pages/auth/login/*` | Usuarios, roles (`cliente`, `administrador`, `despachador`, `gerente`), clientes mayoristas (RUC/DNI, negocio, contacto, dirección, celular, correo, contraseña, aceptación de privacidad, línea de crédito y saldo de deuda). |
| **Catálogo y Detalle** (`/catalogo`, `/catalogo/:id`) | `models/product.ts`, `core/data/products.mock.ts`, `core/services/product.service.ts`, `pages/catalog/catalog/*`, `pages/catalog/product-detail/*` | Productos, marcas, categorías, stock en unidades, presentaciones de venta (unidad, paquete, caja, saco) y precios por volumen (escala). |
| **Mantenimiento Interno** (`/panel`, `/panel/productos`) | `pages/internal/panel/*`, `pages/internal/products/*` | CRUD de productos y presentaciones (`FormArray`), validaciones de unicidad de nombre y precios por escala. El panel anticipa futura gestión de stock (HU09) y gestión de pedidos por personal interno. |
| **Carrito y Pedidos** (`/carrito`, `/checkout`) | `models/order.ts`, `core/services/cart.service.ts`, `pages/orders/cart/*`, `pages/orders/checkout/*` | Cabecera de pedido (`Order`), líneas de detalle (`CartItem`), monto mínimo de pedido (`S/ 200.00`), tipo de entrega (`Reparto`, `Recojo en almacén`), forma de pago (`Contado`, `Crédito`), estados del pedido. |
| **Vistas Públicas y Contacto** (`/`, `/nosotros`, `/contacto`) | `pages/public/home/*`, `pages/public/about-us/*`, `pages/public/contact/*` | Formulario reactivo de consultas comerciales (negocio, contacto, correo, teléfono, asunto, mensaje), zonas/caseríos de reparto en Olmos, categorías destacadas y medios de pago aceptados (efectivo, transferencia, Yape, Plin) + comprobantes (Boleta/Factura). |
| **Contrato API** | `models/response-base.ts` | Estándar `ResponseBase<T>` (`isSuccess`, `errorCode`, `errorMessage`, `data`). |

---

## 2. Entidades y Tablas Propuestas (Normalización en 3FN)

Para evitar redundancia, anomalías de actualización y pérdida de trazabilidad histórica, se propone dividir el modelo en **10 tablas núcleo (obligatorias para el MVP)** y **4 tablas complementarias (altamente recomendadas para auditoría, HU09 y operación real)**.

### 2.1. Tablas Núcleo (MVP)

1. **`Roles`** — Catálogo de perfiles de acceso del sistema.
2. **`Usuarios`** — Credenciales, identidad y datos de acceso para **todo** usuario (clientes y personal interno).
3. **`Clientes`** — Perfil comercial B2B (extensión 1:1 de `Usuarios` solo para el rol `cliente`).
4. **`Categorias`** — Catálogo normalizado de categorías de productos.
5. **`Marcas`** — Catálogo normalizado de marcas comerciales.
6. **`Productos`** — Maestro de productos y stock disponible en unidades base.
7. **`PresentacionesProducto`** — Presentaciones de venta por producto y su regla de precio por volumen.
8. **`Pedidos`** — Cabecera de órdenes mayoristas.
9. **`DetallePedido`** — Líneas de cada pedido con *snapshot* de precios y presentaciones.
10. **`ConsultasContacto`** — Mensajes enviados desde el formulario público `/contacto`.

### 2.2. Tablas Complementarias Recomendadas

11. **`ZonasReparto`** — Caseríos y sectores atendidos en Olmos (Casco Urbano, Insculás, Corral de Arena, El Virrey, Querpón, Calera Santa Isabel).
12. **`MovimientosStock`** — Kardex / auditoría de entradas, salidas por pedido y ajustes manuales (clave para HU09).
13. **`MovimientosCredito`** — Historial de cargos (pedidos a crédito) y abonos/pagos para respaldar `saldo_deuda`.
14. **`HistorialEstadoPedido`** — Trazabilidad de cambios de estado del pedido (`Pendiente` → `Preparado` → `En reparto` → `Entregado` / `Cancelado`) y usuario responsable.

*(Opcional: `ParametrosSistema` para almacenar configuraciones como `MONTO_MINIMO_PEDIDO = 200.00` sin quemarlas en código ni en constraints rígidos).*

---

## 3. Detalle de Tablas, Columnas y Tipos de Datos para SQL Server

> **Convenciones recomendadas para SQL Server (RDS):**
> - Usar `NVARCHAR` para textos en español (soporta tildes y `ñ`) y `VARCHAR` para códigos alfanuméricos/numéricos puros (RUC, DNI, teléfono, número de pedido).
> - Usar `DECIMAL(10,2)` / `DECIMAL(12,2)` para importes monetarios (evitar `FLOAT` por errores de redondeo y `MONEY` por limitaciones de precisión en cálculos).
> - Usar `DATETIME2(0)` con `SYSUTCDATETIME()` en lugar del tipo obsoleto `DATETIME`.
> - Usar `BIT` para valores booleanos (`0` / `1`).

---

### Tabla 1: `Roles`
Normaliza el campo `rol` (`'cliente' | 'administrador' | 'despachador' | 'gerente'`) definido en `Customer` y usado en `authGuard` (`app.routes.ts`).

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `rol_id` | Recomendado (PK) | `TINYINT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador único del rol. |
| `codigo` | Frontend (`Customer.rol`) | `VARCHAR(30)` | `NOT NULL, UNIQUE` | `'cliente'`, `'administrador'`, `'despachador'`, `'gerente'`. |
| `nombre` | Recomendado | `NVARCHAR(50)` | `NOT NULL` | Nombre legible (ej. `'Administrador'`). |
| `descripcion` | Recomendado | `NVARCHAR(200)` | `NULL` | Descripción de permisos del rol. |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Permite deshabilitar un rol sin eliminarlo. |

---

### Tabla 2: `Usuarios`
Centraliza la autenticación y datos comunes tanto del **personal interno** (`administrador`, `despachador`, `gerente`) como de los **clientes**. Resuelve el problema actual del frontend donde el personal interno aparece modelado como `Customer`.

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `usuario_id` | Frontend (`Customer.id`) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador único de usuario. |
| `rol_id` | Frontend (`Customer.rol`) | `TINYINT` | `NOT NULL, FK -> Roles(rol_id)` | Rol asignado al usuario. |
| `tipo_documento` | Frontend (`Customer.tipoDocumento`) | `VARCHAR(10)` | `NOT NULL, CHECK (tipo_documento IN ('RUC','DNI'))` | Tipo de documento de identidad/tributario. |
| `numero_documento` | Frontend (`Customer.numeroDocumento`) | `VARCHAR(11)` | `NOT NULL, UNIQUE` | 8 dígitos (DNI) u 11 dígitos (RUC). Validado como único en `AuthService.register`. |
| `nombre_contacto` | Frontend (`Customer.nombreContacto`) | `NVARCHAR(120)` | `NOT NULL` | Nombre completo de la persona o titular. |
| `telefono` | Frontend (`Customer.telefono`) | `VARCHAR(15)` | `NOT NULL` | Celular (9 dígitos en Perú, patrón `^9\d{8}$`). |
| `correo` | Frontend (`Customer.correo`) | `NVARCHAR(150)` | `NOT NULL, UNIQUE` | Correo de acceso (guardar normalizado en minúsculas). |
| `password_hash` | Frontend (`Account.password` / `RegisterData.password`) | `NVARCHAR(255)` | `NOT NULL` | Hash seguro (bcrypt/Argon2). **Nunca** texto plano. |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Baja lógica / bloqueo de cuenta. |
| `ultimo_acceso` | Recomendado | `DATETIME2(0)` | `NULL` | Fecha/hora del último login exitoso. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de registro de la cuenta. |
| `fecha_actualizacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NULL` | Última modificación del registro. |

---

### Tabla 3: `Clientes`
Almacena los datos comerciales exclusivos de los clientes mayoristas (`rol = 'cliente'`). Se vincula 1:1 con `Usuarios`.

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `cliente_id` | Frontend (`Order.clienteId`) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador único del cliente mayorista. |
| `usuario_id` | Recomendado (FK 1:1) | `INT` | `NOT NULL, UNIQUE, FK -> Usuarios(usuario_id)` | Relación 1:1 con la cuenta de acceso en `Usuarios`. |
| `nombre_negocio` | Frontend (`Customer.nombreNegocio`) | `NVARCHAR(150)` | `NOT NULL` | Nombre comercial de la bodega o minimarket. |
| `direccion` | Frontend (`Customer.direccion`) | `NVARCHAR(250)` | `NOT NULL` | Dirección principal de entrega del negocio. |
| `zona_id` | Recomendado (FK) | `INT` | `NULL, FK -> ZonasReparto(zona_id)` | Caserío o sector de Olmos para planificar rutas de reparto. |
| `linea_credito` | Frontend (`Customer.lineaCredito`) | `DECIMAL(12,2)` | `NOT NULL DEFAULT 0.00, CHECK (linea_credito >= 0)` | Tope de crédito autorizado en soles (`0` si no tiene). |
| `saldo_deuda` | Frontend (`Customer.saldoDeuda`) | `DECIMAL(12,2)` | `NOT NULL DEFAULT 0.00, CHECK (saldo_deuda >= 0)` | Deuda vigente acumulada en soles. |
| `acepta_privacidad` | Frontend (`Register` form `aceptaPrivacidad`) | `BIT` | `NOT NULL DEFAULT 1` | Constancia de aceptación del aviso de privacidad (Ley 29733). |
| `fecha_aceptacion_privacidad` | Recomendado (Legal) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Marca temporal del consentimiento de datos. |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Estado comercial del cliente. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de alta comercial. |
| `fecha_actualizacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NULL` | Fecha de última actualización. |

---

### Tabla 4: `Categorias`
Normaliza `Product.categoria` (usado en catálogo, mantenimiento de productos y tarjetas destacadas de `Home`).

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `categoria_id` | Recomendado (PK) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador de la categoría. |
| `nombre` | Frontend (`Product.categoria`) | `NVARCHAR(80)` | `NOT NULL, UNIQUE` | Ej.: `'Abarrotes'`, `'Bebidas'`, `'Lácteos y conservas'`, `'Limpieza'`, `'Cuidado personal'`, `'Golosinas'`. |
| `descripcion` | Frontend (`Home.categorias`) | `NVARCHAR(250)` | `NULL` | Descripción corta para portada/catálogo. |
| `icono` | Frontend (`Home.categorias`) | `VARCHAR(50)` | `NULL` | Clase de Bootstrap Icon (ej. `'bi-basket2-fill'`). |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Permite ocultar categorías sin borrar historial. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de creación. |
| `fecha_actualizacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NULL` | Fecha de última edición. |

---

### Tabla 5: `Marcas`
Normaliza `Product.marca` para evitar duplicados por escritura inconsistente (ej. `'Blanco Total'` vs `'blanco total'`).

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `marca_id` | Recomendado (PK) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador de la marca. |
| `nombre` | Frontend (`Product.marca`) | `NVARCHAR(80)` | `NOT NULL, UNIQUE` | Ej.: `'Valle Norte'`, `'Blanco Total'`, `'Oro del Campo'`. |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Estado de la marca. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de creación. |

---

### Tabla 6: `Productos`
Mapea la interfaz `Product` y el formulario de `pages/internal/products`.

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `producto_id` | Frontend (`Product.id`) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador único del producto. |
| `sku` | Recomendado | `VARCHAR(30)` | `NULL, UNIQUE` | Código interno o código de barras (opcional al inicio). |
| `nombre` | Frontend (`Product.nombre`) | `NVARCHAR(150)` | `NOT NULL, UNIQUE` | Nombre del producto (mín. 3 caracteres; único según `ProductService.nombreRepetido`). |
| `marca_id` | Frontend (`Product.marca`) | `INT` | `NOT NULL, FK -> Marcas(marca_id)` | Marca del producto. |
| `categoria_id` | Frontend (`Product.categoria`) | `INT` | `NOT NULL, FK -> Categorias(categoria_id)` | Categoría del producto. |
| `descripcion` | Recomendado | `NVARCHAR(500)` | `NULL` | Descripción detallada para la ficha del producto. |
| `stock_unidades` | Frontend (`Product.stock`) | `INT` | `NOT NULL DEFAULT 0, CHECK (stock_unidades >= 0)` | Stock disponible **expresado en unidades base**. |
| `stock_minimo` | Recomendado (HU09) | `INT` | `NOT NULL DEFAULT 0, CHECK (stock_minimo >= 0)` | Umbral para alertas de reposición en panel interno. |
| `imagen_url` | Frontend (`Product.imagen?`) | `NVARCHAR(500)` | `NULL` | URL de la imagen (S3 / CDN / ruta estática). |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Baja lógica para retirar del catálogo sin romper pedidos históricos. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de registro. |
| `fecha_actualizacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NULL` | Última modificación. |
| `usuario_actualizacion_id` | Recomendado (Auditoría) | `INT` | `NULL, FK -> Usuarios(usuario_id)` | Administrador que creó o modificó el producto. |

---

### Tabla 7: `PresentacionesProducto`
Mapea el arreglo `Product.presentaciones` (`Presentation[]`).

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `presentacion_id` | **Recomendado crítico (PK)** | `INT IDENTITY(1,1)` | `PRIMARY KEY` | ID único faltante hoy en `Presentation`. Necesario para FK en `DetallePedido`. |
| `producto_id` | Relación padre | `INT` | `NOT NULL, FK -> Productos(producto_id)` | Producto al que pertenece la presentación. |
| `tipo` | Frontend (`Presentation.tipo`) | `NVARCHAR(60)` | `NOT NULL` | Ej.: `'Unidad'`, `'Paquete x 6'`, `'Caja x 12'`, `'Saco x 10'`. |
| `unidades_equivalentes` | Frontend (`Presentation.unidades`) | `INT` | `NOT NULL, CHECK (unidades_equivalentes >= 1)` | Cuántas unidades base descuenta del stock (ej. `1`, `12`, `48`). |
| `precio` | Frontend (`Presentation.precio`) | `DECIMAL(10,2)` | `NOT NULL, CHECK (precio > 0)` | Precio normal de la presentación en soles (`S/`). |
| `desde_cantidad` | Frontend (`Presentation.desdeCantidad?`) | `INT` | `NULL, CHECK (desde_cantidad >= 2)` | Cantidad mínima de presentaciones para activar precio por volumen. |
| `precio_escala` | Frontend (`Presentation.precioEscala?`) | `DECIMAL(10,2)` | `NULL, CHECK (precio_escala > 0)` | Precio unitario por volumen en soles (`S/`). |
| `es_predeterminada` | Recomendado | `BIT` | `NOT NULL DEFAULT 0` | Marca la presentación principal a mostrar en tarjetas del catálogo (evita depender de `presentaciones[0]`). |
| `orden` | Recomendado | `TINYINT` | `NOT NULL DEFAULT 1` | Orden de visualización en el detalle del producto. |
| `activo` | Recomendado | `BIT` | `NOT NULL DEFAULT 1` | Baja lógica (si se quita en el formulario, no se elimina físicamente si tiene pedidos). |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de creación. |
| `fecha_actualizacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NULL` | Fecha de actualización. |

**Restricciones de integridad a nivel de tabla (SQL Server):**
- `CONSTRAINT UQ_Presentacion_Producto_Tipo UNIQUE (producto_id, tipo)`
- `CONSTRAINT CK_Presentacion_Escala CHECK ((desde_cantidad IS NULL AND precio_escala IS NULL) OR (desde_cantidad IS NOT NULL AND precio_escala IS NOT NULL AND precio_escala < precio))` — replica exactamente el validador `escalaValida` de `products.ts`.

---

### Tabla 8: `Pedidos`
Mapea la interfaz `Order` (`models/order.ts`) y los requisitos del proceso de checkout y despacho.

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `pedido_id` | Frontend (`Order.id`) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador interno del pedido. |
| `numero_pedido` | Frontend (`Order.numero`) | `VARCHAR(20)` | `NOT NULL, UNIQUE` | Código visible correlativo, ej. `'PED-0001'`. |
| `cliente_id` | Frontend (`Order.clienteId`) | `INT` | `NOT NULL, FK -> Clientes(cliente_id)` | Cliente mayorista que realizó el pedido. |
| `fecha_pedido` | Frontend (`Order.fecha`) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha y hora de emisión del pedido. |
| `tipo_entrega` | Frontend (`Order.tipoEntrega`) | `NVARCHAR(30)` | `NOT NULL, CHECK (tipo_entrega IN (N'Reparto', N'Recojo en almacén'))` | Modalidad de entrega. |
| `direccion_entrega_snapshot` | Recomendado (Snapshot) | `NVARCHAR(250)` | `NULL` | Copia de la dirección al momento del pedido (`NULL` si es recojo en almacén). Evita alterar pedidos antiguos si el cliente cambia de dirección. |
| `zona_id` | Recomendado (FK) | `INT` | `NULL, FK -> ZonasReparto(zona_id)` | Zona/caserío de destino para agrupar rutas de reparto. |
| `forma_pago` | Frontend (`Order.formaPago`) | `NVARCHAR(20)` | `NOT NULL, CHECK (forma_pago IN (N'Contado', N'Crédito'))` | Condición comercial de pago. |
| `metodo_pago` | Frontend (`contact.html` FAQ) | `NVARCHAR(30)` | `NULL, CHECK (metodo_pago IN (N'Efectivo', N'Transferencia', N'Yape', N'Plin', N'Línea de crédito'))` | Medio de pago específico elegido por el cliente. |
| `tipo_comprobante` | Frontend (`home.html`, `contact.html`) | `VARCHAR(15)` | `NOT NULL DEFAULT 'Boleta', CHECK (tipo_comprobante IN ('Boleta', 'Factura'))` | Comprobante electrónico solicitado (Factura requiere RUC). |
| `estado` | Frontend (`Order.estado`) | `NVARCHAR(20)` | `NOT NULL DEFAULT N'Pendiente', CHECK (estado IN (N'Pendiente', N'Preparado', N'En reparto', N'Entregado', N'Cancelado'))` | Ciclo de vida del pedido (se agrega `'Cancelado'`). |
| `subtotal_lista` | Recomendado | `DECIMAL(12,2)` | `NOT NULL DEFAULT 0.00` | Suma a precio normal antes de descuentos por volumen. |
| `descuento_volumen` | Recomendado (`product-detail.ts` `ahorro`) | `DECIMAL(12,2)` | `NOT NULL DEFAULT 0.00` | Total ahorrado por precios de escala. |
| `total` | Frontend (`Order.total`) | `DECIMAL(12,2)` | `NOT NULL, CHECK (total > 0)` | Monto final a pagar en soles (el mínimo `S/ 200` se valida en backend según parámetro vigente). |
| `observaciones` | Recomendado | `NVARCHAR(500)` | `NULL` | Referencias de entrega o notas del cliente/despachador. |
| `despachador_id` | Recomendado (Rol `despachador`) | `INT` | `NULL, FK -> Usuarios(usuario_id)` | Personal interno asignado a la preparación/reparto. |
| `fecha_entrega_estimada` | Recomendado | `DATE` | `NULL` | Fecha programada de despacho. |
| `fecha_entrega_real` | Recomendado | `DATETIME2(0)` | `NULL` | Fecha/hora real en que pasó a `'Entregado'`. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Timestamp de inserción. |
| `fecha_actualizacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NULL` | Última actualización de estado o datos. |

---

### Tabla 9: `DetallePedido`
Mapea cada elemento `CartItem` dentro de `Order.items`. Incluye columnas *snapshot* obligatorias para que los cambios futuros de precio, nombre o equivalencia en el catálogo no alteren pedidos ya facturados.

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `detalle_id` | Recomendado (PK) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador de la línea de detalle. |
| `pedido_id` | Relación padre | `INT` | `NOT NULL, FK -> Pedidos(pedido_id)` | Pedido al que pertenece la línea. |
| `producto_id` | Frontend (`CartItem.producto.id`) | `INT` | `NOT NULL, FK -> Productos(producto_id)` | Referencia al producto para reportes y trazabilidad. |
| `presentacion_id` | Frontend (`CartItem.presentacion`) | `INT` | `NOT NULL, FK -> PresentacionesProducto(presentacion_id)` | Referencia a la presentación adquirida. |
| `nombre_producto_snapshot` | Recomendado (Snapshot) | `NVARCHAR(150)` | `NOT NULL` | Nombre del producto al momento de la compra. |
| `tipo_presentacion_snapshot` | Recomendado (Snapshot) | `NVARCHAR(60)` | `NOT NULL` | Tipo de presentación al momento de la compra (ej. `'Caja x 12'`). |
| `unidades_equivalentes_snapshot` | Recomendado (Snapshot) | `INT` | `NOT NULL, CHECK (unidades_equivalentes_snapshot >= 1)` | Unidades por presentación usadas para descontar/reponer stock. |
| `cantidad` | Frontend (`CartItem.cantidad`) | `INT` | `NOT NULL, CHECK (cantidad >= 1)` | Cantidad de presentaciones compradas. |
| `precio_normal_unitario` | Recomendado | `DECIMAL(10,2)` | `NOT NULL, CHECK (precio_normal_unitario > 0)` | Precio normal vigente al comprar (para calcular ahorro). |
| `precio_unitario_aplicado` | Frontend (`CartItem.precioUnitario`) | `DECIMAL(10,2)` | `NOT NULL, CHECK (precio_unitario_aplicado > 0)` | Precio final aplicado (normal o escala). |
| `aplico_escala` | Recomendado | `BIT` | `NOT NULL DEFAULT 0` | Indica si aplicó descuento por volumen. |
| `subtotal` | Frontend (`CartItem.subtotal`) | `DECIMAL(12,2)` | `NOT NULL, CHECK (subtotal > 0)` | `cantidad * precio_unitario_aplicado` (puede definirse como columna calculada `PERSISTED`). |

**Restricción sugerida:** `CONSTRAINT UQ_DetallePedido_Pedido_Presentacion UNIQUE (pedido_id, presentacion_id)` (evita líneas duplicadas de la misma presentación en un mismo pedido, igual que `CartService.agregar`).

---

### Tabla 10: `ConsultasContacto`
Persiste los mensajes enviados desde el formulario reactivo de `/contacto` (`pages/public/contact/contact.ts`).

| Columna | Origen | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `consulta_id` | Recomendado (PK) | `INT IDENTITY(1,1)` | `PRIMARY KEY` | Identificador de la consulta. |
| `cliente_id` | Recomendado (FK opcional) | `INT` | `NULL, FK -> Clientes(cliente_id)` | Se vincula si el remitente ya está autenticado o coincide con un cliente registrado. |
| `nombre_negocio` | Frontend (`contact.ts` `nombreNegocio`) | `NVARCHAR(150)` | `NOT NULL` | Nombre de la bodega/negocio (mín. 3 caracteres). |
| `nombre_contacto` | Frontend (`contact.ts` `nombreContacto`) | `NVARCHAR(120)` | `NOT NULL` | Nombre del titular o contacto (mín. 3 caracteres). |
| `correo` | Frontend (`contact.ts` `correo`) | `NVARCHAR(150)` | `NOT NULL` | Correo electrónico de contacto. |
| `telefono` | Frontend (`contact.ts` `telefono`) | `VARCHAR(15)` | `NOT NULL` | Celular/WhatsApp (9 dígitos iniciando en 9). |
| `asunto` | Frontend (`contact.ts` `asunto`) | `NVARCHAR(120)` | `NOT NULL` | Motivo seleccionado de la lista predefinida. |
| `mensaje` | Frontend (`contact.ts` `mensaje`) | `NVARCHAR(600)` | `NOT NULL` | Detalle de la consulta (validado entre 10 y 600 caracteres). |
| `estado` | Recomendado | `NVARCHAR(20)` | `NOT NULL DEFAULT N'Nuevo', CHECK (estado IN (N'Nuevo', N'En atención', N'Respondido', N'Cerrado'))` | Seguimiento interno de la consulta. |
| `atendido_por_id` | Recomendado (FK) | `INT` | `NULL, FK -> Usuarios(usuario_id)` | Personal que atendió la consulta. |
| `fecha_creacion` | Recomendado (Auditoría) | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha de recepción del mensaje. |
| `fecha_respuesta` | Recomendado | `DATETIME2(0)` | `NULL` | Fecha en que fue atendido/respondido. |

---

### Tablas Complementarias Recomendadas

#### Tabla 11: `ZonasReparto` (cobertura Olmos y caseríos — `about-us.ts`)
| Columna | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `zona_id` | `INT IDENTITY(1,1)` | `PRIMARY KEY` | ID de la zona/caserío. |
| `nombre` | `NVARCHAR(100)` | `NOT NULL, UNIQUE` | Ej.: `'Olmos (Casco Urbano)'`, `'Insculás'`, `'Corral de Arena'`, `'El Virrey'`, `'Querpón'`, `'Calera Santa Isabel'`. |
| `sector_descripcion` | `NVARCHAR(150)` | `NULL` | Ej.: `'Eje Panamericana Norte'`, `'Sector Valle Viejo'`. |
| `dias_despacho` | `NVARCHAR(100)` | `NULL` | Ej.: `'Diario (24h)'`, `'Martes y Viernes'`. |
| `activo` | `BIT` | `NOT NULL DEFAULT 1` | Si la ruta está activa. |

#### Tabla 12: `MovimientosStock` (Kardex — soporte a HU09 y trazabilidad de inventario)
| Columna | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `movimiento_id` | `BIGINT IDENTITY(1,1)` | `PRIMARY KEY` | ID del movimiento de inventario. |
| `producto_id` | `INT` | `NOT NULL, FK -> Productos(producto_id)` | Producto afectado. |
| `tipo_movimiento` | `VARCHAR(20)` | `NOT NULL, CHECK (tipo_movimiento IN ('INGRESO','SALIDA_PEDIDO','DEVOLUCION','AJUSTE_MANUAL'))` | Naturaleza del movimiento. |
| `cantidad_unidades` | `INT` | `NOT NULL` | Unidades base sumadas (`+`) o restadas (`-`). |
| `stock_anterior` | `INT` | `NOT NULL` | Stock antes del movimiento. |
| `stock_nuevo` | `INT` | `NOT NULL` | Stock resultante después del movimiento. |
| `pedido_id` | `INT` | `NULL, FK -> Pedidos(pedido_id)` | Pedido origen (cuando aplica). |
| `usuario_id` | `INT` | `NOT NULL, FK -> Usuarios(usuario_id)` | Usuario que ejecutó o desencadenó el movimiento. |
| `motivo` | `NVARCHAR(250)` | `NULL` | Observación (ej. `'Reposición proveedor'`, `'Cancelación PED-0012'`). |
| `fecha_movimiento` | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha exacta del movimiento. |

#### Tabla 13: `MovimientosCredito` (Respaldo auditable de `Clientes.saldo_deuda`)
| Columna | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `movimiento_credito_id` | `BIGINT IDENTITY(1,1)` | `PRIMARY KEY` | ID del movimiento de cuenta corriente. |
| `cliente_id` | `INT` | `NOT NULL, FK -> Clientes(cliente_id)` | Cliente mayorista. |
| `pedido_id` | `INT` | `NULL, FK -> Pedidos(pedido_id)` | Pedido asociado (si es cargo o reversión). |
| `tipo_movimiento` | `VARCHAR(20)` | `NOT NULL, CHECK (tipo_movimiento IN ('CARGO_PEDIDO','ABONO_PAGO','AJUSTE','REVERSION'))` | Tipo de operación financiera. |
| `monto` | `DECIMAL(12,2)` | `NOT NULL, CHECK (monto > 0)` | Monto de la operación en soles. |
| `saldo_anterior` | `DECIMAL(12,2)` | `NOT NULL` | Deuda antes del movimiento. |
| `saldo_nuevo` | `DECIMAL(12,2)` | `NOT NULL` | Deuda resultante después del movimiento. |
| `usuario_registro_id` | `INT` | `NOT NULL, FK -> Usuarios(usuario_id)` | Usuario que registró el cargo/abono. |
| `observacion` | `NVARCHAR(250)` | `NULL` | Número de operación bancaria / referencia de pago. |
| `fecha_movimiento` | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Timestamp del movimiento. |

#### Tabla 14: `HistorialEstadoPedido` (Auditoría de despacho)
| Columna | Tipo SQL Server | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `historial_id` | `BIGINT IDENTITY(1,1)` | `PRIMARY KEY` | ID del cambio de estado. |
| `pedido_id` | `INT` | `NOT NULL, FK -> Pedidos(pedido_id)` | Pedido auditado. |
| `estado_anterior` | `NVARCHAR(20)` | `NULL` | Estado previo (`NULL` al crearse). |
| `estado_nuevo` | `NVARCHAR(20)` | `NOT NULL` | Nuevo estado asignado. |
| `usuario_id` | `INT` | `NOT NULL, FK -> Usuarios(usuario_id)` | Quién realizó el cambio (cliente, despachador, admin). |
| `comentario` | `NVARCHAR(250)` | `NULL` | Motivo o incidencia (ej. motivo de cancelación). |
| `fecha_cambio` | `DATETIME2(0)` | `NOT NULL DEFAULT SYSUTCDATETIME()` | Fecha y hora del cambio. |

---

## 4. Relaciones entre Tablas y Diagrama Entidad-Relación (ER)

### Resumen de cardinalidades

| Relación | Cardinalidad | Detalle |
| :--- | :---: | :--- |
| `Roles` → `Usuarios` | **1 : N** | Un rol pertenece a muchos usuarios; cada usuario tiene un único rol. |
| `Usuarios` → `Clientes` | **1 : 0..1** | Solo los usuarios con rol `cliente` tienen ficha comercial en `Clientes`. El personal interno (`administrador`, `despachador`, `gerente`) existe únicamente en `Usuarios`. |
| `ZonasReparto` → `Clientes` | **1 : N** | Una zona/caserío agrupa muchos clientes; un cliente pertenece a una zona (opcional). |
| `Categorias` → `Productos` | **1 : N** | Una categoría contiene muchos productos; un producto pertenece a una categoría. |
| `Marcas` → `Productos` | **1 : N** | Una marca tiene muchos productos; un producto tiene una marca. |
| `Productos` → `PresentacionesProducto` | **1 : N** | Un producto tiene al menos 1 presentación de venta (ej. Unidad y Caja x 12). |
| `Clientes` → `Pedidos` | **1 : N** | Un cliente realiza muchos pedidos; cada pedido pertenece a un cliente. |
| `Usuarios` (despachador) → `Pedidos` | **1 : N** | Un despachador atiende muchos pedidos; un pedido puede tener un despachador asignado (`NULL` mientras está `Pendiente`). |
| `Pedidos` ↔ `PresentacionesProducto` | **N : M** (vía `DetallePedido`) | Un pedido incluye múltiples presentaciones de productos y una presentación aparece en múltiples pedidos. `DetallePedido` materializa esta relación como dos relaciones **1 : N**. |
| `Clientes` → `ConsultasContacto` | **1 : N** (opcional) | Un cliente puede enviar varias consultas; también se permiten consultas de visitantes anónimos (`cliente_id = NULL`). |
| `Productos` → `MovimientosStock` | **1 : N** | Cada cambio en `stock_unidades` deja registro en el kardex. |
| `Clientes` → `MovimientosCredito` | **1 : N** | Cada compra a crédito o abono actualiza y audita `saldo_deuda`. |
| `Pedidos` → `HistorialEstadoPedido` | **1 : N** | Cada transición de estado del pedido queda registrada cronológicamente. |

### Diagrama ER (Mermaid)

```mermaid
erDiagram
    Roles ||--o{ Usuarios : "asigna"
    Usuarios ||--o| Clientes : "extiende (solo clientes)"
    ZonasReparto ||--o{ Clientes : "ubica"
    ZonasReparto ||--o{ Pedidos : "enruta"

    Categorias ||--o{ Productos : "clasifica"
    Marcas ||--o{ Productos : "identifica"
    Productos ||--|{ PresentacionesProducto : "ofrece"

    Clientes ||--o{ Pedidos : "realiza"
    Usuarios ||--o{ Pedidos : "despacha (despachador_id)"
    Pedidos ||--|{ DetallePedido : "contiene"
    Productos ||--o{ DetallePedido : "referencia"
    PresentacionesProducto ||--o{ DetallePedido : "detalla"

    Clientes ||--o{ ConsultasContacto : "envia (opcional)"
    Usuarios ||--o{ ConsultasContacto : "atiende"

    Productos ||--o{ MovimientosStock : "registra"
    Pedidos ||--o{ MovimientosStock : "origina (opcional)"
    Usuarios ||--o{ MovimientosStock : "ejecuta"

    Clientes ||--o{ MovimientosCredito : "acumula"
    Pedidos ||--o{ MovimientosCredito : "genera (opcional)"

    Pedidos ||--o{ HistorialEstadoPedido : "audita"
    Usuarios ||--o{ HistorialEstadoPedido : "cambia_estado"
```

---

## 5. Advertencias, Inconsistencias y Datos Faltantes Detectados en el Frontend

Al revisar línea por línea el código Angular, se encontraron varios puntos críticos que debes resolver (ya sea en el diseño del backend/BD o ajustando el frontend cuando conectes la API) para evitar errores de integridad y problemas de negocio:

### 5.1. Problemas de modelado y normalización

1. **Mezcla de Clientes y Empleados en `Customer` (`models/customer.ts` y `customers.mock.ts`):**
   - Actualmente los roles `administrador`, `despachador` y `gerente` se almacenan usando la interfaz `Customer`, rellenando con datos artificiales `nombreNegocio: 'Distribuidora Santa Rita'`, `lineaCredito: 0` y `saldoDeuda: 0`.
   - **Recomendación:** En BD usa las tablas separadas `Usuarios` y `Clientes`. En la API Python, al hacer `login`, puedes devolver un DTO compatible con Angular (con `cliente` opcional o manteniendo los campos para no romper el frontend bruscamente).

2. **`Presentation` carece de `id` (`models/product.ts`):**
   - Hoy `CartService.agregar()` identifica presentaciones por el texto `presentacion.tipo` (`i.producto.id === producto.id && i.presentacion.tipo === presentacion.tipo`).
   - Si el administrador cambia `"Caja x 12"` por `"Caja x12"`, las referencias por texto se rompen.
   - **Recomendación:** Agregar `presentacion_id` en BD y exponer `id: number` en la interfaz `Presentation` del frontend.

3. **Categoría y Marca ingresadas como texto libre (`pages/internal/products/products.html`):**
   - El formulario usa `<input>` libre (con `<datalist>` para categoría). Si se guarda como texto sin normalizar, pronto habrá `"Abarrotes"`, `"abarrotes"` y `"Abarrote"`.
   - **Recomendación:** Normalizar en tablas `Categorias` y `Marcas`. Si deseas mantener la comodidad de crear una categoría/marca nueva desde el mismo formulario, el backend puede hacer un *get-or-create* normalizando mayúsculas/espacios o exponer un catálogo administrable.

4. **Falta de borrado lógico (`activo`) en Productos y Presentaciones:**
   - En `products.ts` existe `quitarPresentacion(i)` y no existe botón para desactivar productos. En SQL Server, una vez que un producto o presentación aparezca en `DetallePedido`, intentar hacer un `DELETE` físico fallará por integridad referencial (`FK`).
   - **Recomendación:** Implementar borrado lógico (`activo = 0`) tanto en `Productos` como en `PresentacionesProducto`.

5. **Dependencia del orden del arreglo `presentaciones[0]`:**
   - En `catalog.ts` (línea 68) y `catalog.html` (líneas 94-95) se asume que `p.presentaciones[0]` siempre existe y es la presentación principal. SQL Server **no garantiza** el orden de filas si no hay `ORDER BY`.
   - **Recomendación:** Usar `es_predeterminada` / `orden` en `PresentacionesProducto` y ordenar explícitamente en el `SELECT` (`ORDER BY es_predeterminada DESC, orden ASC, presentacion_id ASC`).

---

### 5.2. Datos faltantes e inconsistencias en el flujo de Pedidos y Checkout

6. **El componente `Checkout` está incompleto frente a la interfaz `Order` (`pages/orders/checkout/*`):**
   - La interfaz `Order` (`models/order.ts`) exige `tipoEntrega` (`'Reparto' | 'Recojo en almacén'`) y `formaPago` (`'Contado' | 'Crédito'`), pero `checkout.html` actualmente solo muestra el resumen y un botón *"Confirmar Pedido"* con un `alert()`.
   - **Falta capturar en el formulario de Checkout:**
     - Selección de `tipoEntrega` (`Reparto` o `Recojo en almacén`).
     - Dirección de entrega / zona (precargada del perfil del cliente si elige `Reparto`).
     - Selección de `formaPago` (`Contado` o `Crédito` — habilitando `Crédito` solo si `lineaCredito - saldoDeuda >= total`).
     - Selección de `metodoPago` (`Efectivo`, `Transferencia`, `Yape`, `Plin` — mencionados en el FAQ de `contact.html`).
     - Selección de `tipoComprobante` (`Boleta` o `Factura` — mencionados en `home.html` y `contact.html`; recordar que `Factura` solo aplica si el cliente tiene `RUC`).
     - Observaciones opcionales de entrega.
   - Además, al confirmar el pedido en `checkout.ts`, actualmente **no se llama a `cartService.vaciar()`**.

7. **Falta el estado `'Cancelado'` en `Order.estado`:**
   - El tipo en `models/order.ts` solo contempla `'Pendiente' | 'Preparado' | 'En reparto' | 'Entregado'`.
   - **Recomendación:** Agregar `'Cancelado'` en la BD y en el frontend para manejar anulaciones de pedidos (con reposición automática de stock en `MovimientosStock` y reversión en `MovimientosCredito` si fue a crédito).

8. **Desfase entre formas de pago del modelo y de la vista pública:**
   - `Order.formaPago` solo distingue `'Contado' | 'Crédito'`, mientras que `contact.html` promete pago contra entrega en efectivo, transferencias bancarias (BCP, BBVA, Banco de la Nación), Yape y Plin.
   - **Recomendación:** Mantener `forma_pago` para la condición comercial (`Contado`/`Crédito`) y agregar `metodo_pago` para el canal de pago concreto.

---

### 5.3. Seguridad, integridad transaccional y validaciones

9. **Nunca confiar en precios, totales ni stock enviados desde Angular:**
   - `CartItem` calcula `precioUnitario` y `subtotal` en el navegador (`cart.service.ts`), y `cart.html` permite modificar cantidades en `<input type="number" min="1">` **sin validar el límite de stock (`max`)**.
   - Asimismo, en `catalog.ts`, el botón *"Agregar"* solo se deshabilita si `p.stock === 0`, pero no valida si la suma acumulada en el carrito excede `p.stock` ni si `presentaciones[0].unidades > p.stock`.
   - **Recomendación crítica para Python + SQL Server:**
     - Al crear un pedido (`POST /api/pedidos`), el frontend debe enviar únicamente `[{ presentacionId, cantidad }]` más las opciones de entrega/pago.
     - El backend debe ejecutar una **transacción SQL** (`BEGIN TRAN` con bloqueo `WITH (UPDLOCK, ROWLOCK)` sobre `Productos` y `Clientes`):
       1. Verificar que el producto y presentación estén `activo = 1`.
       2. Calcular unidades requeridas: `SUM(cantidad * unidades_equivalentes)` por cada `producto_id` (importante si el cliente agrega `Unidad` y `Caja x 12` del mismo producto en el mismo pedido).
       3. Validar `stock_unidades >= unidades_requeridas`.
       4. Recalcular `precio_unitario_aplicado`, `aplico_escala`, `subtotal` y `total` desde BD.
       5. Validar monto mínimo (`total >= 200.00`).
       6. Si `forma_pago = 'Crédito'`, validar `(linea_credito - saldo_deuda) >= total` y actualizar `saldo_deuda` + insertar en `MovimientosCredito`.
       7. Descontar `stock_unidades` e insertar en `MovimientosStock`.
       8. Insertar `Pedidos`, `DetallePedido` y `HistorialEstadoPedido`.

10. **Campo `aceptaPrivacidad` descartado antes de enviar (`register.ts`, línea 58):**
    - Actualmente `const { aceptaPrivacidad, ...datos } = this.form.getRawValue();` descarta el consentimiento.
    - **Recomendación:** Enviarlo al backend para guardarlo en `Clientes.acepta_privacidad` junto con `fecha_aceptacion_privacidad`.

11. **Campo `imagen` presente en el modelo pero ausente en el formulario de mantenimiento (`products.ts` / `products.html`):**
    - `Product.imagen?` existe en la interfaz, pero el administrador no puede ingresarla ni editarla, y el catálogo siempre muestra el ícono `bi-box-seam`.
    - **Recomendación:** Dejar lista la columna `imagen_url NVARCHAR(500) NULL` en `Productos` para cuando se integre subida de imágenes (ej. S3) o URLs.

12. **Validación de RUC en `documento.validator.ts`:**
    - Actualmente valida `^(10|20)\d{9}$`. Aunque cubre casi todos los negocios en Perú (persona natural con negocio y persona jurídica), en SUNAT también existen RUCs que inician con `15`, `16` o `17`. Si atenderán extranjeros con RUC, conviene contemplarlo tanto en el regex del frontend como en el backend.

13. **Autenticación y sesión (`auth.service.ts`):**
    - En la maqueta, `AuthService` guarda el objeto `Customer` directamente en `localStorage` sin token firmado y compara contraseñas en texto plano.
    - Al conectar Python + SQL Server: usar contraseñas hasheadas (`bcrypt` o `argon2`) en `Usuarios.password_hash` y emitir **JWT** (Access Token + opcionalmente Refresh Token). No guardar contraseñas ni confiar en el `rol` leído de `localStorage` en el backend (siempre validar el JWT y el rol en cada endpoint).

14. **Observaciones técnicas adicionales encontradas en las vistas (útiles antes de conectar la API):**
    - **Enlaces rotos en Carrito y Checkout:** `cart.html` (líneas 33 y 42) y `checkout.html` (línea 25) apuntan a `routerLink="/catalog"`, y `checkout.html` (línea 19) apunta a `routerLink="/orders/cart"`. Las rutas reales en `app.routes.ts` son `/catalogo` y `/carrito`.
    - **Carrito compartido en el navegador:** `CartService` guarda en `localStorage` bajo una clave global (`santarita-carrito`) y `AuthService.logout()` no limpia el carrito; si otro usuario inicia sesión en el mismo navegador verá el carrito anterior. (Si deseas sincronización entre celular y PC, se podría agregar opcionalmente tablas `Carritos` y `DetalleCarrito`, aunque para el alcance académico suele bastar limpiarlo en `logout` o asociarlo al `usuario_id`).
    - **Formulario de Contacto sin persistencia:** `contact.ts` simula el envío con `setTimeout(900)`. Requiere crear un `ContactService` que apunte a `POST /api/contacto` y guarde en `ConsultasContacto`.

---

## 6. Recomendaciones de Índices y Secuencias para SQL Server (RDS)

Para asegurar buen rendimiento en consultas frecuentes del catálogo, login y panel de gestión:

- **Secuencia para código de pedido (`PED-0001`):**
  - Usar un objeto `SEQUENCE` de SQL Server (`CREATE SEQUENCE dbo.SeqNumeroPedido START WITH 1 INCREMENT BY 1;`) para generar correlativos sin bloqueos ni duplicados bajo concurrencia, formateándolo como `'PED-' + RIGHT('0000' + CAST(NEXT VALUE FOR dbo.SeqNumeroPedido AS VARCHAR(10)), 4)`.
- **Índices recomendados (`NONCLUSTERED INDEX`):**
  - `IX_Productos_Categoria_Activo` en `Productos(categoria_id, activo) INCLUDE (nombre, marca_id, stock_unidades)` — acelera filtros del catálogo (`/catalogo`).
  - `IX_Productos_Marca` en `Productos(marca_id)` — acelera búsqueda por marca.
  - `IX_Presentaciones_Producto_Activo` en `PresentacionesProducto(producto_id, activo, es_predeterminada, orden)` — acelera la carga de presentaciones por producto.
  - `IX_Pedidos_Cliente_Fecha` en `Pedidos(cliente_id, fecha_pedido DESC)` — acelera historial de pedidos del cliente.
  - `IX_Pedidos_Estado_Fecha` en `Pedidos(estado, fecha_pedido DESC)` — acelera la bandeja de pedidos del despachador/administrador.
  - `IX_DetallePedido_Pedido` en `DetallePedido(pedido_id)` — acelera la consulta de detalle de cada orden.
  - `IX_MovimientosStock_Producto_Fecha` en `MovimientosStock(producto_id, fecha_movimiento DESC)` — acelera reportes de kardex.
- **Collation en Amazon RDS SQL Server:**
  - Confirmar que la base de datos use una *collation* insensible a mayúsculas y tildes/acentos o estándar en español como `Modern_Spanish_CI_AI` o `SQL_Latin1_General_CP1_CI_AS` (con `CI_AI`, buscar `"azucar"` encontrará `"Azúcar rubia 1 kg"` automáticamente).

---

## 7. Mapeo rápido: Frontend Angular ↔ Tablas SQL Server

| Interfaz / Formulario Angular | Tabla(s) SQL Server | Notas de integración con Python |
| :--- | :--- | :--- |
| `Customer` + `Account` / `RegisterData` | `Usuarios` + `Clientes` + `Roles` | En `/auth/register` insertar en `Usuarios` (rol `cliente`) y `Clientes` dentro de la misma transacción. |
| `Product` | `Productos` + `Categorias` + `Marcas` | Hacer `JOIN` para devolver `categoria` y `marca` (nombre e ID) y filtrar `activo = 1` en catálogo público. |
| `Presentation` | `PresentacionesProducto` | Agregar `id` al DTO de respuesta y al `FormGroup` del mantenimiento de productos. |
| `Order` | `Pedidos` (+ `HistorialEstadoPedido`) | Validar mínimo, stock y crédito en transacción SQL. |
| `CartItem` | `DetallePedido` | Guardar snapshots de nombre, presentación, equivalencia y precios. |
| Formulario `/contacto` (`Contact`) | `ConsultasContacto` | Exponer endpoint público `POST /api/contacto` (con rate-limiting para evitar spam). |
