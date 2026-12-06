import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

// Valida que la nueva contraseña y su confirmación coincidan
function passwordsCoinciden(grupo: AbstractControl): ValidationErrors | null {
  const password = grupo.get('password')?.value ?? '';
  const confirmar = grupo.get('confirmarPassword')?.value ?? '';
  if (!password || !confirmar) return null;
  return password === confirmar ? null : { passwordsDistintos: true };
}

@Component({
  selector: 'app-recover',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './recover.html',
  styleUrl: './recover.css',
})
export class Recover {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  enviando = signal(false);
  error = signal('');
  exito = signal(false);

  form = this.fb.nonNullable.group(
    {
      correo: ['', [Validators.required, Validators.email]],
      numeroDocumento: ['', [Validators.required, Validators.pattern(/^(\d{8}|(10|20)\d{9})$/)]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmarPassword: ['', Validators.required],
    },
    { validators: passwordsCoinciden }
  );

  mostrarError(campo: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[campo];
    return control.invalid && control.touched;
  }

  get confirmarInvalido(): boolean {
    const control = this.form.controls.confirmarPassword;
    return control.touched && (control.invalid || this.form.hasError('passwordsDistintos'));
  }

  recuperar(): void {
    if (this.form.invalid || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }

    this.enviando.set(true);
    this.error.set('');

    const { correo, numeroDocumento, password } = this.form.getRawValue();

    this.auth.recuperarContrasena({ correo, numeroDocumento, password }).subscribe((respuesta) => {
      this.enviando.set(false);
      if (respuesta.isSuccess && respuesta.data?.actualizado) {
        this.exito.set(true);
        this.form.reset();
      } else {
        this.error.set(respuesta.errorMessage || 'No se pudo actualizar la contraseña.');
      }
    });
  }
}
