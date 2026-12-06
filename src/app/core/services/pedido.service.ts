import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CartItem,
  EstadoPedido,
  PedidoDetalleItem,
  PedidoEstadoActualizado,
  PedidoResumen,
} from '../../models/order';
import { ResponseBase } from '../../models/response-base';
import { API_URL } from '../config/api';

export interface PedidoRegistrado {
  id: number;
  numero: string;
}

// Pedidos contra la API (Lambda 1884_sr_pedidos)
@Injectable({ providedIn: 'root' })
export class PedidoService {
  private http = inject(HttpClient);

  // HU06: registra el pedido; la base de datos descuenta el stock en una transacción
  registrar(
    idUsuario: number,
    tipoEntrega: string,
    formaPago: string,
    items: CartItem[]
  ): Observable<ResponseBase<PedidoRegistrado | null>> {
    const body = {
      idUsuario,
      tipoEntrega,
      formaPago,
      items: items.map(i => ({
        idProducto: i.producto.id,
        presentacion: i.presentacion.tipo,
        unidades: i.presentacion.unidades,
        cantidad: i.cantidad,
        precioUnitario: i.precioUnitario
      }))
    };
    return this.http.post<ResponseBase<PedidoRegistrado | null>>(`${API_URL}/pedidos`, body);
  }

  // HU07: lista los pedidos del cliente autenticado → GET /pedidos?idUsuario={id}
  listarPorUsuario(idUsuario: number): Observable<ResponseBase<PedidoResumen[]>> {
    const params = new HttpParams().set('idUsuario', String(idUsuario));
    return this.http.get<ResponseBase<PedidoResumen[]>>(`${API_URL}/pedidos`, { params });
  }

  // HU10: lista todos los pedidos para gestión y despacho → GET /pedidos
  listarTodos(): Observable<ResponseBase<PedidoResumen[]>> {
    return this.http.get<ResponseBase<PedidoResumen[]>>(`${API_URL}/pedidos`);
  }

  // HU07 / HU10: obtiene el detalle de líneas de un pedido → GET /pedidos/{id}/detalle
  obtenerDetalle(idPedido: number): Observable<ResponseBase<PedidoDetalleItem[]>> {
    return this.http.get<ResponseBase<PedidoDetalleItem[]>>(
      `${API_URL}/pedidos/${idPedido}/detalle`
    );
  }

  // HU10: actualiza el estado de un pedido → PUT /pedidos/{id}/estado
  actualizarEstado(
    idPedido: number,
    estado: EstadoPedido,
    idUsuario: number
  ): Observable<ResponseBase<PedidoEstadoActualizado | null>> {
    return this.http.put<ResponseBase<PedidoEstadoActualizado | null>>(
      `${API_URL}/pedidos/${idPedido}/estado`,
      { estado, idUsuario }
    );
  }
}