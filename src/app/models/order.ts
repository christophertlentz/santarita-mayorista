import { Presentation, Product } from './product';

// Una línea del carrito o del pedido
export interface CartItem {
  producto: Product;
  presentacion: Presentation;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export type EstadoPedido = 'Pendiente' | 'Preparado' | 'En reparto' | 'Entregado';

export const ESTADOS_PEDIDO: readonly EstadoPedido[] = [
  'Pendiente',
  'Preparado',
  'En reparto',
  'Entregado',
];

export interface Order {
  id: number;
  numero: string;          // Ej.: 'PED-0001'
  clienteId: number;
  fecha: string;
  items: CartItem[];
  total: number;
  tipoEntrega: 'Reparto' | 'Recojo en almacén';
  formaPago: 'Contado' | 'Crédito';
  estado: EstadoPedido;
}

// Resumen de pedido devuelto por GET /pedidos (HU07, HU10)
export interface PedidoResumen {
  id: number;
  numero: string;
  clienteId: number;
  nombreNegocio: string;
  fecha: string;
  tipoEntrega: string;
  formaPago: string;
  total: number;
  estado: EstadoPedido;
}

// Línea de detalle devuelta por GET /pedidos/{id}/detalle (HU07, HU10)
export interface PedidoDetalleItem {
  idProducto: number;
  nombre: string;
  presentacion: string;
  unidades: number;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface PedidoEstadoActualizado {
  id: number;
  estado: EstadoPedido;
}
