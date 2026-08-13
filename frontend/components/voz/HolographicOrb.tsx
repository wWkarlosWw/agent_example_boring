'use client';

import { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { OnboardingState } from '@/hooks/useVoiceAgent';

interface HolographicOrbProps {
  state: OnboardingState;
  audioLevel?: number;
  onClickOrb?: () => void;
}

// Segmented arcs rotating along the perimeter
function PerimeterSegments({ state, audioLevel }: { state: OnboardingState; audioLevel: number }) {
  const isActive = state === 'listening' || state === 'speaking';
  const isProcessing = state === 'processing';
  const isLoading = state === 'loading';

  const rings = useMemo(
    () => [
      { radius: 150, segments: 12, gapRatio: 0.4, strokeWidth: 1.8, speed: 20, opacity: 0.45, reverse: false },
      { radius: 170, segments: 18, gapRatio: 0.55, strokeWidth: 1, speed: 28, opacity: 0.25, reverse: true },
    ],
    []
  );

  return (
    <div className="absolute" style={{ width: 400, height: 400 }}>
      <svg viewBox="0 0 400 400" className="w-full h-full" style={{ overflow: 'visible' }}>
        {rings.map((ring, ri) => {
          const dynamicRadius = isActive
            ? ring.radius + audioLevel * 20
            : isProcessing
            ? ring.radius + 3
            : ring.radius;
          const circumference = 2 * Math.PI * dynamicRadius;
          const segLen = circumference / ring.segments;
          const dash = segLen * (1 - ring.gapRatio);
          const gap = segLen * ring.gapRatio;
          const dynamicOpacity = isLoading
            ? ring.opacity * 0.2
            : isActive
            ? ring.opacity + audioLevel * 0.2
            : isProcessing
            ? ring.opacity + 0.06
            : ring.opacity;
          const speed = isLoading
            ? ring.speed * 1.5
            : isActive
            ? ring.speed * 0.5
            : isProcessing
            ? ring.speed * 0.25
            : ring.speed;

          return (
            <circle
              key={ri}
              cx="200"
              cy="200"
              r={dynamicRadius}
              fill="none"
              stroke="rgba(0,0,0,0.8)"
              strokeWidth={ring.strokeWidth}
              strokeDasharray={`${dash} ${gap}`}
              strokeLinecap="round"
              opacity={dynamicOpacity}
              style={{
                transformOrigin: 'center',
                animation: `orbSpin ${speed}s linear infinite ${ring.reverse ? 'reverse' : ''}`,
                transition: 'opacity 0.5s, r 0.3s',
              }}
            />
          );
        })}
      </svg>
    </div>
  );
}

// Elegant orbital rings with varying tilts
function OrbitalRings({ state, audioLevel }: { state: OnboardingState; audioLevel: number }) {
  const isActive = state === 'listening' || state === 'speaking';
  const isProcessing = state === 'processing';
  const isLoading = state === 'loading';

  const rings = [
    { size: 288, opacity: 0.12, tiltX: 0, tiltZ: 0, speed: 20, reverse: false, dash: false },
    { size: 310, opacity: 0.08, tiltX: 65, tiltZ: 20, speed: 14, reverse: true, dash: true },
    { size: 340, opacity: 0.06, tiltX: 75, tiltZ: -18, speed: 18, reverse: false, dash: true },
  ];

  return (
    <>
      {rings.map((ring, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: ring.size,
            height: ring.size,
            border: ring.dash ? '1px dashed rgba(0,0,0,0.4)' : '1px solid rgba(0,0,0,0.4)',
            transform: ring.tiltX ? `rotateX(${ring.tiltX}deg) rotateZ(${ring.tiltZ}deg)` : undefined,
            animation: `orbSpin ${isLoading ? ring.speed * 0.7 : isProcessing ? ring.speed * 0.2 : isActive ? ring.speed * 0.4 : ring.speed}s linear infinite ${ring.reverse ? 'reverse' : ''}`,
          }}
          animate={{
            opacity: isLoading ? 0.04 : isActive ? ring.opacity + audioLevel * 0.2 : ring.opacity,
            scale: isActive ? 1 + audioLevel * 0.03 : 1,
          }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      ))}
    </>
  );
}

