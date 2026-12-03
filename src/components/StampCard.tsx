import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Award, Check } from 'lucide-react';
import type { StampCard as StampCardType, StampHistoryItem } from '../types';
import { MenswearStampIcon } from './Icons';
import { formatShortDate } from '../lib/api';

interface StampCardProps {
  customerName: string;
  mobileNumber: string;
  card: StampCardType;
  stampHistory?: StampHistoryItem[];
  highlightStampNumber?: number | null;
  compact?: boolean;
}

export function StampCard({
  customerName,
  mobileNumber,
  card,
  stampHistory = [],
  highlightStampNumber = null,
  compact = false,
}: StampCardProps) {
  const limit = Math.max(6, card.stamp_limit);
  const count = Math.min(card.stamp_count, limit);
  const progressRatio = limit > 0 ? Math.min(1, count / limit) : 0;
  const isCompleted = card.status === 'completed' || count >= limit;

  // Map stamp_number -> matching history record for the current card
  const stampDateMap = new Map<number, StampHistoryItem>();
  for (const item of stampHistory) {
    if (item.card_id === card.id && !stampDateMap.has(item.stamp_number)) {
      stampDateMap.set(item.stamp_number, item);
    }
  }

  // Adaptive grid columns for 6, 8, 10, 12, or custom stamp limits
  const gridColsClass =
    limit <= 6
      ? 'grid-cols-3'
      : limit <= 8
      ? 'grid-cols-4'
      : limit <= 10
      ? 'grid-cols-5'
      : limit <= 12
      ? 'grid-cols-4 sm:grid-cols-6'
      : 'grid-cols-4 sm:grid-cols-6';

  return (
    <div className="w-full">
      <div
        className={`relative overflow-hidden rounded-2xl border bg-[#0E0E11] transition-colors duration-300 ${
          isCompleted
            ? 'border-[#C8A24A]/70 shadow-[0_24px_80px_-24px_rgba(200,162,74,0.32)]'
            : 'border-white/12 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.85)]'
        }`}
      >
        {/* Subtle luxury metallic sheen overlay */}
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(120% 80% at 100% 0%, rgba(200,162,74,0.14) 0%, rgba(14,14,17,0) 55%), radial-gradient(80% 70% at 0% 100%, rgba(255,255,255,0.04) 0%, rgba(14,14,17,0) 60%)',
          }}
        />

        {/* Hairline inner architectural frame */}
        <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#C8A24A]/15" />

        <div className={`relative z-10 ${compact ? 'p-6 sm:p-7' : 'p-6 sm:p-9'}`}>
          {/* Card Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-white/10">
            <div>
              <p className="font-editorial text-2xl sm:text-3xl font-semibold tracking-[0.14em] text-white">
                YOS MEN&apos;S WEAR
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span>Bespoke Loyalty Card</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#DFC070]">{card.card_number}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Cycle {card.cycle_number}</span>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-sm font-medium text-white">{customerName}</p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">{mobileNumber}</p>
            </div>
          </div>

          {/* Stamp Grid */}
          <div className={`grid ${gridColsClass} gap-3.5 sm:gap-5 py-7 sm:py-8`}>
            {Array.from({ length: limit }, (_, idx) => {
              const slotNum = idx + 1;
              const isFilled = slotNum <= count;
              const isJustStamped = highlightStampNumber === slotNum;
              const record = stampDateMap.get(slotNum);

              return (
                <div key={slotNum} className="flex flex-col items-center gap-2">
                  <motion.div
                    initial={false}
                    animate={
                      isJustStamped
                        ? { scale: [0.75, 1.14, 1], opacity: 1 }
                        : { scale: 1, opacity: 1 }
                    }
                    transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                    title={
                      isFilled
                        ? `Stamp #${slotNum}${record ? ` · ${formatShortDate(record.created_at)}${record.note ? ` — ${record.note}` : ''}` : ''}`
                        : `Stamp Slot ${slotNum} (Uncollected)`
                    }
                    className={`relative flex items-center justify-center rounded-full transition-all duration-300 ${
                      limit > 8
                        ? 'w-14 h-14 sm:w-16 sm:h-16'
                        : 'w-16 h-16 sm:w-20 sm:h-20'
                    } ${
                      isFilled
                        ? 'bg-gradient-to-br from-[#EFE0B1] via-[#C8A24A] to-[#8C6A22] text-[#09090B] shadow-[0_8px_24px_-6px_rgba(200,162,74,0.55)] ring-1 ring-[#F4E6BD]/60'
                        : 'bg-[#17171B] text-zinc-600 border border-dashed border-zinc-700/90'
                    }`}
                  >
                    <MenswearStampIcon
                      index={idx}
                      className={limit > 8 ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'}
                    />

                    {/* Checkmark seal for completed stamps */}
                    {isFilled && (
                      <motion.span
                        initial={isJustStamped ? { scale: 0 } : false}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.12, type: 'spring', stiffness: 420, damping: 24 }}
                        className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#09090B] text-[#DFC070] ring-2 ring-[#C8A24A]"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                      </motion.span>
                    )}
                  </motion.div>

                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isFilled ? 'text-[#DFC070]' : 'text-zinc-500'
                    }`}
                  >
                    {isFilled && record ? formatShortDate(record.created_at).replace(/,\s\d{4}$/, '') : `0${slotNum}`.slice(-2)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Progress Bar & Summary */}
          <div className="pt-5 border-t border-white/10">
            <div className="flex items-baseline justify-between gap-4 mb-2.5">
              <p className="font-mono text-xs sm:text-sm font-medium tracking-[0.08em] text-white tabular-nums">
                {count}/{limit} STAMPS COLLECTED
              </p>
              <p className="text-xs text-zinc-400 tabular-nums">
                {isCompleted
                  ? 'Reward Unlocked'
                  : `${limit - count} ${limit - count === 1 ? 'stamp' : 'stamps'} remaining`}
              </p>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800/90">
              <motion.div
                initial={false}
                animate={{ scaleX: progressRatio }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: 'left center' }}
                className="h-full w-full rounded-full bg-gradient-to-r from-[#9E7B2F] via-[#C8A24A] to-[#EFE0B1]"
              />
            </div>
          </div>

          {/* Congratulations Celebration Panel when Card is Completed */}
          <AnimatePresence>
            {isCompleted && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="mt-6 rounded-xl border border-[#C8A24A]/50 bg-[#15120A] gold-shimmer p-5"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#C8A24A]/20 text-[#DFC070] border border-[#C8A24A]/40">
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-editorial text-xl sm:text-2xl font-semibold text-[#F4E6BD]">
                      Congratulations — Reward Completed
                    </h4>
                    <p className="mt-1 text-sm text-zinc-300 leading-relaxed">
                      All {limit} stamps have been collected on this loyalty card. Present this card at YOS MEN&apos;S WEAR to redeem your complimentary bespoke privilege and begin your next cycle.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
