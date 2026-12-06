import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, Rol } from '../../../core/services/auth.service';

interface ModuloPanel {
  titulo: string;
  descripcion: string;
  ruta: string;
  icono: string;
  textoBoton: string;
  roles: Rol[];
}

// Pantalla del panel interno: destino del personal al iniciar sesión (HU02).
// Muestra los módulos disponibles según el rol del usuario autenticado.
@Component({
  imports: [RouterLink],
  selector: 'app-panel',
  templateUrl: './panel.html',
})
export class Panel {
  auth = inject(AuthService);

  private readonly todosModulos: ModuloPanel[] = [
    {
      titulo: 'Mantenimiento de productos',
      descripcion: 'Registra nuevos productos, actualiza presentaciones y precios por volumen.',
      ruta: '/panel/productos',
      icono: 'bi-box-seam',
      textoBoton: 'Administrar productos',
      roles: ['administrador'],
    },
    {
      titulo: 'Control de stock',
      descripcion: 'Consulta existencias, identifica productos agotados y actualiza el stock real.',
      ruta: '/panel/stock',
      icono: 'bi-boxes',
      textoBoton: 'Actualizar inventario',
      roles: ['administrador', 'despachador'],
    },
    {
      titulo: 'Pedidos y despacho',
      descripcion: 'Revisa los pedidos de los clientes, consulta su detalle y actualiza el estado.',
      ruta: '/panel/pedidos',
      icono: 'bi-truck',
      textoBoton: 'Gestionar pedidos',
      roles: ['administrador', 'despachador', 'gerente'],
    },
    {
      titulo: 'Créditos de clientes',
      descripcion: 'Consulta líneas de crédito, saldos de deuda, crédito disponible y actualiza límites.',
      ruta: '/panel/clientes',
      icono: 'bi-credit-card',
      textoBoton: 'Gestionar créditos',
      roles: ['administrador', 'gerente'],
    },
    {
      titulo: 'Reportes de ventas',
      descripcion: 'Analiza el total vendido, ticket promedio, productos más vendidos y clientes principales.',
      ruta: '/panel/reportes',
      icono: 'bi-bar-chart-line',
      textoBoton: 'Ver reportes',
      roles: ['administrador', 'gerente'],
    },
  ];

  modulosDisponibles = computed(() => {
    const rol = this.auth.usuario()?.rol;
    if (!rol) return [];
    return this.todosModulos.filter((m) => m.roles.includes(rol));
  });
}