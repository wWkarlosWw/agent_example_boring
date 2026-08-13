'use client';

import { motion } from 'framer-motion';
import { Mic, MicOff, X } from 'lucide-react';
import type { OnboardingState } from '@/hooks/useVoiceAgent';

interface VoiceControlsProps {
  state: OnboardingState;
  isMuted: boolean;
  onToggleMute: () => void;
  onEndSession: () => void;
}

export default function VoiceControls({
  state,
  isMuted,
  onToggleMute,
  onEndSession,
}: VoiceControlsProps) {
  if (state === 'ready' || state === 'complete') return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="fixed bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-3"
    >
      {/* Mute button */}
      <motion.button
        onClick={onToggleMute}
        className={`relative flex items-center justify-center w-12 h-12 rounded-full border transition-all duration-300 cursor-pointer ${
          isMuted
            ? 'bg-white text-black border-white/20'
            : 'bg-white/10 border-white/10 text-white/60 hover:bg-white/15 hover:text-white'
        }`}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        title={isMuted ? 'Activar microfono' : 'Silenciar'}
      >
        {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
      </motion.button>

      {/* State pill */}
      <div className="flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-white/[0.05] backdrop-blur-xl border border-white/[0.08]">
        <motion.div
          className={`w-1.5 h-1.5 rounded-full ${
            state === 'listening'
              ? 'bg-white'
              : state === 'processing'
              ? 'bg-white/50'
              : state === 'speaking'
              ? 'bg-white/70'
              : 'bg-white/20'
          }`}
          animate={
            state === 'listening'
              ? { scale: [1, 1.5, 1], opacity: [1, 0.6, 1] }
              : state === 'processing'
              ? { opacity: [0.3, 0.8, 0.3] }
              : {}
          }
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <span className="text-[12px] text-white/40 font-medium min-w-[70px] text-center tracking-wide">
          {state === 'listening' && 'Escuchando'}
          {state === 'processing' && 'Pensando'}
          {state === 'speaking' && 'Hablando'}
          {state === 'connecting' && 'Conectando'}
        </span>
      </div>

      {/* End session */}
      <motion.button
        onClick={onEndSession}
        className="flex items-center justify-center w-12 h-12 rounded-full bg-white/[0.05] border border-white/[0.08] text-white/30 hover:bg-white/10 hover:text-white/60 transition-all duration-300 cursor-pointer"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        title="Terminar"
      >
        <X size={18} />
      </motion.button>
    </motion.div>
  );
}
