'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Mic, Phone, FileText, Package, Truck, Inbox, MessageSquare, Sparkles, Radio } from 'lucide-react';
import { AgentOrb } from '@/components/voz/AgentOrb';
import VoiceControls from '@/components/voz/VoiceControls';
import { useVoiceAgent, type VozResult } from '@/hooks/useVoiceAgent';
import { formatMoney } from '@/lib/utils';

const ESTADO_LABEL: Record<string, string> = {
  ready: 'Tocá para hablar con la asesora',
  connecting: 'Conectando…',
  listening: 'Te escucho…',
  processing: 'Pensando…',
  speaking: 'La asesora está hablando…',
  complete: 'Sesión finalizada',
  loading: 'Cargando…',
};

const ESTADO_DOT: Record<string, string> = {
  ready: 'var(--color-ink-faint)',
  connecting: '#fbbf24',
  listening: '#ffe500',
  processing: '#fbbf24',
  speaking: '#34d399',
  complete: 'var(--color-ink-faint)',
};

export default function AgentePage() {
  const { state, audioLevel, results, muted, error, start, toggleMute, endSession, restart } =
    useVoiceAgent();

  const activo = state !== 'ready' && state !== 'complete';

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
      {/* ── Hero del agente ── */}
      <div className="relative flex min-h-[640px] flex-col overflow-hidden rounded-[26px] border border-white/10">
        {/* Fondo cinematográfico */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 50% 118%, rgba(255,229,0,.20) 0%, transparent 55%), linear-gradient(180deg, #0c0f14 0%, #0a0c10 100%)',
          }}
        />
        <div className="pointer-events-none absolute -left-24 top-10 h-64 w-64 rounded-full bg-[#ffe500]/10 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.6) 1px, transparent 1px)', backgroundSize: '22px 22px' }}
        />

        {/* Encabezado */}
        <div className="relative z-10 p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-brand)]">
            <Sparkles size={14} /> Agente vendedor · voz
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Asesora virtual</h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--color-ink-soft)]">
            Asistente de ventas por voz. Busca productos, arma cotizaciones, registra
            clientes y hace seguimiento de pedidos — en tiempo real.
          </p>
        </div>

        {/* Orbe centrado */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
          <button
            onClick={state === 'ready' ? start : undefined}
            className={state === 'ready' ? 'cursor-pointer outline-none' : 'cursor-default outline-none'}
            aria-label="Hablar con la asesora"
          >
            <AgentOrb state={state} audioLevel={audioLevel} />
          </button>

          <div className="mt-5 flex items-center gap-2">
            <motion.span
              className="h-2 w-2 rounded-full"
              style={{ background: ESTADO_DOT[state] }}
              animate={{ opacity: activo ? [1, 0.3, 1] : 1 }}
              transition={{ duration: 1.2, repeat: Infinity }}
            />
            <span className="text-sm font-medium text-[var(--color-ink-soft)]">
              {ESTADO_LABEL[state]}
            </span>
          </div>
        </div>

        {/* Acción inferior */}
        <div className="relative z-10 flex flex-col items-center gap-3 p-8">
          {state === 'ready' && (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={start}
              className="flex items-center gap-2 rounded-full bg-[var(--color-brand)] px-7 py-3.5 text-sm font-bold text-black shadow-[0_0_30px_rgba(255,229,0,.4)] transition hover:bg-[var(--color-brand-600)]"
            >
              <Mic size={18} /> Iniciar conversación
            </motion.button>
          )}
          {state === 'complete' && (
            <button
              onClick={restart}
              className="flex items-center gap-2 rounded-full border border-white/15 px-6 py-3 text-sm font-semibold transition hover:bg-white/5"
            >
              <Phone size={16} /> Nueva conversación
            </button>
          )}
          {error && (
            <p className="max-w-sm rounded-xl bg-[var(--color-danger-bg)] px-4 py-2 text-center text-xs text-[var(--color-danger)]">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* ── Feed de resultados ── */}
      <div className="card flex max-h-[640px] flex-col p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio size={16} className="text-[var(--color-brand)]" />
            <h2 className="text-base font-semibold">Resultados en vivo</h2>
          </div>
          <span className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink-soft)]">
            {results.length}
          </span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto scrollbar-thin pr-1">
          {results.length === 0 && (
            <div className="flex h-full min-h-[440px] flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-surface-muted)]">
                <MessageSquare size={24} className="text-[var(--color-ink-faint)]" />
              </div>
              <p className="max-w-[240px] text-sm leading-relaxed text-[var(--color-ink-faint)]">
                Lo que la asesora busque o gestione aparece acá: productos, cotizaciones,
                clientes y estado de pedidos.
              </p>
            </div>
          )}
          <AnimatePresence initial={false}>
            {results.map((r) => (
              <motion.div
                key={r.id}
                layout
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 backdrop-blur-sm"
              >
                <ResultCard r={r} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {activo && (
          <VoiceControls
            state={state}
            isMuted={muted}
            onToggleMute={toggleMute}
            onEndSession={endSession}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ResultCard({ r }: { r: VozResult }) {
  const p = (r.payload || {}) as Record<string, unknown>;

  const Icon =
    r.kind === 'cotizacion'
      ? FileText
      : r.kind === 'productos'
        ? Package
        : r.kind === 'pedido_estado' || r.kind === 'pedido_creado'
          ? Truck
          : r.kind === 'solicitud_creada'
            ? Inbox
            : MessageSquare;

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-brand-50)] text-[var(--color-brand)]">
          <Icon size={15} />
        </span>
        <span className="text-sm font-semibold">{r.titulo || 'Mensaje'}</span>
      </div>

      {r.kind === 'productos' && Array.isArray(p.items) && (
        <ul className="space-y-1.5">
          {(p.items as Record<string, unknown>[]).slice(0, 6).map((it, i) => (
            <li key={i} className="flex items-center justify-between text-sm">
              <span className="text-[var(--color-ink-soft)]">
                {String(it.nombre)} {it.marca ? `· ${it.marca}` : ''}
              </span>
              <span className="font-semibold text-[var(--color-brand)]">
                {formatMoney(Number(it.precio) || 0)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {(r.kind === 'cotizacion' || r.kind === 'pedido_creado') && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-[var(--color-ink-soft)]">
            {Number((p.items as unknown[])?.length) || 0} ítems
          </span>
          <span className="text-lg font-bold text-[var(--color-brand)]">
            {formatMoney(Number(p.total) || 0)}
          </span>
        </div>
      )}

      {r.kind === 'solicitud_creada' && (
        <p className="text-sm text-[var(--color-ink-soft)]">
          Registrada · estado <span className="text-[var(--color-ink)]">{String(p.estado || 'nueva')}</span>
        </p>
      )}

      {r.kind === 'pedido_estado' && (
        <div className="text-sm">
          <p className="text-[var(--color-ink-soft)]">
            Estado: <span className="font-semibold text-[var(--color-brand)]">{String(p.estado || '—')}</span>
          </p>
          {p.fechaEstimada ? (
            <p className="text-xs text-[var(--color-ink-faint)]">Entrega estimada: {String(p.fechaEstimada)}</p>
          ) : null}
        </div>
      )}

      {r.kind === 'mensaje' && <p className="text-sm text-[var(--color-ink-soft)]">{r.texto}</p>}
    </div>
  );
}
