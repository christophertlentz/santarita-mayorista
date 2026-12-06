import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { Product } from '../../models/product';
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
        if (r.isSuccess) this.productos = r.data;
      })
    );
  }

  // HU04: detalle de un producto por su id
  getProductById(id: number): Observable<ResponseBase<Product | undefined>> {
    return this.getProducts().pipe(
      map(r => {
        const producto = r.data.find(p => p.id === id);
        return producto ? this.ok<Product | undefined>(producto) : this.error('0404', 'Producto no encontrado');
      })
    );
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

  private ok<T>(data: T): ResponseBase<T> {
    return { isSuccess: true, errorCode: '0000', errorMessage: '', data };
  }

  private error(errorCode: string, errorMessage: string): ResponseBase<Product | undefined> {
    return { isSuccess: false, errorCode, errorMessage, data: undefined };
  }
}