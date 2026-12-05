import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { AuthService } from '../services/auth.service';

// Agrega "Authorization: Bearer <token>" a las llamadas a nuestra API.
// Si la API responde 401 a una llamada que llevaba token (venció o es inválido),
// cierra la sesión y lleva al inicio de sesión.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const { apiUrl } = inject(API_CONFIG);

  const token = auth.token();
  // Solo a nuestra API: el token nunca se envía a otros dominios
  const esNuestraApi = !!apiUrl && req.url.startsWith(apiUrl);
  const conToken = !!token && esNuestraApi;

  const peticion = conToken ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(peticion).pipe(
    catchError((error: unknown) => {
      if (conToken && error instanceof HttpErrorResponse && error.status === 401) {
        auth.logout();
        router.navigate(['/login'], {
          queryParams: { sesion: 'vencida', returnUrl: router.url },
        });
      }
      return throwError(() => error);
    }),
  );
};
