import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Customer } from '../../models/customer';
import { API_URL } from '../config/api';
import { AuthService, RegisterData } from './auth.service';

const CLIENTE_EJEMPLO: Customer = {
  id: 1,
  tipoDocumento: 'RUC',
  numeroDocumento: '10456789012',
  nombreNegocio: 'Bodega Doña Rosa',
  nombreContacto: 'Rosa Fernández',
  direccion: 'Av. Augusto B. Leguía 123, Olmos',
  telefono: '987654321',
  correo: 'cliente@santarita.pe',
  lineaCredito: 1500,
  saldoDeuda: 0,
  rol: 'cliente',
};

const NUEVO: RegisterData = {
  tipoDocumento: 'RUC',
  numeroDocumento: '20999888777',
  nombreNegocio: 'Bodega Prueba',
  nombreContacto: 'Persona Prueba',
  direccion: 'Calle Prueba 1',
  telefono: '999888777',
  correo: 'Nuevo@prueba.pe',
  password: 'TestPassword1',
};

describe('AuthService', () => {
  let auth: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('inicia sesión con credenciales válidas y guarda la sesión sin la contraseña', () => {
    let respuestaOk = false;
    auth.login('cliente@santarita.pe', 'ClaveValida1').subscribe((r) => {
      respuestaOk = r.isSuccess;
    });

    const req = httpMock.expectOne(`${API_URL}/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      correo: 'cliente@santarita.pe',
      password: 'ClaveValida1',
    });
    req.flush({
      isSuccess: true,
      errorCode: '0000',
      errorMessage: '',
      data: CLIENTE_EJEMPLO,
    });

    expect(respuestaOk).toBe(true);
    expect(auth.usuario()?.rol).toBe('cliente');
    expect(auth.estaAutenticado()).toBe(true);
    expect(localStorage.getItem('santarita-sesion')).not.toContain('ClaveValida1');
  });

  it('rechaza credenciales inválidas y mantiene la sesión vacía', () => {
    let mensaje = '';
    let exito = true;
    auth.login('cliente@santarita.pe', 'otra').subscribe((r) => {
      exito = r.isSuccess;
      mensaje = r.errorMessage;
    });

    const req = httpMock.expectOne(`${API_URL}/login`);
    req.flush({
      isSuccess: false,
      errorCode: '0401',
      errorMessage: 'Correo o contraseña incorrectos.',
      data: null,
    });

    expect(exito).toBe(false);
    expect(mensaje).toBe('Correo o contraseña incorrectos.');
    expect(auth.usuario()).toBeNull();
  });

  it('registra un cliente nuevo sin iniciar sesión automáticamente', () => {
    let rol = '';
    let exito = false;
    auth.register(NUEVO).subscribe((r) => {
      exito = r.isSuccess;
      rol = r.data?.rol ?? '';
    });

    const req = httpMock.expectOne(`${API_URL}/registro`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.correo).toBe('nuevo@prueba.pe');
    req.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: { id: 99 } });

    expect(exito).toBe(true);
    expect(rol).toBe('cliente');
    expect(auth.usuario()).toBeNull();
  });

  it('propaga el error del backend si el documento o correo ya está registrado', () => {
    let mensaje = '';
    let exito = true;
    auth.register(NUEVO).subscribe((r) => {
      exito = r.isSuccess;
      mensaje = r.errorMessage;
    });

    const req = httpMock.expectOne(`${API_URL}/registro`);
    req.flush({
      isSuccess: false,
      errorCode: '0409',
      errorMessage: 'El documento o el correo ya están registrados.',
      data: null,
    });

    expect(exito).toBe(false);
    expect(mensaje).toBe('El documento o el correo ya están registrados.');
  });

  it('envía la solicitud de recuperación de contraseña (HU13) a POST /recuperar', () => {
    let actualizado = false;
    auth
      .recuperarContrasena({
        correo: ' Cliente@santarita.pe ',
        numeroDocumento: ' 10456789012 ',
        password: 'NuevaClave123',
      })
      .subscribe((r) => {
        actualizado = !!r.isSuccess && !!r.data?.actualizado;
      });

    const req = httpMock.expectOne(`${API_URL}/recuperar`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      correo: 'cliente@santarita.pe',
      numeroDocumento: '10456789012',
      password: 'NuevaClave123',
    });
    req.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: { actualizado: true } });

    expect(actualizado).toBe(true);
  });

  it('cierra la sesión', () => {
    auth.login('cliente@santarita.pe', 'ClaveValida1').subscribe();
    httpMock.expectOne(`${API_URL}/login`).flush({
      isSuccess: true,
      errorCode: '0000',
      errorMessage: '',
      data: CLIENTE_EJEMPLO,
    });

    auth.logout();

    expect(auth.usuario()).toBeNull();
    expect(localStorage.getItem('santarita-sesion')).toBeNull();
  });

  it('envía a cada rol a su pantalla de inicio', () => {
    expect(auth.rutaInicio('cliente')).toBe('/catalogo');
    expect(auth.rutaInicio('administrador')).toBe('/panel');
    expect(auth.rutaInicio('despachador')).toBe('/panel');
    expect(auth.rutaInicio('gerente')).toBe('/panel');
  });
});
