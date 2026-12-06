// Modelos de reportes de ventas devueltos por GET /reportes (HU12)
export interface ResumenVentas {
  totalVendido: number;
  pedidos: number;
  ticketPromedio: number;
}

export interface TopProducto {
  nombre: string;
  unidades: number;
  monto: number;
}

export interface TopCliente {
  nombreNegocio: string;
  pedidos: number;
  monto: number;
}

export interface ReporteVentas {
  desde: string;
  hasta: string;
  resumen: ResumenVentas;
  topProductos: TopProducto[];
  topClientes: TopCliente[];
}
