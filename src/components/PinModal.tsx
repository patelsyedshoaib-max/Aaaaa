import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, X } from 'lucide-react';

interface PinModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  confirmLabel: string;
  danger?: boolean;
  error?: string | null;
  loading?: boolean;
  extraContent?: React.ReactNode;
  onClose: () => void;
  onConfirm: (pin: string) => void;
}

export function PinModal({
  open,
  title,
  subtitle,
  confirmLabel,
  danger = false,
  error = null,
  loading = false,
  extraContent,
  onClose,
  onConfirm,
}: PinModalProps) {
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (open) {
      setPin('');
    }
  }, [open]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim() || loading) return;
    onConfirm(pin.trim());
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#121215] p-6 sm:p-7 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                    danger
                      ? 'border-red-500/30 bg-red-500/10 text-red-400'
                      : 'border-[#C8A24A]/35 bg-[#C8A24A]/10 text-[#DFC070]'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="pin-modal-title" className="font-editorial text-2xl font-semibold text-white">
                    {title}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {extraContent}

              <div>
                <label
                  htmlFor="security-pin-input"
                  className="block text-xs font-medium text-zinc-300 mb-2"
                >
                  Security PIN
                </label>
                <input
                  id="security-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  maxLength={12}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter Security PIN"
                  className="w-full h-12 rounded-lg border border-white/15 bg-[#09090B] px-4 font-mono text-lg tracking-[0.35em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/30 transition-colors"
                />
              </div>

              {error && (
                <p className="text-sm text-red-400" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="px-4 py-2.5 text-sm font-medium text-zinc-300 rounded-lg border border-white/12 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !pin.trim()}
                  className={`px-5 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                    danger
                      ? 'bg-red-600 text-white hover:bg-red-500'
                      : 'bg-[#C8A24A] text-[#09090B] hover:bg-[#DFC070]'
                  }`}
                >
                  {loading ? 'Verifying...' : confirmLabel}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
