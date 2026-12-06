import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CartItem } from '../../models/order';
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
}