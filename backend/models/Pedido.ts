import { Schema, model, models, type InferSchemaType } from 'mongoose';
import { ESTADOS_PEDIDO, METODOS_ENTREGA } from './types';
import { ItemSchema, ServicioSchema } from './Solicitud';

const HistorialSchema = new Schema(
  {
    estado: { type: String, enum: ESTADOS_PEDIDO, required: true },
    fecha: { type: Date, default: Date.now },
    nota: String,
  },
  { _id: false },
);

const PedidoSchema = new Schema(
  {
    numero: { type: String, required: true, unique: true, index: true },
    cotizacionId: { type: Schema.Types.ObjectId, ref: 'Cotizacion', index: true },
    cliente: { type: Schema.Types.ObjectId, ref: 'Cliente', required: true, index: true },
    items: { type: [ItemSchema], default: [] },
    servicios: { type: [ServicioSchema], default: [] },
    total: { type: Number, default: 0 },
    estado: { type: String, enum: ESTADOS_PEDIDO, default: 'pendiente', index: true },
    sucursal: { type: String, default: 'Sucursal Central' },
    metodoEntrega: { type: String, enum: METODOS_ENTREGA, default: 'retiro_sucursal' },
    envioGratis: { type: Boolean, default: false },
    historial: { type: [HistorialSchema], default: [] },
    fechaEstimada: { type: Date },
  },
  { timestamps: true },
);

export type PedidoDoc = InferSchemaType<typeof PedidoSchema>;

export const Pedido = models.Pedido || model('Pedido', PedidoSchema);
