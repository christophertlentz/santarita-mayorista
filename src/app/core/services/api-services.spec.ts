import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../config/api';
import { ClienteService } from './cliente.service';
import { PedidoService } from './pedido.service';
import { ProductService } from './product.service';
import { ReporteService } from './reporte.service';

describe('Integración de servicios HTTP con API_URL', () => {
  let httpMock: HttpTestingController;
  let pedidoService: PedidoService;
  let productService: ProductService;
  let clienteService: ClienteService;
  let reporteService: ReporteService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    pedidoService = TestBed.inject(PedidoService);
    productService = TestBed.inject(ProductService);
    clienteService = TestBed.inject(ClienteService);
    reporteService = TestBed.inject(ReporteService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('HU07: consulta pedidos del cliente usando su idUsuario y el detalle del pedido', () => {
    let totalPedidos = 0;
    pedidoService.listarPorUsuario(7).subscribe((r) => {
      totalPedidos = r.data.length;
    });
    const reqLista = httpMock.expectOne(`${API_URL}/pedidos?idUsuario=7`);
    expect(reqLista.request.method).toBe('GET');
    reqLista.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: [{ id: 10 }] });
    expect(totalPedidos).toBe(1);

    let lineas = 0;
    pedidoService.obtenerDetalle(10).subscribe((r) => {
      lineas = r.data.length;
    });
    const reqDetalle = httpMock.expectOne(`${API_URL}/pedidos/10/detalle`);
    expect(reqDetalle.request.method).toBe('GET');
    reqDetalle.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: [{ idProducto: 1 }] });
    expect(lineas).toBe(1);
  });

  it('HU09: actualiza el stock de un producto en PUT /productos/{id}/stock', () => {
    let stockRespuesta = -1;
    productService.actualizarStock(3, 150).subscribe((r) => {
      stockRespuesta = r.data?.stock ?? -1;
    });

    const req = httpMock.expectOne(`${API_URL}/productos/3/stock`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ stock: 150 });
    req.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: { id: 3, stock: 150 } });
    expect(stockRespuesta).toBe(150);
  });

  it('HU10: lista todos los pedidos y actualiza el estado enviando idUsuario de sesión', () => {
    pedidoService.listarTodos().subscribe();
    const reqTodos = httpMock.expectOne(`${API_URL}/pedidos`);
    expect(reqTodos.request.method).toBe('GET');
    reqTodos.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: [] });

    let estado = '';
    pedidoService.actualizarEstado(2, 'Preparado', 3).subscribe((r) => {
      estado = r.data?.estado ?? '';
    });
    const reqEstado = httpMock.expectOne(`${API_URL}/pedidos/2/estado`);
    expect(reqEstado.request.method).toBe('PUT');
    expect(reqEstado.request.body).toEqual({ estado: 'Preparado', idUsuario: 3 });
    reqEstado.flush({
      isSuccess: true,
      errorCode: '0000',
      errorMessage: '',
      data: { id: 2, estado: 'Preparado' },
    });
    expect(estado).toBe('Preparado');
  });

  it('HU11: lista clientes y actualiza la línea de crédito en PUT /clientes/{id}/credito', () => {
    clienteService.listar().subscribe();
    const reqClientes = httpMock.expectOne(`${API_URL}/clientes`);
    expect(reqClientes.request.method).toBe('GET');
    reqClientes.flush({ isSuccess: true, errorCode: '0000', errorMessage: '', data: [] });

    let nuevaLinea = 0;
    clienteService.actualizarCredito(1, 2000).subscribe((r) => {
      nuevaLinea = r.data?.lineaCredito ?? 0;
    });
    const reqCredito = httpMock.expectOne(`${API_URL}/clientes/1/credito`);
    expect(reqCredito.request.method).toBe('PUT');
    expect(reqCredito.request.body).toEqual({ lineaCredito: 2000 });
    reqCredito.flush({
      isSuccess: true,
      errorCode: '0000',
      errorMessage: '',
      data: { id: 1, lineaCredito: 2000 },
    });
    expect(nuevaLinea).toBe(2000);
  });

  it('HU12: consulta reportes con parámetros desde y hasta en GET /reportes', () => {
    let pedidos = -1;
    reporteService.obtenerReporte('2026-12-01', '2026-12-31').subscribe((r) => {
      pedidos = r.data?.resumen.pedidos ?? -1;
    });

    const req = httpMock.expectOne(`${API_URL}/reportes?desde=2026-12-01&hasta=2026-12-31`);
    expect(req.request.method).toBe('GET');
    req.flush({
      isSuccess: true,
      errorCode: '0000',
      errorMessage: '',
      data: {
        desde: '2026-12-01',
        hasta: '2026-12-31',
        resumen: { totalVendido: 780, pedidos: 2, ticketPromedio: 390 },
        topProductos: [],
        topClientes: [],
      },
    });
    expect(pedidos).toBe(2);
  });
});
