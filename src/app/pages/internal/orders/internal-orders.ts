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
  selector: 'app-internal-orders',
  imports: [RouterLink, DatePipe],
  templateUrl: './internal-orders.html',
  styleUrl: './internal-orders.css',
})
export class InternalOrders implements OnInit {
  private auth = inject(AuthService);
  private pedidoService = inject(PedidoService);

  readonly estados = ESTADOS_PEDIDO;

  pedidos = signal<PedidoResumen[]>([]);
  cargando = signal(true);
  error = signal('');
  mensaje = signal('');
  errorAccion = signal('');
  actualizandoId = signal<number | null>(null);

  // Estado elegido por pedido antes de guardar
  estadosSeleccionados = signal<Record<number, EstadoPedido>>({});

  // Filtros
  filtroEstado = signal<EstadoPedido | ''>('');
  busqueda = signal('');

  // Detalle expandido
  pedidoSeleccionado = signal<PedidoResumen | null>(null);
  detalle = signal<PedidoDetalleItem[]>([]);
  cargandoDetalle = signal(false);
  errorDetalle = signal('');

  // Solo administrador y despachador pueden cambiar el estado de los pedidos
  puedeActualizarEstado = computed(() => {
    const rol = this.auth.usuario()?.rol;
    return rol === 'administrador' || rol === 'despachador';
  });

  conteoPorEstado = computed(() => {
    const lista = this.pedidos();
    return {
      Pendiente: lista.filter((p) => p.estado === 'Pendiente').length,
      Preparado: lista.filter((p) => p.estado === 'Preparado').length,
      'En reparto': lista.filter((p) => p.estado === 'En reparto').length,
      Entregado: lista.filter((p) => p.estado === 'Entregado').length,
    };
  });

  filtrados = computed(() => {
    const est = this.filtroEstado();
    const texto = this.busqueda().trim().toLowerCase();
    return this.pedidos().filter(
      (p) =>
        (est === '' || p.estado === est) &&
        (texto === '' ||
          p.numero.toLowerCase().includes(texto) ||
          p.nombreNegocio.toLowerCase().includes(texto))
    );
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.pedidoService.listarTodos().subscribe({
      next: (r) => {
        this.cargando.set(false);
        if (r.isSuccess && Array.isArray(r.data)) {
          this.pedidos.set(r.data);
          const mapa: Record<number, EstadoPedido> = {};
          for (const p of r.data) {
            mapa[p.id] = p.estado;
          }
          this.estadosSeleccionados.set(mapa);
        } else {
          this.error.set(r.errorMessage || 'No se pudieron cargar los pedidos.');
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudieron cargar los pedidos.'));
      },
    });
  }

  estadoElegido(p: PedidoResumen): EstadoPedido {
    return this.estadosSeleccionados()[p.id] ?? p.estado;
  }

  cambiarSeleccion(idPedido: number, valor: string): void {
    if (!ESTADOS_PEDIDO.includes(valor as EstadoPedido)) return;
    this.estadosSeleccionados.update((m) => ({ ...m, [idPedido]: valor as EstadoPedido }));
  }

  // Devuelve los estados permitidos desde el estado actual (avanza en orden; Entregado no cambia)
  estadosDisponibles(estadoActual: EstadoPedido): EstadoPedido[] {
    if (estadoActual === 'Entregado') return ['Entregado'];
    const indice = ESTADOS_PEDIDO.indexOf(estadoActual);
    return ESTADOS_PEDIDO.slice(indice >= 0 ? indice : 0);
  }

  guardarEstado(p: PedidoResumen): void {
    if (!this.puedeActualizarEstado() || this.actualizandoId() !== null) return;
    if (p.estado === 'Entregado') return;

    const nuevoEstado = this.estadoElegido(p);
    if (!ESTADOS_PEDIDO.includes(nuevoEstado) || nuevoEstado === p.estado) return;

    const usuario = this.auth.usuario();
    if (!usuario) {
      this.errorAccion.set('No hay una sesión activa para registrar el cambio de estado.');
      return;
    }

    if (
      !confirm(
        `¿Confirmas actualizar el pedido ${p.numero} de "${p.estado}" a "${nuevoEstado}"?`
      )
    ) {
      return;
    }

    this.actualizandoId.set(p.id);
    this.errorAccion.set('');
    this.mensaje.set('');

    this.pedidoService.actualizarEstado(p.id, nuevoEstado, usuario.id).subscribe({
      next: (r) => {
        this.actualizandoId.set(null);
        if (r.isSuccess) {
          this.pedidos.update((lista) =>
            lista.map((item) => (item.id === p.id ? { ...item, estado: nuevoEstado } : item))
          );
          if (this.pedidoSeleccionado()?.id === p.id) {
            this.pedidoSeleccionado.update((sel) => (sel ? { ...sel, estado: nuevoEstado } : null));
          }
          this.mensaje.set(`Pedido ${p.numero} actualizado a "${nuevoEstado}".`);
        } else {
          this.errorAccion.set(r.errorMessage || 'No se pudo actualizar el estado del pedido.');
        }
      },
      error: (err) => {
        this.actualizandoId.set(null);
        this.errorAccion.set(extraerMensajeError(err, 'No se pudo actualizar el estado del pedido.'));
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