// Premium SVG waveform that morphs with audio — Siri-style
function SiriWave({ audioLevel, variant }: { audioLevel: number; variant: 'listening' | 'speaking' }) {
  const isListening = variant === 'listening';
  const waveCount = isListening ? 3 : 4;
  const baseRadius = 130;

  const waves = useMemo(
    () =>
      Array.from({ length: waveCount }, (_, i) => ({
        id: i,
        amplitude: isListening ? 6 + i * 3 : 8 + i * 4,
        frequency: isListening ? 4 + i : 3 + i * 0.8,
        speed: isListening ? 2 + i * 0.5 : 1.5 + i * 0.4,
        opacity: isListening ? 0.35 - i * 0.08 : 0.5 - i * 0.1,
        strokeWidth: isListening ? 1.8 - i * 0.3 : 2 - i * 0.3,
        phase: i * 0.8,
      })),
    [isListening, waveCount]
  );

  return (
    <motion.div
      className="absolute"
      style={{ width: 300, height: 300 }}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <svg viewBox="0 0 300 300" className="w-full h-full" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id="waveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#000" stopOpacity="0" />
            <stop offset="20%" stopColor="#000" stopOpacity="1" />
            <stop offset="80%" stopColor="#000" stopOpacity="1" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </linearGradient>
        </defs>
        {waves.map((wave) => {
          const points = 64;
          const amp = wave.amplitude * (1 + audioLevel * 3);
          return (
            <motion.ellipse
              key={wave.id}
              cx="150"
              cy="150"
              rx={baseRadius + wave.id * 5}
              ry={baseRadius + wave.id * 5}
              fill="none"
              stroke="rgba(0,0,0,0.4)"
              strokeWidth={wave.strokeWidth}
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{
                pathLength: 1,
                opacity: [wave.opacity, wave.opacity + 0.15, wave.opacity],
                scale: [1, 1 + audioLevel * 0.04, 1],
              }}
              transition={{
                pathLength: { duration: 0.8, ease: 'easeOut' },
                opacity: { duration: wave.speed, repeat: Infinity, ease: 'easeInOut' },
                scale: { duration: wave.speed * 0.6, repeat: Infinity, ease: 'easeInOut' },
              }}
              style={{
                strokeDasharray: `${8 + amp} ${12 - audioLevel * 4}`,
                transformOrigin: 'center',
                animation: `orbSpin ${wave.speed * 3}s linear infinite ${wave.id % 2 ? 'reverse' : ''}`,
              }}
            />
          );
        })}
      </svg>
    </motion.div>
  );
}

