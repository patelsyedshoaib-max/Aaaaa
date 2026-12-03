import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import { api, formatDateTime, formatShortDate } from '../lib/api';
import type {
  ActivityLogItem,
  AdminCustomerListItem,
  AdminStats,
  AdminUser,
  CustomerProfile,
} from '../types';
import { PinModal } from './PinModal';
import { StampCard } from './StampCard';

interface AdminPortalProps {
  gateToken: string;
  needsBootstrap: boolean;
  adminToken: string | null;
  adminUser: AdminUser | null;
  onAdminAuthenticated: (token: string, admin: AdminUser) => void;
  onAdminLogout: () => void;
  onExitPortal: () => void;
}

type AdminModalType =
  | null
  | { type: 'add_stamp' }
  | { type: 'increase_limit' }
  | { type: 'clear_stamps' }
  | { type: 'start_next_cycle' }
  | { type: 'redeem_reward'; rewardId: string; rewardTitle: string };

export function AdminPortal({
  gateToken,
  needsBootstrap: initialNeedsBootstrap,
  adminToken,
  adminUser,
  onAdminAuthenticated,
  onAdminLogout,
  onExitPortal,
}: AdminPortalProps) {
  // Separate Admin Auth state (Login or First-Run Setup)
  const [needsBootstrap, setNeedsBootstrap] = useState(initialNeedsBootstrap);
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<'customers' | 'logs'>('customers');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [customers, setCustomers] = useState<AdminCustomerListItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Selected Customer Detail state
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<CustomerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Action Modals & Animations
  const [activeModal, setActiveModal] = useState<AdminModalType>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const [stampNote, setStampNote] = useState('');
  const [newLimitInput, setNewLimitInput] = useState('8');
  const [clearReason, setClearReason] = useState('');

  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [justStampedSlot, setJustStampedSlot] = useState<number | null>(null);

  useEffect(() => {
    setNeedsBootstrap(initialNeedsBootstrap);
  }, [initialNeedsBootstrap]);

  const loadDashboardData = useCallback(
    async (query = '') => {
      if (!adminToken) return;
      setLoadingData(true);
      try {
        const [statsRes, customersRes, logsRes] = await Promise.all([
          api.getAdminStats(adminToken),
          api.getAdminCustomers(adminToken, query),
          api.getActivityLogs(adminToken),
        ]);
        setStats(statsRes.stats);
        setCustomers(customersRes.customers);
        setLogs(logsRes.logs);
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('expired')) {
          onAdminLogout();
        }
      } finally {
        setLoadingData(false);
      }
    },
    [adminToken, onAdminLogout]
  );

  useEffect(() => {
    if (adminToken) {
      loadDashboardData(searchQuery);
    }
  }, [adminToken, searchQuery, loadDashboardData]);

  async function openCustomerDetail(customerId: string) {
    if (!adminToken) return;
    setSelectedCustomerId(customerId);
    setLoadingProfile(true);
    try {
      const res = await api.getAdminCustomerDetail(adminToken, customerId);
      setSelectedProfile(res.profile);
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('expired')) {
        onAdminLogout();
      }
    } finally {
      setLoadingProfile(false);
    }
  }

  async function handleAdminAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (needsBootstrap) {
        const res = await api.bootstrapAdmin(gateToken, authName, authEmail, authPassword);
        onAdminAuthenticated(res.token, res.admin);
      } else {
        const res = await api.loginAdmin(gateToken, authEmail, authPassword);
        onAdminAuthenticated(res.token, res.admin);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  function showSuccess(message: string) {
    setSuccessBanner(message);
    setTimeout(() => setSuccessBanner(null), 4500);
  }

  async function handlePinActionConfirm(pin: string) {
    if (!adminToken || !selectedProfile || !activeModal) return;
    setModalError(null);
    setModalLoading(true);

    try {
      const customerId = selectedProfile.customer.id;

      if (activeModal.type === 'add_stamp') {
        const res = await api.addStamp(adminToken, customerId, pin, stampNote);
        setSelectedProfile(res.profile);
        setJustStampedSlot(res.stampCount);
        setTimeout(() => setJustStampedSlot(null), 2200);
        setActiveModal(null);
        setStampNote('');
        showSuccess(
          res.completed
            ? `Stamp ${res.stampCount}/${res.stampLimit} verified — Card completed & reward unlocked!`
            : `Stamp ${res.stampCount}/${res.stampLimit} added and synced live.`
        );
        loadDashboardData(searchQuery);
      } else if (activeModal.type === 'increase_limit') {
        const parsedLimit = Number(newLimitInput);
        if (!Number.isInteger(parsedLimit)) {
          setModalError('Enter a valid whole number for the new stamp limit.');
          setModalLoading(false);
          return;
        }
        const res = await api.increaseStampLimit(adminToken, customerId, pin, parsedLimit);
        setSelectedProfile(res.profile);
        setActiveModal(null);
        showSuccess(`Stamp limit updated to ${res.newLimit} slots. Existing stamps preserved.`);
        loadDashboardData(searchQuery);
      } else if (activeModal.type === 'clear_stamps') {
        const res = await api.clearStamps(adminToken, customerId, pin, clearReason);
        setSelectedProfile(res.profile);
        setActiveModal(null);
        setClearReason('');
        showSuccess('Active stamps cleared safely. Previous history preserved in audit logs.');
        loadDashboardData(searchQuery);
      } else if (activeModal.type === 'start_next_cycle') {
        const res = await api.startNextCycle(adminToken, customerId, pin);
        setSelectedProfile(res.profile);
        setActiveModal(null);
        showSuccess('Next loyalty cycle started with a fresh 6-stamp active card.');
        loadDashboardData(searchQuery);
      } else if (activeModal.type === 'redeem_reward') {
        const res = await api.redeemReward(adminToken, activeModal.rewardId, pin);
        setSelectedProfile(res.profile);
        setActiveModal(null);
        showSuccess('Reward marked as redeemed and recorded in history.');
        loadDashboardData(searchQuery);
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setModalLoading(false);
    }
  }

  // =========================================================================
  // STAGE 2: SEPARATE ADMIN LOGIN / FIRST-RUN SETUP (POST-PIN GATE)
  // =========================================================================
  if (!adminToken || !adminUser) {
    return (
      <main className="mx-auto max-w-md px-5 py-16 sm:py-24">
        <div className="rounded-2xl border border-white/12 bg-[#111114] p-7 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between gap-3 pb-5 border-b border-white/10">
            <div className="flex items-center gap-2.5 text-[#DFC070]">
              <ShieldCheck className="w-5 h-5" />
              <span className="text-xs font-medium tracking-[0.18em] uppercase">
                PIN Gate Verified
              </span>
            </div>
            <button
              type="button"
              onClick={onExitPortal}
              className="text-xs text-zinc-400 hover:text-white transition-colors"
            >
              Return to Store
            </button>
          </div>

          <div className="mt-6">
            <h1 className="font-editorial text-3xl font-semibold text-white">
              {needsBootstrap ? 'Initialize Admin Account' : 'Admin Portal Login'}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
              {needsBootstrap
                ? 'Set up the primary YOS MEN’S WEAR store administrator account. This one-time setup locks automatically once created.'
                : 'Sign in with your authorized store administrator credentials to manage loyalty cards.'}
            </p>
          </div>

          <form onSubmit={handleAdminAuthSubmit} className="mt-6 space-y-4">
            {needsBootstrap && (
              <div>
                <label htmlFor="admin-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Administrator Full Name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="e.g. Store Director"
                  className="w-full h-11 rounded-lg border border-white/15 bg-[#09090B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="admin@yosmenswear.com"
                className="w-full h-11 rounded-lg border border-white/15 bg-[#09090B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={6}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder={needsBootstrap ? 'Choose a strong password (min 6 chars)' : 'Enter password'}
                className="w-full h-11 rounded-lg border border-white/15 bg-[#09090B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
              />
            </div>

            {authError && (
              <p className="text-sm text-red-400" role="alert">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-12 rounded-lg bg-[#C8A24A] text-sm font-semibold text-[#09090B] hover:bg-[#DFC070] transition-colors disabled:opacity-50 mt-2"
            >
              {authLoading
                ? 'Authenticating...'
                : needsBootstrap
                ? 'Create Admin & Open Dashboard'
                : 'Sign In to Admin Dashboard'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // =========================================================================
  // STAGE 3: AUTHENTICATED ADMIN DASHBOARD
  // =========================================================================
  const currentCard = selectedProfile?.currentCard ?? null;
  const currentLimit = currentCard?.stamp_limit ?? 6;
  const isCardActive = currentCard?.status === 'active';
  const isCardCompleted = currentCard?.status === 'completed';

  return (
    <main className="mx-auto max-w-6xl px-5 sm:px-8 py-8 sm:py-12 space-y-8">
      {/* Admin Top Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#DFC070] uppercase">
            YOS MEN&apos;S WEAR — Store Administration
          </p>
          <h1 className="mt-1.5 font-editorial text-3xl sm:text-4xl font-semibold text-white">
            Loyalty Operations Dashboard
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Signed in as <span className="text-zinc-200">{adminUser.fullName}</span> ({adminUser.email})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExitPortal}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-white/12 text-zinc-300 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
          >
            Storefront View
          </button>
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-white/15 bg-[#151519] text-white hover:border-red-400/50 hover:text-red-300 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </section>

      {/* Success Toast */}
      <AnimatePresence>
        {successBanner && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="rounded-xl border border-[#C8A24A]/50 bg-[#17130A] px-5 py-3.5 text-sm text-[#F4E6BD] flex items-center gap-3"
          >
            <CheckCircle2 className="w-4 h-4 text-[#DFC070] shrink-0" />
            <span>{successBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 6 Required KPI Statistics */}
      <section aria-label="Store Loyalty Statistics" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Registered Customers</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-white tabular-nums">
            {stats?.totalCustomers ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Active Cards</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-white tabular-nums">
            {stats?.totalActiveCards ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Total Stamps Given</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#DFC070] tabular-nums">
            {stats?.totalStampsGiven ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Completed Cards</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-white tabular-nums">
            {stats?.totalCompletedCards ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Rewards Redeemed</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-white tabular-nums">
            {stats?.totalRewardsRedeemed ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Today&apos;s New Members</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#DFC070] tabular-nums">
            {stats?.todaysNewCustomers ?? '—'}
          </p>
        </div>
      </section>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'customers'
                ? 'bg-[#C8A24A] text-[#09090B] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Customers &amp; Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'logs'
                ? 'bg-[#C8A24A] text-[#09090B] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Activity Logs</span>
          </button>
        </div>

        {activeTab === 'customers' && !selectedCustomerId && (
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, or card #..."
              aria-label="Search customers by name or mobile number"
              className="w-full h-10 rounded-lg border border-white/15 bg-[#111114] pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* TAB 1: CUSTOMERS DIRECTORY OR INDIVIDUAL CUSTOMER WORKSPACE */}
      {activeTab === 'customers' && !selectedCustomerId && (
        <section>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111114]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-zinc-400">
                  <th className="py-3.5 px-5 font-medium">Customer</th>
                  <th className="py-3.5 px-4 font-medium">Mobile Number</th>
                  <th className="py-3.5 px-4 font-medium">Card ID</th>
                  <th className="py-3.5 px-4 font-medium">Stamp Progress</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {loadingData && customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-zinc-500">
                      Loading customer directory...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-zinc-500">
                      No customers matched your search.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => {
                    const count = c.stamp_count ?? 0;
                    const limit = c.stamp_limit ?? 6;
                    const statusText =
                      c.card_status === 'completed'
                        ? 'Reward Ready'
                        : c.card_status === 'active'
                        ? 'Active'
                        : 'No Card';

                    return (
                      <tr
                        key={c.id}
                        onClick={() => openCustomerDetail(c.id)}
                        className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                      >
                        <td className="py-4 px-5">
                          <p className="font-medium text-white">{c.full_name}</p>
                          <p className="text-xs text-zinc-500">
                            Joined {formatShortDate(c.created_at)}
                            {c.completed_cycles > 0 ? ` · ${c.completed_cycles} completed` : ''}
                          </p>
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                          {c.mobile_number}
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-[#DFC070] tabular-nums">
                          {c.card_number ?? '—'}
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-white tabular-nums">
                          {count}/{limit} stamps
                          {c.cycle_number ? ` · Cycle ${c.cycle_number}` : ''}
                        </td>
                        <td className="py-4 px-4 text-xs">
                          <span
                            className={
                              c.card_status === 'completed'
                                ? 'text-[#DFC070] font-medium'
                                : 'text-zinc-300'
                            }
                          >
                            {statusText}
                          </span>
                          {c.available_rewards > 0 && (
                            <span className="text-zinc-500">
                              {' '}
                              · {c.available_rewards} reward
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCustomerDetail(c.id);
                            }}
                            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-white/15 text-white hover:border-[#C8A24A] hover:text-[#DFC070] transition-colors whitespace-nowrap"
                          >
                            Open Card
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* INDIVIDUAL CUSTOMER CARD MANAGEMENT VIEW */}
      {activeTab === 'customers' && selectedCustomerId && (
        <section className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setSelectedCustomerId(null);
                setSelectedProfile(null);
              }}
              className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to All Customers</span>
            </button>

            {selectedProfile && (
              <div className="text-xs text-zinc-400">
                Lifetime Stamps:{' '}
                <span className="font-mono text-white tabular-nums">
                  {selectedProfile.totalStampsLifetime}
                </span>{' '}
                · Completed Cycles:{' '}
                <span className="font-mono text-white tabular-nums">
                  {selectedProfile.completedCards.length}
                </span>
              </div>
            )}
          </div>

          {loadingProfile || !selectedProfile ? (
            <div className="rounded-2xl border border-white/10 bg-[#111114] p-12 text-center text-sm text-zinc-400">
              Loading customer loyalty card...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Visual Stamp Card Left */}
                <div className="lg:col-span-7">
                  {currentCard && (
                    <StampCard
                      customerName={selectedProfile.customer.full_name}
                      mobileNumber={selectedProfile.customer.mobile_number}
                      card={currentCard}
                      stampHistory={selectedProfile.stampHistory}
                      highlightStampNumber={justStampedSlot}
                    />
                  )}
                </div>

                {/* PIN-Locked Controls Right */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-white/12 bg-[#111114] p-6 space-y-4">
                    <div>
                      <h2 className="font-editorial text-2xl font-semibold text-white">
                        Stamp Management
                      </h2>
                      <p className="mt-1 text-xs text-zinc-400">
                        All stamp modifications are verified on the server with Security PIN.
                      </p>
                    </div>

                    {/* Primary Action: Add Stamp OR Start Next Cycle */}
                    {isCardActive ? (
                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setStampNote('');
                          setActiveModal({ type: 'add_stamp' });
                        }}
                        className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8A24A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#DFC070] transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                        <span>Add Stamp (PIN Required)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setActiveModal({ type: 'start_next_cycle' });
                        }}
                        className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8A24A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#DFC070] transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Start Next Stamp Cycle</span>
                      </button>
                    )}

                    {/* Special Admin Option: INCREASE STAMP LIMIT */}
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        const nextPreset = currentLimit < 8 ? 8 : currentLimit < 10 ? 10 : currentLimit < 12 ? 12 : Math.min(24, currentLimit + 2);
                        setNewLimitInput(String(nextPreset));
                        setActiveModal({ type: 'increase_limit' });
                      }}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-[#C8A24A]/45 bg-[#17130A] px-4 text-xs font-semibold tracking-[0.06em] text-[#DFC070] hover:bg-[#221C0E] transition-colors whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span>INCREASE STAMP LIMIT</span>
                    </button>

                    {/* Separate Security Button: CLEAR STAMP */}
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        setClearReason('');
                        setActiveModal({ type: 'clear_stamps' });
                      }}
                      disabled={!currentCard || currentCard.stamp_count === 0}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-950/20 px-4 text-xs font-semibold tracking-[0.06em] text-red-300 hover:bg-red-950/40 transition-colors disabled:opacity-40 whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>CLEAR STAMP</span>
                    </button>

                    {isCardCompleted && (
                      <p className="text-xs text-zinc-400 pt-1 leading-relaxed">
                        Card completed! You can redeem the unlocked reward below, start Cycle{' '}
                        {(currentCard?.cycle_number ?? 1) + 1}, or expand this card&apos;s stamp limit.
                      </p>
                    )}
                  </div>

                  {/* Rewards Management Box */}
                  <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 space-y-4">
                    <div className="flex items-baseline justify-between">
                      <h3 className="font-editorial text-xl font-semibold text-white">
                        Reward History
                      </h3>
                      <span className="font-mono text-xs text-zinc-400 tabular-nums">
                        {selectedProfile.rewards.length}
                      </span>
                    </div>

                    {selectedProfile.rewards.length === 0 ? (
                      <p className="text-xs text-zinc-500">No rewards unlocked yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {selectedProfile.rewards.map((reward) => (
                          <div
                            key={reward.id}
                            className="rounded-xl border border-white/10 bg-[#0B0B0E] p-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Award className="w-4 h-4 text-[#DFC070] shrink-0" />
                                <p className="text-xs font-medium text-white">
                                  {reward.reward_title}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                              <span>
                                Cycle {reward.cycle_number} ·{' '}
                                {reward.status === 'available' ? 'Available' : 'Redeemed'}
                              </span>
                              <span className="font-mono tabular-nums">
                                {formatShortDate(reward.earned_at)}
                              </span>
                            </div>
                            {reward.status === 'available' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null);
                                  setActiveModal({
                                    type: 'redeem_reward',
                                    rewardId: reward.id,
                                    rewardTitle: reward.reward_title,
                                  });
                                }}
                                className="w-full py-2 text-xs font-semibold rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 transition-colors"
                              >
                                Mark Reward Redeemed (PIN)
                              </button>
                            ) : (
                              <p className="text-[11px] text-zinc-500">
                                Redeemed {formatDateTime(reward.redeemed_at)} by{' '}
                                {reward.redeemed_by_admin_name ?? 'Admin'}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Customer Stamp History Table */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="font-editorial text-2xl font-semibold text-white">
                    Customer Stamp History
                  </h3>
                  <span className="font-mono text-xs text-zinc-400 tabular-nums">
                    {selectedProfile.stampHistory.length} records
                  </span>
                </div>

                {selectedProfile.stampHistory.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#111114] p-6 text-sm text-zinc-500">
                    No stamps have been issued to this customer yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111114]">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-white/10 text-xs text-zinc-400">
                          <th className="py-3 px-5 font-medium">Stamp</th>
                          <th className="py-3 px-4 font-medium">Cycle</th>
                          <th className="py-3 px-4 font-medium">Purchase Note</th>
                          <th className="py-3 px-4 font-medium">Verified By</th>
                          <th className="py-3 px-5 font-medium text-right">Date &amp; Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {selectedProfile.stampHistory.map((item) => (
                          <tr key={item.id}>
                            <td className="py-3.5 px-5 font-mono text-xs text-[#DFC070] tabular-nums">
                              #{item.stamp_number}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                              Cycle {item.cycle_number}
                            </td>
                            <td className="py-3.5 px-4 text-zinc-200">{item.note || '—'}</td>
                            <td className="py-3.5 px-4 text-xs text-zinc-400">{item.admin_name}</td>
                            <td className="py-3.5 px-5 text-right font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                              {formatDateTime(item.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: FULL ADMIN ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <section>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111114]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-zinc-400">
                  <th className="py-3.5 px-5 font-medium">Action</th>
                  <th className="py-3.5 px-4 font-medium">Customer</th>
                  <th className="py-3.5 px-4 font-medium">Details</th>
                  <th className="py-3.5 px-4 font-medium">Admin</th>
                  <th className="py-3.5 px-5 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-zinc-500">
                      No activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3.5 px-5 font-mono text-xs text-[#DFC070] whitespace-nowrap">
                        {log.action_type.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-white whitespace-nowrap">
                        {log.customer_name ?? 'System'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-300">{log.details}</td>
                      <td className="py-3.5 px-4 text-xs text-zinc-400 whitespace-nowrap">
                        {log.admin_name}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(log.created_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PIN VERIFICATION MODALS FOR ALL PROTECTED ADMIN ACTIONS */}
      <PinModal
        open={activeModal?.type === 'add_stamp'}
        title="Verify Stamp Addition"
        subtitle={`Add stamp #${(currentCard?.stamp_count ?? 0) + 1} of ${currentLimit} for ${selectedProfile?.customer.full_name ?? 'customer'}`}
        confirmLabel="Confirm & Add Stamp"
        error={modalError}
        loading={modalLoading}
        onClose={() => setActiveModal(null)}
        onConfirm={handlePinActionConfirm}
        extraContent={
          <div>
            <label htmlFor="stamp-note" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Purchase Note (Optional)
            </label>
            <input
              id="stamp-note"
              type="text"
              maxLength={120}
              value={stampNote}
              onChange={(e) => setStampNote(e.target.value)}
              placeholder="e.g. Tailored Wool Blazer, Dress Shirt"
              className="w-full h-11 rounded-lg border border-white/15 bg-[#09090B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none"
            />
          </div>
        }
      />

      <PinModal
        open={activeModal?.type === 'increase_limit'}
        title="Increase Stamp Limit"
        subtitle={`Current limit: ${currentLimit} stamps. Existing stamps will be preserved safely.`}
        confirmLabel="Update Stamp Limit"
        error={modalError}
        loading={modalLoading}
        onClose={() => setActiveModal(null)}
        onConfirm={handlePinActionConfirm}
        extraContent={
          <div className="space-y-3">
            <p className="text-xs font-medium text-zinc-300">Select Preset or Custom Limit</p>
            <div className="grid grid-cols-3 gap-2">
              {[8, 10, 12].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={preset <= currentLimit}
                  onClick={() => setNewLimitInput(String(preset))}
                  className={`py-2.5 rounded-lg border font-mono text-sm tabular-nums transition-colors disabled:opacity-35 ${
                    Number(newLimitInput) === preset
                      ? 'border-[#C8A24A] bg-[#C8A24A]/20 text-[#DFC070] font-semibold'
                      : 'border-white/12 bg-[#09090B] text-zinc-300 hover:border-white/30'
                  }`}
                >
                  {preset} Slots
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="custom-limit" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Custom Stamp Limit ({currentLimit + 1} – 24)
              </label>
              <input
                id="custom-limit"
                type="number"
                min={currentLimit + 1}
                max={24}
                value={newLimitInput}
                onChange={(e) => setNewLimitInput(e.target.value)}
                className="w-full h-11 rounded-lg border border-white/15 bg-[#09090B] px-3.5 font-mono text-sm tabular-nums text-white focus:border-[#C8A24A] focus:outline-none"
              />
            </div>
          </div>
        }
      />

      <PinModal
        open={activeModal?.type === 'clear_stamps'}
        title="Confirm Clear Stamps"
        subtitle={`Reset active stamps (${currentCard?.stamp_count ?? 0}/${currentLimit}) to 0. Previous records remain in Stamp History and Activity Logs.`}
        confirmLabel="Clear Stamps"
        danger
        error={modalError}
        loading={modalLoading}
        onClose={() => setActiveModal(null)}
        onConfirm={handlePinActionConfirm}
        extraContent={
          <div className="space-y-3">
            <div className="rounded-lg border border-red-500/30 bg-red-950/25 p-3.5 text-xs text-red-200 leading-relaxed">
              This will reset the customer&apos;s current active card stamp count to 0. This action is logged permanently with your administrator ID.
            </div>
            <div>
              <label htmlFor="clear-reason" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Reason for Audit Log (Optional)
              </label>
              <input
                id="clear-reason"
                type="text"
                maxLength={140}
                value={clearReason}
                onChange={(e) => setClearReason(e.target.value)}
                placeholder="e.g. Returned garment adjustment"
                className="w-full h-11 rounded-lg border border-white/15 bg-[#09090B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-400 focus:outline-none"
              />
            </div>
          </div>
        }
      />

      <PinModal
        open={activeModal?.type === 'start_next_cycle'}
        title="Start Next Stamp Cycle"
        subtitle={`Issue a fresh 6-stamp active card for Cycle ${(currentCard?.cycle_number ?? 1) + 1} while archiving previous records.`}
        confirmLabel="Start Cycle"
        error={modalError}
        loading={modalLoading}
        onClose={() => setActiveModal(null)}
        onConfirm={handlePinActionConfirm}
      />

      <PinModal
        open={activeModal?.type === 'redeem_reward'}
        title="Redeem Customer Reward"
        subtitle={
          activeModal?.type === 'redeem_reward' ? activeModal.rewardTitle : 'Verify reward redemption'
        }
        confirmLabel="Confirm Redemption"
        error={modalError}
        loading={modalLoading}
        onClose={() => setActiveModal(null)}
        onConfirm={handlePinActionConfirm}
      />
    </main>
  );
}
