import { Schema, model, models, type InferSchemaType } from 'mongoose';
import { ESTADOS_COTIZACION } from './types';
import { ItemSchema, ServicioSchema } from './Solicitud';

const CotizacionSchema = new Schema(
  {
    numero: { type: String, required: true, unique: true, index: true },
    solicitudId: { type: Schema.Types.ObjectId, ref: 'Solicitud', index: true },
    cliente: { type: Schema.Types.ObjectId, ref: 'Cliente', required: true, index: true },
    items: { type: [ItemSchema], default: [] },
    servicios: { type: [ServicioSchema], default: [] },
    subtotal: { type: Number, default: 0 },
    descuento: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    validezDias: { type: Number, default: 15 },
    estado: { type: String, enum: ESTADOS_COTIZACION, default: 'borrador', index: true },
  },
  { timestamps: true },
);

export type CotizacionDoc = InferSchemaType<typeof CotizacionSchema>;

export const Cotizacion = models.Cotizacion || model('Cotizacion', CotizacionSchema);
