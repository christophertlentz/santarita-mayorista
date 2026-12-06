import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CartService, MONTO_MINIMO } from '../../../core/services/cart.service';
import { AuthService } from '../../../core/services/auth.service';
import { PedidoService } from '../../../core/services/pedido.service';
import { extraerMensajeError } from '../../../core/utils/http-error';

@Component({
  selector: 'app-checkout',
  imports: [FormsModule, RouterLink],
  templateUrl: './checkout.html',
  styleUrl: './checkout.css'
})
export class Checkout {
  cartService = inject(CartService);
  auth = inject(AuthService);
  private pedidoService = inject(PedidoService);

  tipoEntrega = 'Reparto';
  formaPago = 'Contado';
  enviando = signal(false);
  error = signal('');
  pedidoNumero = signal('');

  creditoDisponible = computed(() => {
    const u = this.auth.usuario();
    if (!u) return 0;
    return Math.max(0, u.lineaCredito - u.saldoDeuda);
  });

  // HU06: registra el pedido en la base de datos a través de la API
  finalizarCompra(): void {
    if (this.enviando()) return;

    const usuario = this.auth.usuario();
    if (!usuario) {
      this.error.set('Inicia sesión para confirmar el pedido.');
      return;
    }
    const totalPedido = this.cartService.total();
    if (totalPedido < MONTO_MINIMO) {
      this.error.set(`El monto mínimo para procesar el pedido es de S/ ${MONTO_MINIMO}.`);
      return;
    }

    this.enviando.set(true);
    this.error.set('');
    this.pedidoService
      .registrar(usuario.id, this.tipoEntrega, this.formaPago, this.cartService.items())
      .subscribe({
        next: r => {
          this.enviando.set(false);
          if (r.isSuccess && r.data) {
            if (this.formaPago === 'Crédito') {
              this.auth.registrarDeudaLocal(totalPedido);
            }
            this.pedidoNumero.set(r.data.numero);
            this.cartService.vaciar();
          } else {
            this.error.set(r.errorMessage || 'No se pudo registrar el pedido.');
          }
        },
        error: err => {
          this.enviando.set(false);
          this.error.set(extraerMensajeError(err, 'No se pudo conectar con el servidor. Inténtalo nuevamente.'));
        }
      });
  }
}