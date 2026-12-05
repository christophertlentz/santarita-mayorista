import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { AuthService } from './auth.service';

const API = 'http://api.test';

// JWT de prueba (la firma no importa: el frontend solo lee el contenido)
function jwt(claims: object): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.firma`;
}

const CLIENTE = {
  id: 1, tipoDocumento: 'RUC', numeroDocumento: '10456789012', nombreNegocio: 'Bodega Doña Rosa',
  nombreContacto: 'Rosa Fernández', direccion: 'Olmos', telefono: '987654321',
  correo: 'cliente@santarita.pe', lineaCredito: 1500, saldoDeuda: 0, rol: 'cliente',
};

describe('AuthService con la API real', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { apiUrl: API, usarMock: false } },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('HU02: inicia sesión, guarda el JWT y toma el rol del token', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = jwt({ sub: '1', rol: 'cliente', exp });
    const respuesta = firstValueFrom(auth.login(' cliente@santarita.pe ', 'Cliente123'));

    const req = http.expectOne(`${API}/api/auth/login`);
    expect(req.request.body).toEqual({ correo: 'cliente@santarita.pe', password: 'Cliente123' });
    req.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: { token, expira: exp, usuario: CLIENTE } });

    expect((await respuesta).isSuccess).toBe(true);
    expect(auth.token()).toBe(token);
    expect(auth.usuario()?.rol).toBe('cliente');
    expect(auth.sesionVigente()).toBe(true);
    expect(localStorage.getItem('santarita-sesion')).not.toContain('Cliente123');
  });

  it('HU02: muestra el mensaje de la API cuando responde 401', async () => {
    const respuesta = firstValueFrom(auth.login('cliente@santarita.pe', 'mala'));
    http.expectOne(`${API}/api/auth/login`).flush(
      { isSuccess: false, errorCode: '0401', errorMessage: 'Correo o contraseña incorrectos', data: null },
      { status: 401, statusText: 'Unauthorized' },
    );
    const r = await respuesta;
    expect(r.errorMessage).toBe('Correo o contraseña incorrectos');
    expect(auth.usuario()).toBeNull();
  });

  it('da un mensaje claro si no hay conexión con la API', async () => {
    const respuesta = firstValueFrom(auth.login('cliente@santarita.pe', 'Cliente123'));
    http.expectOne(`${API}/api/auth/login`).error(new ProgressEvent('error'));
    const r = await respuesta;
    expect(r.isSuccess).toBe(false);
    expect(r.errorCode).toBe('0500');
  });

  it('cierra la sesión cuando el token ya venció', async () => {
    const exp = Math.floor(Date.now() / 1000) - 10;
    const respuesta = firstValueFrom(auth.login('cliente@santarita.pe', 'Cliente123'));
    http.expectOne(`${API}/api/auth/login`).flush({
      isSuccess: true, errorCode: '0000', errorMessage: '',
      data: { token: jwt({ sub: '1', rol: 'cliente', exp }), expira: exp, usuario: CLIENTE },
    });
    await respuesta;
    expect(auth.sesionVigente()).toBe(false);
    expect(auth.usuario()).toBeNull();
  });

  it('HU01: envía el registro con la aceptación del aviso de privacidad', async () => {
    const respuesta = firstValueFrom(
      auth.register({
        tipoDocumento: 'RUC', numeroDocumento: '20123456789', nombreNegocio: 'Bodega', nombreContacto: 'Juan',
        direccion: 'Olmos', telefono: '987111222', correo: 'Juan@Correo.pe', password: 'Clave1234',
        aceptaPrivacidad: true,
      }),
    );
    const req = http.expectOne(`${API}/api/clientes`);
    expect(req.request.body.aceptaPrivacidad).toBe(true);
    expect(req.request.body.correo).toBe('juan@correo.pe');
    req.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: { id: 7 } }, { status: 201, statusText: 'Created' });
    expect((await respuesta).data?.id).toBe(7);
  });

  it('HU13: enlace vencido devuelve el código 0410', async () => {
    const respuesta = firstValueFrom(auth.restablecerPassword('abc', 'Nueva1234'));
    http.expectOne(`${API}/api/auth/restablecer`).flush(
      { isSuccess: false, errorCode: '0410', errorMessage: 'Este enlace venció o ya fue usado. Solicita uno nuevo.', data: null },
      { status: 410, statusText: 'Gone' },
    );
    expect((await respuesta).errorCode).toBe('0410');
  });
});
