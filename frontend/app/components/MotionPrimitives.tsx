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
      className={`rounded-2xl bg-white/95 dark:bg-zinc-900/75 backdrop-blur-md border border-slate-200/90 dark:border-white/10 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.4),0_12px_32px_-14px_rgba(0,0,0,0.7)] ${
        hover
          ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300/80 dark:hover:border-amber-400/35 hover:shadow-[0_4px_12px_rgba(79,70,229,0.08),0_14px_30px_-12px_rgba(15,23,42,0.12)]'
          : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <SurfaceCard className="p-12 flex flex-col items-center justify-center text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-amber-500/10 border border-indigo-100 dark:border-amber-400/20 flex items-center justify-center text-indigo-600 dark:text-amber-300">
        {icon}
      </div>
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">{title}</h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </SurfaceCard>
  );
}
