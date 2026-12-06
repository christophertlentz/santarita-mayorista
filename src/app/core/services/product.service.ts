import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, map, of, tap } from 'rxjs';
import { Product } from '../../models/product';
import { ResponseBase } from '../../models/response-base';
import { API_URL } from '../config/api';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);

  // Copia en memoria de la última lista recibida de la API
  private productos: Product[] = [];

  // HU03: lista completa del catálogo desde la API (Lambda 1884_sr_get_productos)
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

  // HU08: registrar un producto nuevo (pendiente de conectar a la API)
  crearProducto(datos: Omit<Product, 'id'>): Observable<ResponseBase<Product | undefined>> {
    if (this.nombreRepetido(datos.nombre)) {
      return of(this.error('0409', 'Ya existe un producto con ese nombre.')).pipe(delay(300));
    }
    const producto: Product = { ...datos, id: Math.max(0, ...this.productos.map(p => p.id)) + 1 };
    this.productos = [...this.productos, producto];
    return of(this.ok<Product | undefined>(producto)).pipe(delay(300));
  }

  // HU08: editar un producto existente (pendiente de conectar a la API)
  actualizarProducto(producto: Product): Observable<ResponseBase<Product | undefined>> {
    if (!this.productos.some(p => p.id === producto.id)) {
      return of(this.error('0404', 'Producto no encontrado')).pipe(delay(300));
    }
    if (this.nombreRepetido(producto.nombre, producto.id)) {
      return of(this.error('0409', 'Ya existe un producto con ese nombre.')).pipe(delay(300));
    }
    this.productos = this.productos.map(p => (p.id === producto.id ? producto : p));
    return of(this.ok<Product | undefined>(producto)).pipe(delay(300));
  }

  private nombreRepetido(nombre: string, idExcluido?: number): boolean {
    const buscado = nombre.trim().toLowerCase();
    return this.productos.some(p => p.id !== idExcluido && p.nombre.trim().toLowerCase() === buscado);
  }

  private ok<T>(data: T): ResponseBase<T> {
    return { isSuccess: true, errorCode: '0000', errorMessage: '', data };
  }

  private error(errorCode: string, errorMessage: string): ResponseBase<Product | undefined> {
    return { isSuccess: false, errorCode, errorMessage, data: undefined };
  }
}