// Speaking waveform — wide premium audio bars with smooth gaussian curve
function SpeakingWave({ audioLevel }: { audioLevel: number }) {
  const barCount = 64;
  const bars = useMemo(
    () =>
      Array.from({ length: barCount }, (_, i) => {
        const center = barCount / 2;
        const dist = Math.abs(i - center) / center;
        // Wider gaussian — bars at edges still have some height
        const gaussian = Math.exp(-dist * dist * 2.2);
        return {
          id: i,
          baseHeight: gaussian,
          delay: i * 0.018,
          // Slight random offset so it feels organic
          phaseOffset: (i * 0.37) % 1,
        };
      }),
    []
  );

  return (
    <motion.div
      className="absolute flex items-center justify-center gap-[2px]"
      style={{ width: 340 }}
      initial={{ opacity: 0, scaleX: 0.3 }}
      animate={{ opacity: 1, scaleX: 1 }}
      exit={{ opacity: 0, scaleX: 0.3, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
    >
      {bars.map((bar) => (
        <motion.div
          key={bar.id}
          className="rounded-full"
          style={{
            width: 2.5,
            background: `rgba(0,0,0,${0.25 + bar.baseHeight * 0.55})`,
            minHeight: 2,
          }}
          animate={{
            height: [
              2 + bar.baseHeight * 18,
              4 + bar.baseHeight * 60,
              2 + bar.baseHeight * 14,
              5 + bar.baseHeight * 48,
              2 + bar.baseHeight * 18,
            ],
            opacity: [
              0.3 + bar.baseHeight * 0.3,
              0.85 + bar.baseHeight * 0.15,
              0.25 + bar.baseHeight * 0.3,
              0.75 + bar.baseHeight * 0.15,
              0.3 + bar.baseHeight * 0.3,
            ],
          }}
          transition={{
            duration: 0.5 + bar.phaseOffset * 0.35,
            repeat: Infinity,
            delay: bar.delay,
            ease: 'easeInOut',
          }}
        />
      ))}
    </motion.div>
  );
}

// Processing — elegant rotating dashed ring with pulsing dots
function ProcessingRing({ audioLevel }: { audioLevel: number }) {
  return (
    <motion.div
      className="absolute"
      style={{ width: 280, height: 280 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <svg viewBox="0 0 280 280" className="w-full h-full" style={{ overflow: 'visible' }}>
        {/* Rotating dashed arc */}
        <motion.circle
          cx="140"
          cy="140"
          r="136"
          fill="none"
          stroke="rgba(0,0,0,0.25)"
          strokeWidth="2"
          strokeDasharray="16 8 6 8"
          strokeLinecap="round"
          style={{ transformOrigin: 'center', animation: 'orbSpin 3s linear infinite' }}
        />
        <motion.circle
          cx="140"
          cy="140"
          r="128"
          fill="none"
          stroke="rgba(0,0,0,0.12)"
          strokeWidth="1"
          strokeDasharray="4 12"
          strokeLinecap="round"
          style={{ transformOrigin: 'center', animation: 'orbSpin 5s linear infinite reverse' }}
        />
        {/* Pulsing dots around the ring */}
        {Array.from({ length: 8 }, (_, i) => {
          const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
          const cx = 140 + Math.cos(angle) * 136;
          const cy = 140 + Math.sin(angle) * 136;
          return (
            <motion.circle
              key={i}
              cx={cx}
              cy={cy}
              r="2.5"
              fill="rgba(0,0,0,0.5)"
              animate={{
                r: [2.5, 4, 2.5],
                opacity: [0.3, 0.7, 0.3],
              }}
              transition={{
                duration: 1.2,
                repeat: Infinity,
                delay: i * 0.15,
                ease: 'easeInOut',
              }}
            />
          );
        })}
      </svg>
    </motion.div>
  );
}

export default function HolographicOrb({ state, audioLevel = 0, onClickOrb }: HolographicOrbProps) {
  const isActive = state === 'listening' || state === 'speaking';
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isProcessing = state === 'processing';
  const isComplete = state === 'complete';
  const isLoading = state === 'loading';
  const isReady = state === 'ready';

  const showOrb = !isSpeaking;

  const dynamicScale = isLoading
    ? 0.88
    : isListening
    ? 1 + audioLevel * 0.15
    : isProcessing
    ? 0.96
    : isComplete
    ? 1.12
    : 1;

  const orbOpacity = isLoading ? 0.4 : 1;

  return (
    <motion.div
      className={`relative flex items-center justify-center select-none ${onClickOrb ? 'cursor-pointer' : ''}`}
      style={{ width: 420, height: 420, perspective: '1000px' }}
      onClick={onClickOrb}
      animate={{ opacity: orbOpacity }}
      transition={{ duration: 0.8, ease: 'easeInOut' }}
    >
      {/* Ambient shadow underneath */}
      <div
        className="absolute rounded-full pointer-events-none"
        style={{
          width: 200,
          height: 40,
          bottom: 60,
          background: 'radial-gradient(ellipse, rgba(0,0,0,0.06) 0%, transparent 70%)',
          filter: 'blur(8px)',
        }}
      />

      {/* Listening — concentric pulse rings */}
      <AnimatePresence>
        {isListening &&
          [0, 1, 2].map((i) => (
            <motion.div
              key={`ripple-${i}`}
              className="absolute rounded-full"
              style={{
                width: 260,
                height: 260,
                border: `1px solid rgba(0,0,0,${0.2 - i * 0.05})`,
              }}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{
                scale: [0.9, 2.2 + i * 0.3],
                opacity: [0.35 + audioLevel * 0.3, 0],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 2.5,
                repeat: Infinity,
                delay: i * 0.7,
                ease: 'easeOut',
              }}
            />
          ))}
      </AnimatePresence>

      {/* Orbital rings + perimeter segments — fade in/out on state change */}
      <AnimatePresence>
        {showOrb && (
          <motion.div
            key="orb-periphery"
            className="absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <OrbitalRings state={state} audioLevel={audioLevel} />
            <PerimeterSegments state={state} audioLevel={audioLevel} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main orb container */}
      <motion.div
        className="relative flex items-center justify-center"
        style={{
          width: 280,
          height: 280,
        }}
        animate={{
          scale: isSpeaking ? 1 : dynamicScale,
          y: showOrb ? [0, -8, 0] : 0,
        }}
        transition={{
          scale: { type: 'spring', stiffness: 80, damping: 15 },
          y: showOrb ? { duration: 6, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
        }}
      >
        {/* Outer ring — main circle */}
        <AnimatePresence>
          {showOrb && (
            <motion.div
              className="absolute rounded-full"
              style={{
                width: 280,
                height: 280,
                border: '1.5px solid rgba(0,0,0,0.15)',
                boxShadow: isListening
                  ? `0 0 ${20 + audioLevel * 40}px rgba(0,0,0,0.04)`
                  : '0 0 20px rgba(0,0,0,0.02)',
              }}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{
                opacity: isLoading ? 0.25 : 1,
                scale: 1,
                borderColor: isListening
                  ? `rgba(0,0,0,${0.2 + audioLevel * 0.35})`
                  : 'rgba(0,0,0,0.15)',
              }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
        </AnimatePresence>

        {/* Inner subtle ring */}
        <AnimatePresence>
          {showOrb && !isProcessing && (
            <motion.div
              className="absolute rounded-full"
              style={{
                width: 240,
                height: 240,
                border: '1px solid rgba(0,0,0,0.06)',
              }}
              initial={{ opacity: 0 }}
              animate={{
                opacity: isLoading ? 0.1 : isListening ? 0.15 + audioLevel * 0.15 : 0.12,
                scale: isListening ? 1 + audioLevel * 0.02 : 1,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
            />
          )}
        </AnimatePresence>

        {/* State visuals — smooth crossfade between states */}
        <AnimatePresence mode="wait">
          {isListening ? (
            <SiriWave key="listen-wave" audioLevel={audioLevel} variant="listening" />
          ) : isSpeaking ? (
            <SpeakingWave key="speak-wave" audioLevel={audioLevel} />
          ) : isProcessing ? (
            <ProcessingRing key="proc-ring" audioLevel={audioLevel} />
          ) : null}
        </AnimatePresence>

        {/* Center dot — breathing */}
        {(isReady || isListening) && (
          <motion.div
            className="absolute rounded-full"
            style={{
              width: isReady ? 8 : 6,
              height: isReady ? 8 : 6,
              background: '#000',
            }}
            animate={{
              opacity: isReady ? [0.2, 0.5, 0.2] : [0.15 + audioLevel * 0.3, 0.3 + audioLevel * 0.4, 0.15 + audioLevel * 0.3],
              scale: isReady ? [1, 1.3, 1] : [1, 1 + audioLevel * 0.5, 1],
            }}
            transition={{ duration: isReady ? 3 : 1.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {/* Mic icon — ready */}
        {isReady && (
          <motion.svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="rgba(0,0,0,0.45)"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="absolute"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: [0.3, 0.6, 0.3], scale: [1, 1.04, 1] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" x2="12" y1="19" y2="22" />
          </motion.svg>
        )}

        {/* Loading — dual spinning arcs */}
        {isLoading && (
          <>
            <motion.div
              className="absolute rounded-full"
              style={{
                width: 64,
                height: 64,
                border: '1.5px solid transparent',
                borderTopColor: 'rgba(0,0,0,0.3)',
                borderRightColor: 'rgba(0,0,0,0.1)',
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
            />
            <motion.div
              className="absolute rounded-full"
              style={{
                width: 48,
                height: 48,
                border: '1px solid transparent',
                borderBottomColor: 'rgba(0,0,0,0.2)',
              }}
              animate={{ rotate: -360 }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
            />
          </>
        )}

        {/* Checkmark — complete */}
        {isComplete && (
          <motion.svg
            width="52"
            height="52"
            viewBox="0 0 24 24"
            fill="none"
            stroke="rgba(0,0,0,0.7)"
            strokeWidth="2"
            strokeLinecap="round"
            className="absolute"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 250, damping: 20, delay: 0.2 }}
          >
            <motion.path
              d="M20 6 9 17l-5-5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.5, delay: 0.4, ease: 'easeOut' }}
            />
          </motion.svg>
        )}
      </motion.div>
    </motion.div>
  );
}
