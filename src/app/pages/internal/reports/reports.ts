import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ReporteService } from '../../../core/services/reporte.service';
import { extraerMensajeError } from '../../../core/utils/http-error';
import { ReporteVentas } from '../../../models/reporte';

function rangoFechasValido(grupo: AbstractControl): ValidationErrors | null {
  const desde = grupo.get('desde')?.value;
  const hasta = grupo.get('hasta')?.value;
  if (!desde || !hasta) return null;
  return desde <= hasta ? null : { rangoInvalido: true };
}

function formatearFechaISO(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

@Component({
  selector: 'app-reports',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './reports.html',
  styleUrl: './reports.css',
})
export class Reports implements OnInit {
  private fb = inject(FormBuilder);
  private reporteService = inject(ReporteService);

  cargando = signal(true);
  error = signal('');
  reporte = signal<ReporteVentas | null>(null);

  form = this.fb.nonNullable.group(
    {
      desde: ['', Validators.required],
      hasta: ['', Validators.required],
    },
    { validators: rangoFechasValido }
  );

  maxMontoProducto = computed(() => {
    const lista = this.reporte()?.topProductos ?? [];
    return Math.max(1, ...lista.map((p) => p.monto));
  });

  maxMontoCliente = computed(() => {
    const lista = this.reporte()?.topClientes ?? [];
    return Math.max(1, ...lista.map((c) => c.monto));
  });

  ngOnInit(): void {
    this.aplicarRangoDias(30);
  }

  aplicarRangoDias(dias: number): void {
    const hoy = new Date();
    const inicio = new Date(hoy);
    inicio.setDate(hoy.getDate() - dias);
    this.form.setValue({
      desde: formatearFechaISO(inicio),
      hasta: formatearFechaISO(hoy),
    });
    this.consultar();
  }

  aplicarMesActual(): void {
    const hoy = new Date();
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
    this.form.setValue({
      desde: formatearFechaISO(inicio),
      hasta: formatearFechaISO(fin),
    });
    this.consultar();
  }

  aplicarAnioActual(): void {
    const anio = new Date().getFullYear();
    this.form.setValue({
      desde: `${anio}-01-01`,
      hasta: `${anio}-12-31`,
    });
    this.consultar();
  }

  consultar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { desde, hasta } = this.form.getRawValue();
    this.cargando.set(true);
    this.error.set('');

    this.reporteService.obtenerReporte(desde, hasta).subscribe({
      next: (r) => {
        this.cargando.set(false);
        if (r.isSuccess && r.data) {
          this.reporte.set(r.data);
        } else {
          this.reporte.set(null);
          this.error.set(r.errorMessage || 'No se pudo generar el reporte.');
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.reporte.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo consultar el reporte de ventas.'));
      },
    });
  }

  porcentajeBarra(valor: number, maximo: number): number {
    if (maximo <= 0) return 0;
    return Math.max(4, Math.min(100, Math.round((valor / maximo) * 100)));
  }
}
