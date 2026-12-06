import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { Customer } from '../../models/customer';
import { ResponseBase } from '../../models/response-base';
import { API_URL } from '../config/api';

const SESSION_KEY = 'santarita-sesion';

export type Rol = Customer['rol'];

// Datos que envía el formulario de registro (HU01)
export interface RegisterData {
  tipoDocumento: Customer['tipoDocumento'];
  numeroDocumento: string;
  nombreNegocio: string;
  nombreContacto: string;
  direccion: string;
  telefono: string;
  correo: string;
  password: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  // Usuario con sesión iniciada (se recupera al recargar la página)
  readonly usuario = signal<Customer | null>(this.cargarSesion());
  readonly estaAutenticado = computed(() => this.usuario() !== null);

  // HU02: iniciar sesión contra la API (Lambda 1884_sr_acceso → usp_Login)
  login(correo: string, password: string): Observable<ResponseBase<Customer | null>> {
    return this.http
      .post<ResponseBase<Customer | null>>(`${API_URL}/login`, { correo: correo.trim().toLowerCase(), password })
      .pipe(
        tap(r => {
          if (r.isSuccess) this.guardarSesion(r.data);
        }),
        catchError(() => of(this.error('0500', 'No se pudo conectar con el servidor.')))
      );
  }

  // HU01: registrar un cliente mayorista (Lambda 1884_sr_acceso → usp_RegistrarCliente)
  register(datos: RegisterData): Observable<ResponseBase<Customer | null>> {
    const body = {
      ...datos,
      correo: datos.correo.trim().toLowerCase(),
      nombreNegocio: datos.nombreNegocio.trim(),
      nombreContacto: datos.nombreContacto.trim(),
      direccion: datos.direccion.trim(),
    };
    return this.http.post<ResponseBase<{ id: number } | null>>(`${API_URL}/registro`, body).pipe(
      map(r => r.isSuccess && r.data
        ? this.ok({ ...body, id: r.data.id, lineaCredito: 0, saldoDeuda: 0, rol: 'cliente' } as Customer)
        : this.error(r.errorCode, r.errorMessage)),
      catchError(() => of(this.error('0500', 'No se pudo conectar con el servidor.')))
    );
  }

  logout(): void {
    this.guardarSesion(null);
  }

  // HU02, escenario 1: a dónde va cada rol después de iniciar sesión
  rutaInicio(rol: Rol): string {
    return rol === 'cliente' ? '/catalogo' : '/panel';
  }

  private ok(data: Customer): ResponseBase<Customer | null> {
    return { isSuccess: true, errorCode: '0000', errorMessage: '', data };
  }

  private error(errorCode: string, errorMessage: string): ResponseBase<Customer | null> {
    return { isSuccess: false, errorCode, errorMessage, data: null };
  }

  // La sesión guarda solo los datos del usuario, nunca la contraseña
  private guardarSesion(usuario: Customer | null): void {
    this.usuario.set(usuario);
    try {
      if (usuario) localStorage.setItem(SESSION_KEY, JSON.stringify(usuario));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      /* sin almacenamiento */
    }
  }

  private cargarSesion(): Customer | null {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    } catch {
      return null;
    }
  }
}