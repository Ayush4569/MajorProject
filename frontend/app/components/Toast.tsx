'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, Loader2, X } from 'lucide-react';

export type ToastType = 'loading' | 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

export function ToastContainer({
  toasts,
  onDismiss
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((toast) => {
          const styles =
            toast.type === 'success'
              ? 'bg-white border-emerald-200 text-slate-900'
              : toast.type === 'error'
                ? 'bg-white border-rose-200 text-slate-900'
                : toast.type === 'loading'
                  ? 'bg-[#0b1120] border-indigo-500/40 text-white'
                  : 'bg-white border-indigo-200 text-slate-900';

          const icon =
            toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : toast.type === 'loading' ? (
              <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            );

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-lg flex items-start gap-2.5 ${styles}`}
            >
              {icon}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold truncate">{toast.title}</div>
                {toast.description && (
                  <p
                    className={`text-[11px] mt-0.5 leading-snug ${
                      toast.type === 'loading' ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {toast.description}
                  </p>
                )}
              </div>
              {toast.type !== 'loading' && (
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

