import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService, MONTO_MINIMO } from '../../../core/services/cart.service';

@Component({
  selector: 'app-cart',
  imports: [RouterLink],
  styleUrl: './cart.css',
  templateUrl: './cart.html',
})
export class Cart {
  cartService = inject(CartService);
  montoMinimo = MONTO_MINIMO;

  actualizar(index: number, valor: string): void {
    const cantidad = Number.parseInt(valor, 10);
    if (Number.isNaN(cantidad)) return;
    if (cantidad > 0) {
      this.cartService.actualizarCantidad(index, cantidad);
    } else {
      this.cartService.eliminar(index);
    }
  }

  eliminar(index: number): void {
    this.cartService.eliminar(index);
  }
}