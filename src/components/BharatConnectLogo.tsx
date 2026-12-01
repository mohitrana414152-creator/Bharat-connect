import React from 'react';
import { motion } from 'motion/react';

interface BharatConnectLogoProps {
  className?: string;
  size?: number;
  animated?: boolean;
}

export const BharatConnectLogo: React.FC<BharatConnectLogoProps> = ({
  className = '',
  size = 38,
  animated = false,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="bcBrandGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10152F" />
          <stop offset="48%" stopColor="#6C4DFF" />
          <stop offset="100%" stopColor="#3287FF" />
        </linearGradient>
        <linearGradient id="bcAccentGrad" x1="16" y1="48" x2="48" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F45B9A" />
          <stop offset="100%" stopColor="#3287FF" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#bcBrandGrad)" />

      {/* Global Network Meridian Rings */}
      <motion.g
        style={{ originX: '32px', originY: '32px' }}
        animate={animated ? { rotate: 360 } : undefined}
        transition={animated ? { duration: 18, repeat: Infinity, ease: 'linear' } : undefined}
      >
        <circle cx="32" cy="32" r="20" stroke="rgba(255,255,255,0.24)" strokeWidth="1.5" />
        <ellipse
          cx="32"
          cy="32"
          rx="11"
          ry="20"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.3"
        />
        <path
          d="M13 32H51"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </motion.g>

      {/* Indian Connection Arch & People Bridge */}
      <path
        d="M20 39C20 31.5 25.4 26 32 26C38.6 26 44 31.5 44 39"
        stroke="url(#bcAccentGrad)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="20" cy="39" r="4" fill="#FFFFFF" />
      <circle cx="44" cy="39" r="4" fill="#FFFFFF" />
      <motion.circle
        cx="32"
        cy="19"
        r="4.5"
        fill="#F45B9A"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        animate={animated ? { scale: [1, 1.18, 1] } : undefined}
        transition={animated ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } : undefined}
      />
    </svg>
  );
};
