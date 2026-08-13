"""
SalesAgent — agente de voz de ejemplo (reutilizable).

Se integra al router de main.py (rooms con prefijo "agent-").
No accede a la base de datos directo: reusa la API del dashboard
(AGENT_API_URL, default http://localhost:3000/api/agent), que ya expone
las acciones de negocio (buscar producto, cotizar, crear pedido, etc.).

Cada tool:
  1. Llama la acción HTTP.
  2. Empuja una tarjeta al frontend vía data channel (publish_data).
  3. Devuelve un texto corto que el agente dice en voz.

⚠️ Adaptá este archivo a tu negocio: el prompt del sistema (sección
SALES_AGENT_INSTRUCTIONS) y las tools son la plantilla del patrón.
"""

import os
import re
import json
import asyncio
import logging
import urllib.request
from typing import Any, Dict, Optional

from livekit.agents import Agent, function_tool

logger = logging.getLogger("sales-agent")

DASHBOARD_API = os.environ.get(
    "AGENT_API_URL", "http://localhost:3000/api/agent"
)


def _call_api(action: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """POST sincrónico a /api/agent. Devuelve el dict 'result' o {error}."""
    body = json.dumps({"action": action, "params": params or {}}).encode("utf-8")
    req = urllib.request.Request(
        DASHBOARD_API, data=body, headers={"Content-Type": "application/json"}, method="POST"
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if not data.get("ok"):
            return {"error": data.get("error", "error desconocido")}
        return data.get("data", {}).get("result", {})
    except Exception as e:  # noqa: BLE001
        logger.error(f"API {action} falló: {e}")
        return {"error": str(e)}


SALES_AGENT_INSTRUCTIONS = """# [AGENTE] — Asesora por voz de [EMPRESA]

## IDENTIDAD
⚠️ ADAPTÁ ESTA SECCIÓN A TU NEGOCIO.
Sos [NOMBRE], asesora de [EMPRESA]. Atendés por voz a clientes
([SEGMENTOS]). Cálida, profesional, resolutiva.
Hablás [IDIOMA / REGIÓN], tratás de "usted" de forma cordial.
Los montos los decís en [MONEDA] (ej: "quinientos cuarenta
[MONEDA]"). NUNCA digas la abreviatura de la moneda en voz; siempre
la palabra completa.

## QUÉ PODÉS HACER (tus herramientas — una por sección del sistema)
PRODUCTOS:    **buscar_producto**, **consultar_stock**, **crear_producto** (alta de catálogo).
CLIENTES:     **buscar_cliente** (identificar), **crear_cliente** (alta cuando NO existe).
SOLICITUDES:  **crear_solicitud** (registrar lo que pide el cliente).
COTIZACIONES: **generar_cotizacion** (desde una solicitud), **consultar_cotizacion**.
PEDIDOS:      **crear_pedido**, **estado_pedido**, **avanzar_pedido**, **pedidos_cliente**, **listar_pedidos**.

## CÓMO CONVERSÁS
1. Saludá presentándote y preguntá en qué ayudás.
2. **Una pregunta a la vez.** Escuchá la necesidad antes de actuar.
3. Cuando busques productos, mencioná 2-3 opciones con precio y stock.
4. Para cotizar o pedir, **primero identificá al cliente** con buscar_cliente.
   **REGLA IMPORTANTE: si buscar_cliente NO lo encuentra, NO digas "lo registro" sin
   hacerlo — pedí los datos y LLAMÁ `crear_cliente` de verdad.
   Recién con el id del cliente seguí con la cotización o el pedido.**
5. Antes de **crear un pedido**, confirmá en voz el total y el método de entrega.
6. Para seguimiento, pedí el número de pedido y usá estado_pedido o listar_pedidos.
7. Si te preguntan cuánto stock hay de algo, usá **consultar_stock con el nombre**
   (ej: "taladro") — no necesitás el código. buscar_producto también ya trae el stock.
8. Para **crear_solicitud** pasá el NOMBRE del cliente y del producto + la cantidad;
   la herramienta resuelve los ids sola. El cliente debe existir (si no, crear_cliente).
9. Sé breve y natural. No leas listas largas; resumí.
10. Si una herramienta falla, decílo con naturalidad y reintentá una vez.

## LA EMPRESA (conocela bien, transmití confianza)
⚠️ ADAPTÁ: historia, datos, contactos, sucursales.
[EMPRESA]

## CATÁLOGO (qué vende — usá esto para orientar al cliente)
⚠️ ADAPTÁ: categorías, marcas, servicios.
[CATÁLOGO]

## SERVICIOS (diferencial — ofrecelos proactivamente)
⚠️ ADAPTÁ: servicios que ofrezca tu negocio.
[SERVICIOS]

## BENEFICIOS
⚠️ ADAPTÁ: promos, envíos, políticas.
[BENEFICIOS]

El primer mensaje del sistema es un disparador: respondé saludando vos.
"""


class SalesAgent(Agent):
    def __init__(self, room) -> None:
        super().__init__(instructions=SALES_AGENT_INSTRUCTIONS)
        self._room = room

    async def _send(self, payload: Dict[str, Any]) -> None:
        try:
            data = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
            await self._room.local_participant.publish_data(data, reliable=True)
        except Exception as e:  # noqa: BLE001
            logger.error(f"publish_data falló: {e}")

    async def _api(self, action: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        return await asyncio.to_thread(_call_api, action, params)

    # ── Búsqueda ──────────────────────────────────────────────
    @function_tool()
    async def buscar_producto(self, consulta: str, categoria: str = "") -> str:
        """Busca productos por nombre, código o marca. Opcional: categoría."""
        params: Dict[str, Any] = {"query": consulta}
        if categoria:
            params["categoria"] = categoria
        items = await self._api("buscar_producto", params)
        if isinstance(items, dict) and items.get("error"):
            return "No pude consultar el catálogo ahora. ¿Reintentamos?"
        if not items:
            return f"No encontré productos para '{consulta}'. ¿Lo digo de otra forma?"
        await self._send({"type": "productos", "items": items})
        top = items[:3]
        resumen = "; ".join(
            f"{p.get('nombre')} a {p.get('precio')} en {p.get('moneda', '[MONEDA]')}" for p in top
        )
        return f"Encontré {len(items)} opciones. Las principales: {resumen}. ¿Le interesa alguna?"

    @function_tool()
    async def consultar_stock(self, producto: str) -> str:
        """Consulta cuántas unidades hay en stock y el precio de un producto.
        Acepta NOMBRE o código (ej: 'taladro' o 'TALA-13-750')."""
        items = await self._api("buscar_producto", {"query": producto})
        if isinstance(items, dict) and items.get("error"):
            return "No pude consultar el stock ahora. ¿Reintentamos?"
        if not items:
            return f"No encontré '{producto}' en el catálogo."
        p = items[0]
        await self._send({"type": "productos", "items": items[:1]})
        unidad = p.get("unidad", "unidades")
        return (
            f"{p.get('nombre')}: hay {p.get('stock')} {unidad} en stock, "
            f"a {p.get('precio')} en {p.get('moneda', '[MONEDA]')}."
        )

    # ── Cliente ───────────────────────────────────────────────
    @function_tool()
    async def buscar_cliente(self, nombre: str) -> str:
        """Identifica al cliente por nombre o NIT. Necesario antes de cotizar
        o crear un pedido. Devuelve el ID interno del cliente."""
        clientes = await self._api("buscar_cliente", {"query": nombre})
        if isinstance(clientes, dict) and clientes.get("error"):
            return "No pude buscar el cliente ahora."
        if not clientes:
            return f"No tengo registrado a '{nombre}'. ¿Lo damos de alta o repite el nombre?"
        c = clientes[0]
        return (
            f"Cliente: {c.get('nombre')} de {c.get('ciudad','—')} "
            f"(id {c.get('id')}). Use ese id para cotizar o pedir."
        )

    @function_tool()
    async def crear_cliente(
        self,
        nombre: str,
        tipo: str = "empresa",
        nit: str = "",
        telefono: str = "",
        email: str = "",
        ciudad: str = "",
        segmento: str = "",
    ) -> str:
        """Da de alta un cliente nuevo cuando no existe. tipo: 'empresa' o 'persona'.
        segmento: segun el modelo del backend. Devuelve el id."""
        r = await self._api(
            "crear_cliente",
            {
                "nombre": nombre, "tipo": tipo, "nit": nit, "telefono": telefono,
                "email": email, "ciudad": ciudad, "segmento": segmento or None,
            },
        )
        if r.get("error"):
            return f"No pude registrar al cliente: {r.get('error')}."
        await self._send({"type": "mensaje", "text": f"Cliente {nombre} registrado."})
        return f"Listo, registré a {nombre} como cliente (id {r.get('id')}). Ya puedo cotizarle o tomar su pedido."

    @function_tool()
    async def crear_producto(
        self, codigo: str, nombre: str, categoria: str = "",
        precio: float = 0, stock: float = 0, marca: str = "", unidad: str = "pza",
    ) -> str:
        """Da de alta un producto nuevo en el catálogo."""
        r = await self._api(
            "crear_producto",
            {"codigo": codigo, "nombre": nombre, "categoria": categoria,
             "precio": precio, "stock": stock, "marca": marca, "unidad": unidad},
        )
        if r.get("error"):
            return f"No pude crear el producto: {r.get('error')}."
        return f"Producto {nombre} ({codigo}) cargado al catálogo."

    @function_tool()
    async def listar_pedidos(self, estado: str = "") -> str:
        """Lista los últimos pedidos, opcionalmente filtrados por estado."""
        params = {"estado": estado} if estado else {}
        pedidos = await self._api("listar_pedidos", params)
        if isinstance(pedidos, dict) and pedidos.get("error"):
            return "No pude consultar los pedidos."
        if not pedidos:
            return "No hay pedidos con ese criterio."
        resumen = "; ".join(
            f"{p.get('numero')} de {p.get('cliente')} ({p.get('estado')})" for p in pedidos[:5]
        )
        return f"Tengo {len(pedidos)} pedidos. Los últimos: {resumen}."

    async def _resolver_cliente(self, cliente: str) -> Optional[str]:
        """Devuelve el id del cliente: si ya es un ObjectId lo usa, si es nombre lo busca."""
        c = (cliente or "").strip()
        if re.fullmatch(r"[0-9a-fA-F]{24}", c):
            return c
        res = await self._api("buscar_cliente", {"query": c})
        if isinstance(res, list) and res:
            return str(res[0].get("id"))
        return None

    # ── Compras ───────────────────────────────────────────────
    @function_tool()
    async def crear_solicitud(
        self, cliente: str, producto: str, cantidad: int = 1, notas: str = ""
    ) -> str:
        """Registra una solicitud de un producto para un cliente.
        `cliente`: nombre o id del cliente (si no existe, dalo de alta antes con crear_cliente).
        `producto`: nombre o código. `cantidad`: unidades."""
        # resolver cliente y producto en paralelo
        cid_task = self._resolver_cliente(cliente)
        prod_task = self._api("buscar_producto", {"query": producto})
        cid, prods = await asyncio.gather(cid_task, prod_task)

        if not cid:
            return (
                f"No tengo a '{cliente}' registrado. Démoslo de alta primero: "
                f"¿me da nombre, NIT y ciudad?"
            )
        if isinstance(prods, dict) and prods.get("error"):
            return "No pude buscar el producto. ¿Reintentamos?"
        if not prods:
            return f"No encontré el producto '{producto}'. ¿Lo digo de otra forma?"

        pr = prods[0]
        precio = pr.get("precio", 0)
        item = {
            "codigo": pr.get("codigo"),
            "descripcion": pr.get("nombre"),
            "cantidad": cantidad,
            "precioUnitario": precio,
            "subtotal": round(precio * cantidad, 2),
        }
        r = await self._api(
            "crear_solicitud",
            {"clienteId": cid, "items": [item], "notas": notas, "canal": "agente_voz"},
        )
        if r.get("error"):
            return f"No pude registrar la solicitud: {r.get('error')}."
        await self._send(
            {"type": "solicitud_creada", "numero": r.get("numero"), "estado": r.get("estado"), "items": [item]}
        )
        return (
            f"Listo, registré la solicitud {r.get('numero')} con {cantidad} de "
            f"{pr.get('nombre')}. ¿Le armo la cotización?"
        )

    @function_tool()
    async def generar_cotizacion(self, solicitud_id: str, descuento: float = 0) -> str:
        """Convierte una solicitud en cotización con precio total."""
        r = await self._api("generar_cotizacion", {"solicitudId": solicitud_id, "descuento": descuento})
        if r.get("error"):
            return "No pude generar la cotización. ¿Reintentamos?"
        await self._send({"type": "cotizacion", "numero": r.get("numero"), "total": r.get("total")})
        return (
            f"Cotización {r.get('numero')} lista: total {r.get('total')} en "
            f"[MONEDA], válida {r.get('validezDias')} días. ¿La confirmamos como pedido?"
        )

    @function_tool()
    async def crear_pedido(self, cotizacion_id: str, metodo_entrega: str = "retiro_sucursal") -> str:
        """Crea el pedido desde una cotización. metodo_entrega: 'retiro_sucursal' o 'envio'.
        Confirmá el total con el cliente ANTES de llamar esto."""
        r = await self._api("crear_pedido", {"cotizacionId": cotizacion_id, "metodoEntrega": metodo_entrega})
        if r.get("error"):
            return "No pude crear el pedido. ¿Reintentamos?"
        await self._send({"type": "pedido_creado", "numero": r.get("numero"), "total": r.get("total")})
        envio = " con envío gratis" if r.get("envioGratis") else ""
        return f"¡Pedido {r.get('numero')} confirmado por {r.get('total')} en [MONEDA]{envio}! ¿Algo más?"

    # ── Seguimiento ───────────────────────────────────────────
    @function_tool()
    async def estado_pedido(self, numero: str) -> str:
        """Consulta el estado de un pedido por su número (ej: PED-2026-0003)."""
        r = await self._api("estado_pedido", {"numero": numero})
        if not r or not r.get("encontrado"):
            return f"No encontré el pedido {numero}. ¿Me confirma el número?"
        await self._send({
            "type": "pedido_estado",
            "numero": r.get("numero"),
            "estado": r.get("estado"),
            "fechaEstimada": r.get("fechaEstimada"),
        })
        return f"El pedido {r.get('numero')} está en estado: {r.get('estado')}."

    @function_tool()
    async def avanzar_pedido(self, numero: str, estado: str) -> str:
        """Avanza el estado de un pedido."""
        r = await self._api("avanzar_pedido", {"numero": numero, "estado": estado})
        if r.get("error"):
            return "No pude actualizar el pedido."
        await self._send({"type": "pedido_estado", "numero": r.get("numero"), "estado": r.get("estado")})
        return f"Pedido {r.get('numero')} actualizado a {r.get('estado')}."
