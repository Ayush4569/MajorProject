'use client';

import React from 'react';
import { motion } from 'framer-motion';

export function StaggerGrid({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.05
          }
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function SurfaceCard({
  children,
  className = '',
  hover = false
}: {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl bg-white/90 backdrop-blur-sm border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)] ${
        hover
          ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300/80 hover:shadow-[0_4px_12px_rgba(79,70,229,0.08),0_12px_28px_-12px_rgba(15,23,42,0.12)]'
          : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

