import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ClienteCredito, CreditoActualizado } from '../../models/customer';
import { ResponseBase } from '../../models/response-base';
import { API_URL } from '../config/api';

// Clientes y líneas de crédito contra la API (Lambda 1884_sr_clientes)
@Injectable({ providedIn: 'root' })
export class ClienteService {
  private http = inject(HttpClient);

  // HU11: lista todos los clientes activos con su línea de crédito, deuda y disponible → GET /clientes
  listar(): Observable<ResponseBase<ClienteCredito[]>> {
    return this.http.get<ResponseBase<ClienteCredito[]>>(`${API_URL}/clientes`);
  }

  // HU11: actualiza la línea de crédito de un cliente → PUT /clientes/{id}/credito
  actualizarCredito(
    idCliente: number,
    lineaCredito: number
  ): Observable<ResponseBase<CreditoActualizado | null>> {
    return this.http.put<ResponseBase<CreditoActualizado | null>>(
      `${API_URL}/clientes/${idCliente}/credito`,
      { lineaCredito }
    );
  }
}
