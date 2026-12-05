import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface ApiConfig {
  apiUrl: string;
  usarMock: boolean;
}

// Se inyecta en vez de importar environment directamente, para poder cambiarla en las pruebas
export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG', {
  providedIn: 'root',
  factory: () => environment,
});
