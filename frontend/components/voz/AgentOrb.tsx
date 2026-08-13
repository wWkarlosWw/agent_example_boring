'use client';

import { motion } from 'framer-motion';
import { Mic, Loader2, Check } from 'lucide-react';
import type { OnboardingState } from '@/hooks/useVoiceAgent';

const Y = '#ffe500';

export function AgentOrb({
  state,
  audioLevel = 0,
}: {
  state: OnboardingState;
  audioLevel?: number;
}) {
  const active = state === 'listening' || state === 'speaking' || state === 'processing';
  const speaking = state === 'speaking';
  const listening = state === 'listening';
  const lvl = Math.min(audioLevel * 2.4, 1);

  return (
    <div className="relative flex h-[300px] w-[300px] items-center justify-center select-none">
      {/* Glow ambiente */}
      <motion.div
        className="absolute h-[300px] w-[300px] rounded-full"
        style={{
          background: `radial-gradient(circle, ${Y}55 0%, ${Y}18 35%, transparent 68%)`,
        }}
        animate={{
          scale: active ? [1, 1.12 + lvl * 0.25, 1] : [1, 1.06, 1],
          opacity: active ? 0.95 : 0.6,
        }}
        transition={{ duration: active ? 1.6 : 4, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Radar pulses (escuchando) */}
      {listening &&
        [0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute rounded-full border"
            style={{ borderColor: `${Y}66` }}
            initial={{ width: 150, height: 150, opacity: 0.5 }}
            animate={{ width: 290, height: 290, opacity: 0 }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut', delay: i * 0.8 }}
          />
        ))}

      {/* Anillo punteado externo rotando */}
      <motion.svg
        viewBox="0 0 260 260"
        className="absolute h-[260px] w-[260px]"
        animate={{ rotate: 360 }}
        transition={{ duration: speaking ? 14 : 40, repeat: Infinity, ease: 'linear' }}
      >
        <circle
          cx="130"
          cy="130"
          r="124"
          fill="none"
          stroke={`${Y}40`}
          strokeWidth="1.5"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
      </motion.svg>

      {/* Anillo medio rotando inverso */}
      <motion.svg
        viewBox="0 0 220 220"
        className="absolute h-[220px] w-[220px]"
        animate={{ rotate: -360 }}
        transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
      >
        <circle
          cx="110"
          cy="110"
          r="104"
          fill="none"
          stroke={`${Y}22`}
          strokeWidth="1"
          strokeDasharray="40 18"
        />
      </motion.svg>

      {/* Núcleo de vidrio */}
      <motion.div
        className="relative flex h-[150px] w-[150px] items-center justify-center rounded-full"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${Y} 0%, #e6b800 45%, #8a6d00 100%)`,
          boxShadow: `0 0 50px ${Y}66, 0 0 110px ${Y}33, inset 0 4px 20px rgba(255,255,255,.45), inset 0 -10px 24px rgba(0,0,0,.35)`,
        }}
        animate={{
          scale: active ? 1 + lvl * 0.14 : [1, 1.04, 1],
        }}
        transition={
          active
            ? { type: 'spring', stiffness: 200, damping: 14 }
            : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        {/* Reflejo espejo */}
        <div
          className="absolute left-6 top-5 h-10 w-16 rounded-full opacity-60"
          style={{ background: 'radial-gradient(ellipse, rgba(255,255,255,.9), transparent 70%)' }}
        />

        {/* Onda de barras (hablando) */}
        {speaking ? (
          <div className="flex items-end gap-[3px]">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <motion.span
                key={i}
                className="w-[4px] rounded-full bg-black/80"
                animate={{
                  height: [
                    8 + (i % 3) * 4,
                    18 + lvl * 26 + ((i * 7) % 16),
                    8 + (i % 2) * 6,
                  ],
                }}
                transition={{
                  duration: 0.5 + (i % 4) * 0.12,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />
            ))}
          </div>
        ) : state === 'connecting' ? (
          <Loader2 size={40} className="animate-spin text-black/80" strokeWidth={2.4} />
        ) : state === 'complete' ? (
          <Check size={44} className="text-black/85" strokeWidth={3} />
        ) : (
          <Mic size={42} className="text-black/85" strokeWidth={2.4} />
        )}
      </motion.div>
    </div>
  );
}
