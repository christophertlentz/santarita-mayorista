import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { Product, StockActualizado } from '../../models/product';
import { ResponseBase } from '../../models/response-base';
import { API_URL } from '../config/api';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);

  // Copia en memoria de la última lista recibida de la API
  private productos: Product[] = [];

  // HU03: lista completa del catálogo desde la API (Lambda 1884_sr_productos)
  getProducts(): Observable<ResponseBase<Product[]>> {
    return this.http.get<ResponseBase<Product[]>>(`${API_URL}/productos`).pipe(
      tap(r => {
        if (r.isSuccess && Array.isArray(r.data)) this.productos = r.data;
      })
    );
  }

  // HU04: detalle de un producto por su id → GET /productos/{id}
  getProductById(id: number): Observable<ResponseBase<Product | null>> {
    return this.http.get<ResponseBase<Product | null>>(`${API_URL}/productos/${id}`);
  }

  // HU03: categorías para el filtro, sin repetir
  getCategories(): string[] {
    return [...new Set(this.productos.map(p => p.categoria))];
  }

  // HU08: registrar un producto nuevo → POST /productos
  // La base valida el nombre repetido y devuelve el producto con su id nuevo
  crearProducto(datos: Omit<Product, 'id'>): Observable<ResponseBase<Product | undefined>> {
    return this.http.post<ResponseBase<Product | undefined>>(`${API_URL}/productos`, datos).pipe(
      tap(r => {
        if (r.isSuccess && r.data) this.productos = [...this.productos, r.data];
      })
    );
  }

  // HU08: editar un producto existente → PUT /productos/{id}
  actualizarProducto(producto: Product): Observable<ResponseBase<Product | undefined>> {
    return this.http.put<ResponseBase<Product | undefined>>(`${API_URL}/productos/${producto.id}`, producto).pipe(
      tap(r => {
        if (r.isSuccess && r.data) {
          this.productos = this.productos.map(p => (p.id === producto.id ? r.data! : p));
        }
      })
    );
  }

  // HU09: actualizar stock de un producto → PUT /productos/{id}/stock
  actualizarStock(id: number, stock: number): Observable<ResponseBase<StockActualizado | null>> {
    return this.http
      .put<ResponseBase<StockActualizado | null>>(`${API_URL}/productos/${id}/stock`, { stock })
      .pipe(
        tap(r => {
          if (r.isSuccess) {
            this.productos = this.productos.map(p => (p.id === id ? { ...p, stock } : p));
          }
        })
      );
  }
}