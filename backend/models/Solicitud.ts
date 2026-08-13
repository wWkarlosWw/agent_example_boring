import { Schema, model, models, type InferSchemaType } from 'mongoose';
import { CANALES, ESTADOS_SOLICITUD, SERVICIOS } from './types';

const ItemSchema = new Schema(
  {
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto' },
    codigo: String,
    descripcion: { type: String, required: true },
    cantidad: { type: Number, required: true, default: 1 },
    precioUnitario: { type: Number, default: 0 },
    subtotal: { type: Number, default: 0 },
  },
  { _id: false },
);

const ServicioSchema = new Schema(
  {
    tipo: { type: String, enum: SERVICIOS, required: true },
    especificacion: { type: String, required: true },
    precio: { type: Number, default: 0 },
  },
  { _id: false },
);

const SolicitudSchema = new Schema(
  {
    numero: { type: String, required: true, unique: true, index: true },
    cliente: { type: Schema.Types.ObjectId, ref: 'Cliente', required: true, index: true },
    items: { type: [ItemSchema], default: [] },
    servicios: { type: [ServicioSchema], default: [] },
    notas: String,
    canal: { type: String, enum: CANALES, default: 'web' },
    estado: { type: String, enum: ESTADOS_SOLICITUD, default: 'nueva', index: true },
  },
  { timestamps: true },
);

export type SolicitudDoc = InferSchemaType<typeof SolicitudSchema>;

export const Solicitud = models.Solicitud || model('Solicitud', SolicitudSchema);
export { ItemSchema, ServicioSchema };
