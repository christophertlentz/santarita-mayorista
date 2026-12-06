import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CartService, MONTO_MINIMO } from '../../../core/services/cart.service';
import { AuthService } from '../../../core/services/auth.service';
import { PedidoService } from '../../../core/services/pedido.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './checkout.html',
  styleUrl: './checkout.css'
})
export class Checkout {
  cartService = inject(CartService);
  private auth = inject(AuthService);
  private pedidoService = inject(PedidoService);

  tipoEntrega = 'Reparto';
  formaPago = 'Contado';
  enviando = signal(false);
  error = signal('');
  pedidoNumero = signal('');

  // HU06: registra el pedido en la base de datos a través de la API
  finalizarCompra(): void {
    const usuario = this.auth.usuario();
    if (!usuario) {
      this.error.set('Inicia sesión para confirmar el pedido.');
      return;
    }
    if (this.cartService.total() < MONTO_MINIMO) {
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
            this.pedidoNumero.set(r.data.numero);
            this.cartService.vaciar();
          } else {
            this.error.set(r.errorMessage);
          }
        },
        error: () => {
          this.enviando.set(false);
          this.error.set('No se pudo conectar con el servidor. Inténtalo nuevamente.');
        }
      });
  }
}