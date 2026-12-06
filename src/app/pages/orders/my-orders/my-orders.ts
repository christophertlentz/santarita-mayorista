import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PedidoService } from '../../../core/services/pedido.service';
import { extraerMensajeError } from '../../../core/utils/http-error';
import {
  ESTADOS_PEDIDO,
  EstadoPedido,
  PedidoDetalleItem,
  PedidoResumen,
} from '../../../models/order';

@Component({
  selector: 'app-my-orders',
  imports: [RouterLink, DatePipe],
  templateUrl: './my-orders.html',
  styleUrl: './my-orders.css',
})
export class MyOrders implements OnInit {
  private auth = inject(AuthService);
  private pedidoService = inject(PedidoService);

  readonly estados = ESTADOS_PEDIDO;

  pedidos = signal<PedidoResumen[]>([]);
  cargando = signal(true);
  error = signal('');
  filtroEstado = signal<EstadoPedido | ''>('');
  busqueda = signal('');

  // Detalle del pedido seleccionado
  pedidoSeleccionado = signal<PedidoResumen | null>(null);
  detalle = signal<PedidoDetalleItem[]>([]);
  cargandoDetalle = signal(false);
  errorDetalle = signal('');

  filtrados = computed(() => {
    const est = this.filtroEstado();
    const texto = this.busqueda().trim().toLowerCase();
    return this.pedidos().filter(
      (p) =>
        (est === '' || p.estado === est) &&
        (texto === '' || p.numero.toLowerCase().includes(texto))
    );
  });

  ngOnInit(): void {
    this.cargarPedidos();
  }

  cargarPedidos(): void {
    const usuario = this.auth.usuario();
    if (!usuario) {
      this.cargando.set(false);
      this.error.set('Debes iniciar sesión para consultar tus pedidos.');
      return;
    }

    this.cargando.set(true);
    this.error.set('');
    this.pedidoService.listarPorUsuario(usuario.id).subscribe({
      next: (r) => {
        this.cargando.set(false);
        if (r.isSuccess && Array.isArray(r.data)) {
          this.pedidos.set(r.data);
        } else {
          this.error.set(r.errorMessage || 'No se pudieron cargar tus pedidos.');
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudieron cargar tus pedidos.'));
      },
    });
  }

  verDetalle(pedido: PedidoResumen): void {
    if (this.pedidoSeleccionado()?.id === pedido.id) {
      this.cerrarDetalle();
      return;
    }
    this.pedidoSeleccionado.set(pedido);
    this.cargarDetalle(pedido.id);
  }

  cargarDetalle(idPedido: number): void {
    this.cargandoDetalle.set(true);
    this.errorDetalle.set('');
    this.detalle.set([]);
    this.pedidoService.obtenerDetalle(idPedido).subscribe({
      next: (r) => {
        this.cargandoDetalle.set(false);
        if (r.isSuccess && Array.isArray(r.data)) {
          this.detalle.set(r.data);
        } else {
          this.errorDetalle.set(r.errorMessage || 'No se pudo cargar el detalle del pedido.');
        }
      },
      error: (err) => {
        this.cargandoDetalle.set(false);
        this.errorDetalle.set(extraerMensajeError(err, 'No se pudo cargar el detalle del pedido.'));
      },
    });
  }

  cerrarDetalle(): void {
    this.pedidoSeleccionado.set(null);
    this.detalle.set([]);
    this.errorDetalle.set('');
  }

  limpiarFiltros(): void {
    this.filtroEstado.set('');
    this.busqueda.set('');
  }

  claseEstado(estado: EstadoPedido): string {
    switch (estado) {
      case 'Pendiente':
        return 'bg-warning text-dark';
      case 'Preparado':
        return 'bg-info text-dark';
      case 'En reparto':
        return 'bg-primary';
      case 'Entregado':
        return 'bg-success';
    }
  }
}
