import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Customer } from '../../models/customer';
import { API_URL } from '../config/api';
import { AuthService, Rol } from '../services/auth.service';
import { authGuard } from './auth.guard';

function crearUsuario(rol: Rol): Customer {
  return {
    id: 1,
    tipoDocumento: 'DNI',
    numeroDocumento: '12345678',
    nombreNegocio: 'Santa Rita',
    nombreContacto: 'Usuario Prueba',
    direccion: 'Olmos',
    telefono: '987654321',
    correo: `${rol}@santarita.pe`,
    lineaCredito: 0,
    saldoDeuda: 0,
    rol,
  };
}

function ejecutar(url: string, roles?: Rol[]) {
  const route = { data: roles ? { roles } : {} } as unknown as ActivatedRouteSnapshot;
  const state = { url } as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => authGuard(route, state));
}

describe('authGuard', () => {
  let auth: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function autenticarComo(rol: Rol): void {
    auth.login(`${rol}@santarita.pe`, 'TestPass1').subscribe();
    httpMock.expectOne(`${API_URL}/login`).flush({
      isSuccess: true,
      errorCode: '0000',
      errorMessage: '',
      data: crearUsuario(rol),
    });
  }

  it('sin sesión redirige al inicio de sesión y recuerda la ruta pedida', () => {
    const resultado = ejecutar('/carrito', ['cliente']) as UrlTree;

    expect(resultado.toString()).toBe('/login?returnUrl=%2Fcarrito');
  });

  it('deja pasar al cliente a las rutas de cliente', () => {
    autenticarComo('cliente');

    expect(ejecutar('/carrito', ['cliente'])).toBe(true);
    expect(ejecutar('/mis-pedidos', ['cliente'])).toBe(true);
  });

  it('lleva a cada usuario a la pantalla de su rol si la ruta no le corresponde', () => {
    autenticarComo('administrador');
    expect((ejecutar('/carrito', ['cliente']) as UrlTree).toString()).toBe('/panel');

    autenticarComo('despachador');
    expect((ejecutar('/panel/reportes', ['administrador', 'gerente']) as UrlTree).toString()).toBe(
      '/panel'
    );

    autenticarComo('cliente');
    expect((ejecutar('/panel', ['administrador']) as UrlTree).toString()).toBe('/catalogo');
  });
});
