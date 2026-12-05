import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

const API = 'http://api.test';

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let token: string | null;
  let auth: { token: () => string | null; logout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    token = 'abc.def.ghi';
    auth = { token: () => token, logout: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { apiUrl: API, usarMock: false } },
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  it('agrega el token solo a las llamadas a nuestra API', () => {
    http.get(`${API}/api/pedidos`).subscribe();
    http.get('https://otro-sitio.com/datos').subscribe();

    expect(ctrl.expectOne(`${API}/api/pedidos`).request.headers.get('Authorization')).toBe('Bearer abc.def.ghi');
    expect(ctrl.expectOne('https://otro-sitio.com/datos').request.headers.has('Authorization')).toBe(false);
  });

  it('no agrega cabecera si no hay sesión', () => {
    token = null;
    http.get(`${API}/api/productos`).subscribe();
    expect(ctrl.expectOne(`${API}/api/productos`).request.headers.has('Authorization')).toBe(false);
  });

  it('si la API responde 401 con token, cierra la sesión y va al login', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const llamada = firstValueFrom(http.get(`${API}/api/pedidos`)).catch((e) => e);
    ctrl.expectOne(`${API}/api/pedidos`).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect((await llamada).status).toBe(401);
    expect(auth.logout).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/login'], expect.objectContaining({ queryParams: expect.objectContaining({ sesion: 'vencida' }) }));
  });

  it('un 403 (rol sin permiso) no cierra la sesión', async () => {
    const llamada = firstValueFrom(http.get(`${API}/api/usuarios`)).catch((e) => e);
    ctrl.expectOne(`${API}/api/usuarios`).flush(null, { status: 403, statusText: 'Forbidden' });
    await llamada;
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
