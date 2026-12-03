import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Award, CheckCircle2, RefreshCw } from 'lucide-react';
import { api, formatDateTime, formatShortDate } from '../lib/api';
import type { CustomerProfile } from '../types';
import { StampCard } from './StampCard';

interface CustomerDashboardProps {
  token: string;
  initialProfile: CustomerProfile;
  onSessionExpired: () => void;
}

export function CustomerDashboard({
  token,
  initialProfile,
  onSessionExpired,
}: CustomerDashboardProps) {
  const [profile, setProfile] = useState<CustomerProfile>(initialProfile);
  const [refreshing, setRefreshing] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [highlightStamp, setHighlightStamp] = useState<number | null>(null);

  useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  // Real-time SSE subscription so stamps added by the store desk appear immediately
  useEffect(() => {
    let active = true;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    async function connectStream() {
      try {
        const { ticket } = await api.createCustomerStreamTicket(token);
        if (!active) return;

        eventSource = new EventSource(`/api/customer/stream?ticket=${encodeURIComponent(ticket)}`);

        eventSource.addEventListener('stamp_update', (evt) => {
          try {
            const payload = JSON.parse((evt as MessageEvent).data) as {
              type: string;
              stampCount?: number;
              stampLimit?: number;
              profile?: CustomerProfile;
            };

            if (payload.profile) {
              setProfile(payload.profile);
            }

            if (payload.type === 'STAMP_ADDED' && payload.stampCount) {
              setHighlightStamp(payload.stampCount);
              setLiveNotice(
                `New golden stamp added — ${payload.stampCount}/${payload.stampLimit ?? 6} collected.`
              );
              setTimeout(() => setHighlightStamp(null), 2200);
            } else if (payload.type === 'CARD_COMPLETED') {
              setHighlightStamp(payload.stampCount ?? null);
              setLiveNotice('Congratulations! You have completed your stamp card and unlocked a reward.');
            } else if (payload.type === 'LIMIT_INCREASED') {
              setLiveNotice(`Your loyalty card limit has been expanded to ${payload.stampLimit} stamps.`);
            } else if (payload.type === 'NEW_CYCLE_STARTED') {
              setLiveNotice('Your next loyalty stamp cycle is now active.');
            } else if (payload.type === 'REWARD_REDEEMED') {
              setLiveNotice('Your reward redemption has been recorded.');
            } else if (payload.type === 'STAMPS_CLEARED') {
              setLiveNotice('Your active stamp card was reset by the store desk.');
            }

            setTimeout(() => setLiveNotice(null), 6000);
          } catch {
            // Ignore malformed SSE payload
          }
        });

        eventSource.onerror = () => {
          eventSource?.close();
          if (active) {
            reconnectTimer = setTimeout(connectStream, 8000);
          }
        };
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('expired')) {
          onSessionExpired();
        }
      }
    }

    connectStream();

    return () => {
      active = false;
      eventSource?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [token, onSessionExpired]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      const res = await api.getCustomerProfile(token);
      setProfile(res.profile);
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('expired')) {
        onSessionExpired();
      }
    } finally {
      setRefreshing(false);
    }
  }

  const card = profile.currentCard;
  const collected = card?.stamp_count ?? 0;
  const limit = card?.stamp_limit ?? 6;
  const remaining = Math.max(0, limit - collected);
  const availableRewards = profile.rewards.filter((r) => r.status === 'available');
  const rewardStatusLabel =
    availableRewards.length > 0
      ? `${availableRewards.length} Ready to Redeem`
      : card?.status === 'completed'
      ? 'Reward Completed'
      : remaining === 1
      ? '1 Stamp Away'
      : `${remaining} Stamps Needed`;

  return (
    <main className="mx-auto max-w-5xl px-5 sm:px-8 py-10 sm:py-14 space-y-10">
      {/* Live Update Toast Banner */}
      <AnimatePresence>
        {liveNotice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="rounded-xl border border-[#C8A24A]/50 bg-[#17130A] px-5 py-3.5 text-sm text-[#F4E6BD] flex items-center gap-3"
          >
            <CheckCircle2 className="w-4 h-4 text-[#DFC070] shrink-0" />
            <span>{liveNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Customer Welcome Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-white/10">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#DFC070] uppercase">
            Member Dashboard
          </p>
          <h1 className="mt-2 font-editorial text-3xl sm:text-5xl font-semibold text-white">
            Welcome, {profile.customer.full_name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
            <span className="font-mono tabular-nums text-zinc-300">
              {profile.customer.mobile_number}
            </span>
            <span aria-hidden="true">·</span>
            <span>Member since {formatShortDate(profile.customer.created_at)}</span>
            {card && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#DFC070]">{card.card_number}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#121215] px-4 py-2.5 text-xs font-medium text-zinc-200 hover:border-[#C8A24A]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Card'}</span>
        </button>
      </section>

      {/* 4 Summary Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="rounded-xl border border-white/10 bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Stamps Collected</p>
          <p className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-[#DFC070] tabular-nums">
            {collected}
            <span className="text-lg text-zinc-500 font-sans">/{limit}</span>
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Remaining Stamps</p>
          <p className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-white tabular-nums">
            {remaining}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Reward Status</p>
          <p className="mt-2 text-base sm:text-lg font-semibold text-white leading-snug">
            {rewardStatusLabel}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111114] p-5">
          <p className="text-xs text-zinc-400">Lifetime Stamps</p>
          <p className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-white tabular-nums">
            {profile.totalStampsLifetime}
          </p>
        </div>
      </section>

      {/* Primary Digital Stamp Card */}
      {card && (
        <section aria-label="Your Digital Stamp Card">
          <StampCard
            customerName={profile.customer.full_name}
            mobileNumber={profile.customer.mobile_number}
            card={card}
            stampHistory={profile.stampHistory}
            highlightStampNumber={highlightStamp}
          />
          <p className="mt-3 text-xs text-zinc-500">
            Show your registered mobile number or card ID ({card.card_number}) at the YOS MEN&apos;S WEAR counter after each purchase to receive your verified golden stamp.
          </p>
        </section>
      )}

      {/* Two-Column History: Stamp Ledger & Previous Completed Cards / Rewards */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4">
        {/* Stamp Activity History */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
            <h2 className="font-editorial text-2xl font-semibold text-white">Stamp History</h2>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              {profile.stampHistory.length} total
            </span>
          </div>

          {profile.stampHistory.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#111114] p-6 text-sm text-zinc-400">
              No stamps recorded yet. Visit YOS MEN&apos;S WEAR and present your registered mobile number at checkout to collect your first golden stamp.
            </div>
          ) : (
            <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#111114]">
              {profile.stampHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-4"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      Stamp #{item.stamp_number}
                      {item.note ? ` — ${item.note}` : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Cycle {item.cycle_number} · Verified by {item.admin_name}
                    </p>
                  </div>
                  <p className="font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                    {formatDateTime(item.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Previous Completed Cards & Rewards */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
            <h2 className="font-editorial text-2xl font-semibold text-white">
              Completed Cards &amp; Rewards
            </h2>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              {profile.rewards.length} earned
            </span>
          </div>

          {profile.rewards.length === 0 && profile.completedCards.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#111114] p-6 text-sm text-zinc-400">
              Complete all {limit} stamps on your active card to unlock your first YOS MEN&apos;S WEAR reward. Completed cycles will be archived here permanently.
            </div>
          ) : (
            <div className="space-y-3">
              {profile.rewards.map((reward) => (
                <div
                  key={reward.id}
                  className="rounded-xl border border-white/10 bg-[#111114] p-5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Award className="w-4 h-4 text-[#DFC070] shrink-0" />
                      <p className="text-sm font-semibold text-white">{reward.reward_title}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span>Cycle {reward.cycle_number}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        reward.status === 'available'
                          ? 'text-[#DFC070] font-medium'
                          : 'text-zinc-300'
                      }
                    >
                      {reward.status === 'available' ? 'Ready to Redeem' : 'Redeemed'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {reward.status === 'redeemed' && reward.redeemed_at
                        ? formatShortDate(reward.redeemed_at)
                        : formatShortDate(reward.earned_at)}
                    </span>
                  </div>
                </div>
              ))}

              {profile.completedCards.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-medium text-zinc-400">Previous Completed Cycles</p>
                  <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#111114]">
                    {profile.completedCards.map((c) => (
                      <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-mono text-white tabular-nums">{c.card_number}</p>
                          <p className="text-zinc-400">
                            Cycle {c.cycle_number} · {c.stamp_count}/{c.stamp_limit} Stamps
                          </p>
                        </div>
                        <span className="font-mono text-zinc-400 tabular-nums">
                          {formatShortDate(c.completed_at ?? c.updated_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
