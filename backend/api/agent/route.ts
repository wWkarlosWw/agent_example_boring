import { type NextRequest } from 'next/server';
import { connectDB } from '../../lib/mongo';
import { Producto } from '../../models/Producto';
import { Cliente } from '../../models/Cliente';
import { Solicitud } from '../../models/Solicitud';
import { Cotizacion } from '../../models/Cotizacion';
import { Pedido } from '../../models/Pedido';
import { ok, fail, plain, nextNumero, calcularTotales } from '../../lib/api';

/**
 * Endpoint único de acciones para el agente de voz (LiveKit + LLM).
 * El agente llama POST /api/agent con { action, params }.
 * Cada acción mapea 1:1 a un "function tool" del agente (sales_agent.py).
 *
 * Catálogo de acciones (para registrar como tools en sales_agent.py):
 *  PRODUCTOS:   buscar_producto {query,categoria?} · consultar_stock {codigo}
 *               crear_producto {codigo,nombre,categoria,precio,...}
 *  CLIENTES:    buscar_cliente {query} · crear_cliente {nombre,nit?,...}
 *  SOLICITUDES: crear_solicitud {clienteId,items[],servicios[],notas?}
 *               listar_solicitudes {estado?}
 *  COTIZACIONES:generar_cotizacion {solicitudId,descuento?} · consultar_cotizacion {numero}
 *               listar_cotizaciones {estado?}
 *  PEDIDOS:     crear_pedido {cotizacionId,metodoEntrega?} · estado_pedido {numero}
 *               pedidos_cliente {clienteId} · avanzar_pedido {numero,estado,nota?}
 *               listar_pedidos {estado?}
 *  GENERAL:     resumen {}
 */

type Action = (params: Record<string, unknown>) => Promise<unknown>;

