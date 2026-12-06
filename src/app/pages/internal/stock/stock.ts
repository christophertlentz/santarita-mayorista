import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductService } from '../../../core/services/product.service';
import { extraerMensajeError } from '../../../core/utils/http-error';
import { Product } from '../../../models/product';

@Component({
  selector: 'app-stock',
  imports: [RouterLink],
  templateUrl: './stock.html',
  styleUrl: './stock.css',
})
export class Stock implements OnInit {
  private productService = inject(ProductService);

  productos = signal<Product[]>([]);
  categorias = signal<string[]>([]);
  cargando = signal(true);
  error = signal('');
  mensaje = signal('');
  errorFila = signal<Record<number, string>>({});
  guardandoId = signal<number | null>(null);

  // Valores editados temporalmente por ID de producto
  borradores = signal<Record<number, string>>({});

  busqueda = signal('');
  categoria = signal('');
  soloAlertas = signal(false);

  totalAgotados = computed(() => this.productos().filter((p) => p.stock === 0).length);
  totalStockBajo = computed(
    () =>
      this.productos().filter((p) => p.stock > 0 && p.stock <= (p.stockMinimo ?? 0)).length
  );

  filtrados = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const cat = this.categoria();
    const alertas = this.soloAlertas();

    return this.productos().filter((p) => {
      const coincideTexto =
        texto === '' ||
        p.nombre.toLowerCase().includes(texto) ||
        p.marca.toLowerCase().includes(texto);
      const coincideCat = cat === '' || p.categoria === cat;
      const coincideAlerta =
        !alertas || p.stock === 0 || p.stock <= (p.stockMinimo ?? 0);
      return coincideTexto && coincideCat && coincideAlerta;
    });
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.productService.getProducts().subscribe({
      next: (r) => {
        this.cargando.set(false);
        if (r.isSuccess && Array.isArray(r.data)) {
          this.productos.set(r.data);
          this.categorias.set(this.productService.getCategories());
          const mapa: Record<number, string> = {};
          for (const p of r.data) {
            mapa[p.id] = String(p.stock);
          }
          this.borradores.set(mapa);
          this.errorFila.set({});
        } else {
          this.error.set(r.errorMessage || 'No se pudo cargar el inventario.');
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo cargar el inventario.'));
      },
    });
  }

  valorBorrador(p: Product): string {
    return this.borradores()[p.id] ?? String(p.stock);
  }

  cambiarBorrador(id: number, valor: string): void {
    this.borradores.update((m) => ({ ...m, [id]: valor }));
    this.errorFila.update((m) => {
      const copia = { ...m };
      delete copia[id];
      return copia;
    });
  }

  haCambiado(p: Product): boolean {
    const raw = this.valorBorrador(p).trim();
    return raw !== '' && Number(raw) !== p.stock;
  }

  guardarStock(p: Product): void {
    if (this.guardandoId() !== null) return;

    const raw = this.valorBorrador(p).trim();
    if (raw === '' || !/^\d+$/.test(raw)) {
      this.errorFila.update((m) => ({
        ...m,
        [p.id]: 'Ingresa un número entero mayor o igual a 0.',
      }));
      return;
    }

    const nuevoStock = Number.parseInt(raw, 10);
    if (!Number.isInteger(nuevoStock) || nuevoStock < 0) {
      this.errorFila.update((m) => ({
        ...m,
        [p.id]: 'El stock debe ser un entero mayor o igual a 0.',
      }));
      return;
    }

    if (nuevoStock === p.stock) return;

    if (nuevoStock === 0 && !confirm(`¿Confirmas marcar "${p.nombre}" con stock 0 (Agotado)?`)) {
      return;
    }

    this.guardandoId.set(p.id);
    this.mensaje.set('');
    this.error.set('');
    this.errorFila.update((m) => {
      const copia = { ...m };
      delete copia[p.id];
      return copia;
    });

    this.productService.actualizarStock(p.id, nuevoStock).subscribe({
      next: (r) => {
        this.guardandoId.set(null);
        if (r.isSuccess) {
          this.productos.update((lista) =>
            lista.map((item) => (item.id === p.id ? { ...item, stock: nuevoStock } : item))
          );
          this.borradores.update((m) => ({ ...m, [p.id]: String(nuevoStock) }));
          this.mensaje.set(`Stock de "${p.nombre}" actualizado a ${nuevoStock} unidades.`);
        } else {
          this.errorFila.update((m) => ({
            ...m,
            [p.id]: r.errorMessage || 'No se pudo actualizar el stock.',
          }));
        }
      },
      error: (err) => {
        this.guardandoId.set(null);
        this.errorFila.update((m) => ({
          ...m,
          [p.id]: extraerMensajeError(err, 'No se pudo actualizar el stock.'),
        }));
      },
    });
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.categoria.set('');
    this.soloAlertas.set(false);
  }
}
