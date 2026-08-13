import { NextResponse } from 'next/server';

/** Convierte un doc de Mongoose (lean o no) a JSON plano serializable. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function plain<T = any>(doc: unknown): T {
  return JSON.parse(JSON.stringify(doc));
}

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Genera el siguiente número correlativo tipo PREFIJO-AÑO-0001. */
export async function nextNumero(
  model: { countDocuments: () => Promise<number> },
  prefijo: string,
): Promise<string> {
  const count = await model.countDocuments();
  const year = new Date().getFullYear();
  return `${prefijo}-${year}-${String(count + 1).padStart(4, '0')}`;
}

/** Recalcula subtotales / totales de un conjunto de líneas + servicios. */
export function calcularTotales(
  items: { cantidad: number; precioUnitario: number; subtotal?: number }[] = [],
  servicios: { precio?: number }[] = [],
  descuento = 0,
) {
  for (const it of items) {
    it.subtotal = +(it.cantidad * it.precioUnitario).toFixed(2);
  }
  const subItems = items.reduce((a, b) => a + (b.subtotal || 0), 0);
  const subServ = servicios.reduce((a, b) => a + (b.precio || 0), 0);
  const subtotal = +(subItems + subServ).toFixed(2);
  const total = +(subtotal - descuento).toFixed(2);
  return { subtotal, total };
}