const acciones: Record<string, Action> = {
  async buscar_producto(p) {
    const q = String(p.query || '').trim();
    const filter: Record<string, unknown> = { activo: true };
    if (p.categoria) filter.categoria = p.categoria;
    if (q)
      filter.$or = [
        { nombre: { $regex: q, $options: 'i' } },
        { codigo: { $regex: q, $options: 'i' } },
        { marca: { $regex: q, $options: 'i' } },
      ];
    const docs = await Producto.find(filter).limit(8).lean();
    return plain(docs).map((d: Record<string, unknown>) => ({
      codigo: d.codigo,
      nombre: d.nombre,
      marca: d.marca,
      precio: d.precio,
      unidad: d.unidad,
      stock: d.stock,
      categoria: d.categoria,
    }));
  },

  async consultar_stock(p) {
    const doc = await Producto.findOne({ codigo: p.codigo }).lean();
    if (!doc) return { encontrado: false };
    const d = plain<Record<string, unknown>>(doc);
    return {
      encontrado: true,
      nombre: d.nombre,
      stock: d.stock,
      precio: d.precio,
      disponible: (d.stock as number) > 0,
    };
  },

  async buscar_cliente(p) {
    const q = String(p.query || '').trim();
    const docs = await Cliente.find({
      $or: [
        { nombre: { $regex: q, $options: 'i' } },
        { nit: { $regex: q, $options: 'i' } },
      ],
    })
      .limit(5)
      .lean();
    return plain(docs).map((d: Record<string, unknown>) => ({
      id: d._id,
      nombre: d.nombre,
      nit: d.nit,
      ciudad: d.ciudad,
      segmento: d.segmento,
    }));
  },

  async crear_cliente(p) {
    if (!p.nombre) return { error: 'Falta el nombre del cliente' };
    const doc = await Cliente.create({
      nombre: p.nombre,
      tipo: p.tipo || 'empresa',
      nit: p.nit,
      telefono: p.telefono,
      email: p.email,
      ciudad: p.ciudad,
      direccion: p.direccion,
      segmento: p.segmento,
    });
    return { id: doc._id, nombre: doc.nombre, creado: true };
  },

  async crear_producto(p) {
    if (!p.codigo || !p.nombre) return { error: 'Faltan código o nombre' };
    const doc = await Producto.create({
      codigo: p.codigo,
      nombre: p.nombre,
      categoria: p.categoria || 'Aceros',
      marca: p.marca,
      precio: Number(p.precio) || 0,
      stock: Number(p.stock) || 0,
      unidad: p.unidad || 'pza',
      descripcion: p.descripcion,
    });
    return { id: doc._id, codigo: doc.codigo, creado: true };
  },

  async listar_solicitudes(p) {
    const filter: Record<string, unknown> = {};
    if (p.estado) filter.estado = p.estado;
    const docs = await Solicitud.find(filter)
      .populate('cliente', 'nombre')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return plain(docs).map((d: Record<string, unknown>) => ({
      numero: d.numero,
      cliente: (d.cliente as { nombre?: string })?.nombre,
      estado: d.estado,
    }));
  },

  async listar_cotizaciones(p) {
    const filter: Record<string, unknown> = {};
    if (p.estado) filter.estado = p.estado;
    const docs = await Cotizacion.find(filter)
      .populate('cliente', 'nombre')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return plain(docs).map((d: Record<string, unknown>) => ({
      numero: d.numero,
      cliente: (d.cliente as { nombre?: string })?.nombre,
      total: d.total,
      estado: d.estado,
    }));
  },

  async listar_pedidos(p) {
    const filter: Record<string, unknown> = {};
    if (p.estado) filter.estado = p.estado;
    const docs = await Pedido.find(filter)
      .populate('cliente', 'nombre')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return plain(docs).map((d: Record<string, unknown>) => ({
      numero: d.numero,
      cliente: (d.cliente as { nombre?: string })?.nombre,
      total: d.total,
      estado: d.estado,
    }));
  },

  async crear_solicitud(p) {
    calcularTotales(p.items as never[], p.servicios as never[]);
    const numero = await nextNumero(Solicitud, 'SOL');
    const doc = await Solicitud.create({
      numero,
      cliente: p.clienteId,
      items: p.items || [],
      servicios: p.servicios || [],
      notas: p.notas,
      canal: p.canal || 'agente_voz',
      estado: 'nueva',
    });
    return { numero: doc.numero, id: doc._id, estado: doc.estado };
  },

  async generar_cotizacion(p) {
    const sol = await Solicitud.findById(p.solicitudId).lean();
    if (!sol) return { error: 'Solicitud no encontrada' };
    const s = plain<Record<string, unknown>>(sol);
    const { subtotal, total } = calcularTotales(
      s.items as never[],
      s.servicios as never[],
      (p.descuento as number) || 0,
    );
    const numero = await nextNumero(Cotizacion, 'COT');
    const cot = await Cotizacion.create({
      numero,
      solicitudId: s._id,
      cliente: s.cliente,
      items: s.items,
      servicios: s.servicios,
      subtotal,
      descuento: p.descuento || 0,
      total,
      estado: 'enviada',
    });
    await Solicitud.findByIdAndUpdate(s._id, { estado: 'cotizada' });
    return { numero: cot.numero, id: cot._id, total: cot.total, validezDias: cot.validezDias };
  },

  async consultar_cotizacion(p) {
    const doc = await Cotizacion.findOne({ numero: p.numero })
      .populate('cliente', 'nombre')
      .lean();
    if (!doc) return { encontrada: false };
    return plain(doc);
  },

  async crear_pedido(p) {
    const cot = await Cotizacion.findById(p.cotizacionId).lean();
    if (!cot) return { error: 'Cotización no encontrada' };
    const c = plain<Record<string, unknown>>(cot);
    const numero = await nextNumero(Pedido, 'PED');
    const metodoEntrega = (p.metodoEntrega as string) || 'retiro_sucursal';
    const total = c.total as number;
    const ped = await Pedido.create({
      numero,
      cotizacionId: c._id,
      cliente: c.cliente,
      items: c.items,
      servicios: c.servicios,
      total,
      estado: 'confirmado',
      metodoEntrega,
      sucursal: p.sucursal || 'Sucursal Central',
      envioGratis: total >= 500 && metodoEntrega === 'envio',
      historial: [{ estado: 'confirmado', fecha: new Date() }],
    });
    await Cotizacion.findByIdAndUpdate(c._id, { estado: 'aceptada' });
    await Cliente.findByIdAndUpdate(c.cliente, {
      $inc: { totalPedidos: 1, totalGastado: total },
    });
    return {
      numero: ped.numero,
      id: ped._id,
      total: ped.total,
      envioGratis: ped.envioGratis,
      estado: ped.estado,
    };
  },

  async estado_pedido(p) {
    const doc = await Pedido.findOne({ numero: p.numero })
      .populate('cliente', 'nombre')
      .lean();
    if (!doc) return { encontrado: false };
    const d = plain<Record<string, unknown>>(doc);
    return {
      encontrado: true,
      numero: d.numero,
      estado: d.estado,
      total: d.total,
      sucursal: d.sucursal,
      metodoEntrega: d.metodoEntrega,
      fechaEstimada: d.fechaEstimada,
      historial: d.historial,
    };
  },

  async pedidos_cliente(p) {
    const docs = await Pedido.find({ cliente: p.clienteId })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return plain(docs).map((d: Record<string, unknown>) => ({
      numero: d.numero,
      estado: d.estado,
      total: d.total,
      createdAt: d.createdAt,
    }));
  },

  async avanzar_pedido(p) {
    const doc = await Pedido.findOneAndUpdate(
      { numero: p.numero },
      {
        estado: p.estado,
        $push: { historial: { estado: p.estado, fecha: new Date(), nota: p.nota } },
      },
      { new: true },
    ).lean();
    if (!doc) return { error: 'Pedido no encontrado' };
    const d = plain<Record<string, unknown>>(doc);
    return { numero: d.numero, estado: d.estado };
  },

  async resumen() {
    const [productos, clientes, solicitudes, cotizaciones, pedidosActivos] =
      await Promise.all([
        Producto.countDocuments({ activo: true }),
        Cliente.countDocuments(),
        Solicitud.countDocuments({ estado: { $in: ['nueva', 'en_revision'] } }),
        Cotizacion.countDocuments({ estado: { $in: ['borrador', 'enviada'] } }),
        Pedido.countDocuments({ estado: { $nin: ['entregado', 'cancelado'] } }),
      ]);
    return {
      productos_activos: productos,
      clientes: clientes,
      solicitudes_pendientes: solicitudes,
      cotizaciones_abiertas: cotizaciones,
      pedidos_en_curso: pedidosActivos,
    };
  },
};

export async function POST(req: NextRequest) {
  await connectDB();
  try {
    const { action, params } = await req.json();
    const fn = acciones[action];
    if (!fn) return fail(`Acción desconocida: ${action}. Disponibles: ${Object.keys(acciones).join(', ')}`, 404);
    const result = await fn(params || {});
    return ok({ action, result });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

/** GET devuelve el catálogo de acciones (útil para introspección del agente). */
export async function GET() {
  return ok({ acciones: Object.keys(acciones) });
}
