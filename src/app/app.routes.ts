import { Routes } from '@angular/router';
import { Home } from './pages/public/home/home';
import { AboutUs } from './pages/public/about-us/about-us';
import { Contact } from './pages/public/contact/contact';
import { Register } from './pages/auth/register/register';
import { Login } from './pages/auth/login/login';
import { Recover } from './pages/auth/recover/recover';
import { Catalog } from './pages/catalog/catalog/catalog';
import { ProductDetail } from './pages/catalog/product-detail/product-detail';
import { Cart } from './pages/orders/cart/cart';
import { Checkout } from './pages/orders/checkout/checkout';
import { MyOrders } from './pages/orders/my-orders/my-orders';
import { Panel } from './pages/internal/panel/panel';
import { Products } from './pages/internal/products/products';
import { Stock } from './pages/internal/stock/stock';
import { InternalOrders } from './pages/internal/orders/internal-orders';
import { Clients } from './pages/internal/clients/clients';
import { Reports } from './pages/internal/reports/reports';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  // Públicas
  { path: '', component: Home },
  { path: 'nosotros', component: AboutUs },
  { path: 'contacto', component: Contact },

  // Acceso (HU01, HU02, HU13)
  { path: 'registro', component: Register },
  { path: 'login', component: Login },
  { path: 'recuperar', component: Recover },

  // Catálogo (HU03, HU04): solo clientes con sesión iniciada
  { path: 'catalogo', component: Catalog, canActivate: [authGuard], data: { roles: ['cliente'] } },
  { path: 'catalogo/:id', component: ProductDetail, canActivate: [authGuard], data: { roles: ['cliente'] } },

  // Pedidos del cliente (HU05, HU06, HU07): solo clientes con sesión iniciada
  { path: 'carrito', component: Cart, canActivate: [authGuard], data: { roles: ['cliente'] } },
  { path: 'checkout', component: Checkout, canActivate: [authGuard], data: { roles: ['cliente'] } },
  { path: 'mis-pedidos', component: MyOrders, canActivate: [authGuard], data: { roles: ['cliente'] } },

  // Panel interno (HU02): solo personal de la empresa
  {
    path: 'panel',
    component: Panel,
    canActivate: [authGuard],
    data: { roles: ['administrador', 'despachador', 'gerente'] }
  },

  // Mantenimiento de productos (HU08): solo el administrador
  {
    path: 'panel/productos',
    component: Products,
    canActivate: [authGuard],
    data: { roles: ['administrador'] }
  },

  // Control y actualización de stock (HU09): administrador y despachador
  {
    path: 'panel/stock',
    component: Stock,
    canActivate: [authGuard],
    data: { roles: ['administrador', 'despachador'] }
  },

  // Gestión de pedidos y despacho (HU10): administrador y despachador gestionan; gerente consulta
  {
    path: 'panel/pedidos',
    component: InternalOrders,
    canActivate: [authGuard],
    data: { roles: ['administrador', 'despachador', 'gerente'] }
  },

  // Gestión de créditos de clientes (HU11): administrador y gerente
  {
    path: 'panel/clientes',
    component: Clients,
    canActivate: [authGuard],
    data: { roles: ['administrador', 'gerente'] }
  },

  // Reportes de ventas (HU12): administrador y gerente
  {
    path: 'panel/reportes',
    component: Reports,
    canActivate: [authGuard],
    data: { roles: ['administrador', 'gerente'] }
  },

  // Cualquier otra dirección vuelve al inicio
  { path: '**', redirectTo: '' }
];