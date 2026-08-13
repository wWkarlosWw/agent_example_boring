import { Schema, model, models, type InferSchemaType } from 'mongoose';
import { SEGMENTOS } from './types';

const ClienteSchema = new Schema(
  {
    nombre: { type: String, required: true, index: 'text' },
    tipo: { type: String, enum: ['empresa', 'persona'], default: 'empresa' },
    nit: { type: String, index: true },
    telefono: { type: String },
    email: { type: String },
    ciudad: { type: String, index: true },
    direccion: { type: String },
    segmento: { type: String, enum: SEGMENTOS },
    // Métricas agregadas (se recalculan al crear pedidos)
    totalPedidos: { type: Number, default: 0 },
    totalGastado: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type ClienteDoc = InferSchemaType<typeof ClienteSchema>;

export const Cliente = models.Cliente || model('Cliente', ClienteSchema);
