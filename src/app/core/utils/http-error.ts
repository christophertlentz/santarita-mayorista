import { HttpErrorResponse } from '@angular/common/http';

// Extrae un mensaje claro a partir de un error HTTP o de conexión
export function extraerMensajeError(err: unknown, mensajePorDefecto = 'No se pudo conectar con el servidor.'): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { errorMessage?: unknown } | null;
    if (body && typeof body === 'object' && typeof body.errorMessage === 'string' && body.errorMessage.trim()) {
      return body.errorMessage;
    }
    if (err.status === 0) {
      return 'No se pudo conectar con el servidor. Verifica tu conexión o la disponibilidad de la API.';
    }
    if (err.status >= 500) {
      return 'El servidor presentó un error temporal. Inténtalo nuevamente.';
    }
    if (err.status === 404) {
      return 'El recurso solicitado no fue encontrado.';
    }
  }
  return mensajePorDefecto;
}
