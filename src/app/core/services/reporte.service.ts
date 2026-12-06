import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ReporteVentas } from '../../models/reporte';
import { ResponseBase } from '../../models/response-base';
import { API_URL } from '../config/api';

// Reportes de ventas contra la API (Lambda 1884_sr_reportes)
@Injectable({ providedIn: 'root' })
export class ReporteService {
  private http = inject(HttpClient);

  // HU12: obtiene el resumen de ventas, top productos y top clientes por rango de fechas → GET /reportes
  obtenerReporte(desde: string, hasta: string): Observable<ResponseBase<ReporteVentas | null>> {
    const params = new HttpParams().set('desde', desde).set('hasta', hasta);
    return this.http.get<ResponseBase<ReporteVentas | null>>(`${API_URL}/reportes`, { params });
  }
}
