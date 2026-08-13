import { Schema, model, models, type InferSchemaType } from 'mongoose';
import { CATEGORIAS } from './types';

const ProductoSchema = new Schema(
  {
    codigo: { type: String, required: true, unique: true, index: true },
    nombre: { type: String, required: true, index: 'text' },
    categoria: { type: String, enum: CATEGORIAS, required: true, index: true },
    subcategoria: { type: String },
    marca: { type: String, index: true },
    descripcion: { type: String },
    unidad: { type: String, default: 'pza' }, // pza, kg, ml (metro lineal), m2, lt
    precio: { type: Number, required: true, default: 0 },
    stock: { type: Number, default: 0 },
    imagenUrl: { type: String },
    medidas: {
      largo: Number,
      ancho: Number,
      espesor: Number,
      diametro: Number,
    },
    activo: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type ProductoDoc = InferSchemaType<typeof ProductoSchema>;

export const Producto = models.Producto || model('Producto', ProductoSchema);
