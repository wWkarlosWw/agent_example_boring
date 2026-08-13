// ─── Enums / uniones compartidas ──────────────────────────────
// ⚠️ Ejemplo de un negocio de materiales (acero/soldadura/EPP).
// Adaptá las categorías, segmentos y servicios a tu dominio.

export const CATEGORIAS = [
  'Aceros',
  'Soldadura',
  'Máquinas y Herramientas',
  'Abrasivos',
  'EPP',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const SEGMENTOS = ['Industrial', 'Agropecuario', 'Construcción'] as const;
export type Segmento = (typeof SEGMENTOS)[number];

export const CANALES = ['agente_voz', 'whatsapp', 'web', 'mostrador'] as const;
export type Canal = (typeof CANALES)[number];

export const ESTADOS_SOLICITUD = [
  'nueva',
  'en_revision',
  'cotizada',
  'rechazada',
] as const;
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number];

export const ESTADOS_COTIZACION = [
  'borrador',
  'enviada',
  'aceptada',
  'rechazada',
  'vencida',
] as const;
export type EstadoCotizacion = (typeof ESTADOS_COTIZACION)[number];

export const ESTADOS_PEDIDO = [
  'pendiente',
  'confirmado',
  'en_preparacion',
  'listo',
  'en_camino',
  'entregado',
  'cancelado',
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

export const SERVICIOS = [
  'corte_guillotina',
  'plegado',
  'cilindrado',
  'corte_cnc',
  'oxicorte',
  'soldadura',
  'perforado',
] as const;
export type TipoServicio = (typeof SERVICIOS)[number];

export const METODOS_ENTREGA = ['retiro_sucursal', 'envio'] as const;
export type MetodoEntrega = (typeof METODOS_ENTREGA)[number];

// ─── DTOs planos (lo que devuelve la API al frontend / agente) ──

export interface ProductoDTO {
  _id: string;
  codigo: string;
  nombre: string;
  categoria: Categoria;
  subcategoria?: string;
  marca?: string;
  descripcion?: string;
  unidad: string;
  precio: number;
  stock: number;
  imagenUrl?: string;
  medidas?: { largo?: number; ancho?: number; espesor?: number; diametro?: number };
  activo: boolean;
  createdAt: string;
}

export interface ClienteDTO {
  _id: string;
  nombre: string;
  tipo: 'empresa' | 'persona';
  nit?: string;
  telefono?: string;
  email?: string;
  ciudad?: string;
  direccion?: string;
  segmento?: Segmento;
  totalPedidos?: number;
  totalGastado?: number;
  createdAt: string;
}

export interface LineaItem {
  productoId?: string;
  codigo?: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface LineaServicio {
  tipo: TipoServicio;
  especificacion: string;
  precio?: number;
}

export interface SolicitudDTO {
  _id: string;
  numero: string;
  cliente: { _id: string; nombre: string } | string;
  items: LineaItem[];
  servicios: LineaServicio[];
  notas?: string;
  canal: Canal;
  estado: EstadoSolicitud;
  createdAt: string;
}

export interface CotizacionDTO {
  _id: string;
  numero: string;
  solicitudId?: string;
  cliente: { _id: string; nombre: string } | string;
  items: LineaItem[];
  servicios: LineaServicio[];
  subtotal: number;
  descuento: number;
  total: number;
  validezDias: number;
  estado: EstadoCotizacion;
  createdAt: string;
}

export interface HistorialEstado {
  estado: EstadoPedido;
  fecha: string;
  nota?: string;
}

export interface PedidoDTO {
  _id: string;
  numero: string;
  cotizacionId?: string;
  cliente: { _id: string; nombre: string } | string;
  items: LineaItem[];
  servicios: LineaServicio[];
  total: number;
  estado: EstadoPedido;
  sucursal: string;
  metodoEntrega: MetodoEntrega;
  envioGratis: boolean;
  historial: HistorialEstado[];
  fechaEstimada?: string;
  createdAt: string;
}
