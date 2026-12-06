import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClienteService } from '../../../core/services/cliente.service';
import { extraerMensajeError } from '../../../core/utils/http-error';
import { ClienteCredito } from '../../../models/customer';

@Component({
  selector: 'app-clients',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './clients.html',
  styleUrl: './clients.css',
})
export class Clients implements OnInit {
  private clienteService = inject(ClienteService);
  private fb = inject(FormBuilder);

  clientes = signal<ClienteCredito[]>([]);
  cargando = signal(true);
  error = signal('');
  mensaje = signal('');
  busqueda = signal('');

  // Cliente seleccionado para editar su línea de crédito
  editando = signal<ClienteCredito | null>(null);
  guardando = signal(false);
  errorEdicion = signal('');

  form = this.fb.nonNullable.group({
    lineaCredito: [0, [Validators.required, Validators.min(0)]],
  });

  filtrados = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    if (!texto) return this.clientes();
    return this.clientes().filter(
      (c) =>
        c.nombreNegocio.toLowerCase().includes(texto) ||
        c.nombreContacto.toLowerCase().includes(texto) ||
        c.numeroDocumento.toLowerCase().includes(texto) ||
        c.correo.toLowerCase().includes(texto)
    );
  });

  totalLinea = computed(() => this.clientes().reduce((s, c) => s + c.lineaCredito, 0));
  totalDeuda = computed(() => this.clientes().reduce((s, c) => s + c.saldoDeuda, 0));
  conCredito = computed(() => this.clientes().filter((c) => c.lineaCredito > 0).length);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.clienteService.listar().subscribe({
      next: (r) => {
        this.cargando.set(false);
        if (r.isSuccess && Array.isArray(r.data)) {
          this.clientes.set(r.data);
        } else {
          this.error.set(r.errorMessage || 'No se pudo cargar la lista de clientes.');
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo cargar la lista de clientes.'));
      },
    });
  }

  abrirEdicion(cliente: ClienteCredito): void {
    this.editando.set(cliente);
    this.errorEdicion.set('');
    this.mensaje.set('');
    this.form.reset({ lineaCredito: cliente.lineaCredito });
    this.form.controls.lineaCredito.setValidators([
      Validators.required,
      Validators.min(cliente.saldoDeuda),
    ]);
    this.form.controls.lineaCredito.updateValueAndValidity();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelarEdicion(): void {
    this.editando.set(null);
    this.errorEdicion.set('');
  }

  guardarCredito(): void {
    const cliente = this.editando();
    if (!cliente || this.guardando()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const nuevaLinea = Number(this.form.controls.lineaCredito.value);
    if (Number.isNaN(nuevaLinea) || nuevaLinea < 0) {
      this.errorEdicion.set('La línea de crédito debe ser un monto válido mayor o igual a 0.');
      return;
    }
    if (nuevaLinea < cliente.saldoDeuda) {
      this.errorEdicion.set(
        `La línea de crédito no puede ser menor a la deuda actual (S/ ${cliente.saldoDeuda.toFixed(2)}).`
      );
      return;
    }

    if (
      !confirm(
        `¿Confirmas actualizar la línea de crédito de "${cliente.nombreNegocio}" a S/ ${nuevaLinea.toFixed(2)}?`
      )
    ) {
      return;
    }

    this.guardando.set(true);
    this.errorEdicion.set('');

    this.clienteService.actualizarCredito(cliente.id, nuevaLinea).subscribe({
      next: (r) => {
        this.guardando.set(false);
        if (r.isSuccess) {
          this.clientes.update((lista) =>
            lista.map((c) =>
              c.id === cliente.id
                ? {
                    ...c,
                    lineaCredito: nuevaLinea,
                    disponible: Math.max(0, nuevaLinea - c.saldoDeuda),
                  }
                : c
            )
          );
          this.mensaje.set(
            `Línea de crédito de "${cliente.nombreNegocio}" actualizada a S/ ${nuevaLinea.toFixed(2)}.`
          );
          this.editando.set(null);
        } else {
          this.errorEdicion.set(r.errorMessage || 'No se pudo actualizar la línea de crédito.');
        }
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorEdicion.set(
          extraerMensajeError(err, 'No se pudo actualizar la línea de crédito.')
        );
      },
    });
  }

  porcentajeUso(c: ClienteCredito): number {
    if (c.lineaCredito <= 0) return 0;
    return Math.min(100, Math.round((c.saldoDeuda / c.lineaCredito) * 100));
  }
}
