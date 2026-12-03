import React, { useCallback, useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { STORE_CONFIG } from './config/store';
import { api } from './lib/api';
import type { AdminUser, CustomerProfile } from './types';
import { AdminPortal } from './components/AdminPortal';
import { CustomerAuthView } from './components/CustomerAuthView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { Footer } from './components/Footer';
import { PinModal } from './components/PinModal';

type AppView = 'customer' | 'admin';

export default function App() {
  // Tokens held strictly in React memory (never persisted in localStorage)
  const [view, setView] = useState<AppView>('customer');

  // Customer session state
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);

  // Hidden Admin Gate & Session state
  const [gateModalOpen, setGateModalOpen] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateLoading, setGateLoading] = useState(false);
  const [gateToken, setGateToken] = useState<string | null>(null);
  const [adminNeedsBootstrap, setAdminNeedsBootstrap] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Support direct protected URL entry (/admin or #admin) — still enforces Security PIN Gate first
  useEffect(() => {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    if (path === '/admin' || hash === '#admin' || hash === '#admin-portal') {
      setGateModalOpen(true);
    }
  }, []);

  const handleOpenAdminGate = useCallback(() => {
    if (adminToken && adminUser) {
      setView('admin');
      return;
    }
    if (gateToken) {
      setView('admin');
      return;
    }
    setGateError(null);
    setGateModalOpen(true);
  }, [adminToken, adminUser, gateToken]);

  async function handleVerifyGatePin(pin: string) {
    setGateError(null);
    setGateLoading(true);
    try {
      const res = await api.verifyAdminGatePin(pin);
      setGateToken(res.gateToken);
      setAdminNeedsBootstrap(res.needsBootstrap);
      setGateModalOpen(false);
      setView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Invalid Security PIN.');
    } finally {
      setGateLoading(false);
    }
  }

  function handleCustomerAuthenticated(token: string, profile: CustomerProfile) {
    setCustomerToken(token);
    setCustomerProfile(profile);
    setView('customer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const handleCustomerLogout = useCallback(() => {
    setCustomerToken(null);
    setCustomerProfile(null);
  }, []);

  function handleAdminAuthenticated(token: string, admin: AdminUser) {
    setAdminToken(token);
    setAdminUser(admin);
    setAdminNeedsBootstrap(false);
  }

  const handleAdminLogout = useCallback(() => {
    setAdminToken(null);
    setAdminUser(null);
    setGateToken(null);
    setView('customer');
  }, []);

  function scrollToSection(id: string) {
    if (view !== 'customer') {
      setView('customer');
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#09090B] text-[#FAFAFA]">
      {/* Clean 3-Zone Top Bar Contract (No Admin links exposed to customers) */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setView('customer');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-editorial text-xl sm:text-2xl font-semibold tracking-[0.16em] text-white whitespace-nowrap shrink-0 hover:text-[#DFC070] transition-colors"
          >
            {STORE_CONFIG.brandName}
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          {view === 'customer' && !customerToken ? (
            <nav className="hidden md:flex items-center gap-7 text-sm text-zinc-400">
              <button
                type="button"
                onClick={() => scrollToSection('loyalty-card')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Loyalty Card
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('how-it-works')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('gallery')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Gallery
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Contact
              </button>
            </nav>
          ) : (
            <div className="hidden md:block" />
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {view === 'admin' ? (
              <button
                type="button"
                onClick={() => setView('customer')}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-white/15 text-white hover:border-[#C8A24A] transition-colors whitespace-nowrap shrink-0"
              >
                Exit Desk
              </button>
            ) : customerToken ? (
              <button
                type="button"
                onClick={handleCustomerLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-white/15 text-zinc-200 hover:border-white/35 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => scrollToSection('loyalty-card')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C8A24A] text-[#09090B] hover:bg-[#DFC070] transition-colors whitespace-nowrap shrink-0"
              >
                Member Access
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1">
        {view === 'admin' && gateToken ? (
          <AdminPortal
            gateToken={gateToken}
            needsBootstrap={adminNeedsBootstrap}
            adminToken={adminToken}
            adminUser={adminUser}
            onAdminAuthenticated={handleAdminAuthenticated}
            onAdminLogout={handleAdminLogout}
            onExitPortal={() => setView('customer')}
          />
        ) : customerToken && customerProfile ? (
          <CustomerDashboard
            token={customerToken}
            initialProfile={customerProfile}
            onSessionExpired={handleCustomerLogout}
          />
        ) : (
          <CustomerAuthView onAuthenticated={handleCustomerAuthenticated} />
        )}
      </div>

      {/* Footer with Instagram, WhatsApp & Discreet Hidden Admin Gate Trigger */}
      <Footer onOpenAdminGate={handleOpenAdminGate} />

      {/* Hidden Admin Security PIN Gate Modal */}
      <PinModal
        open={gateModalOpen}
        title="Authorized Desk Access"
        subtitle="Enter the Store Security PIN to open the Administrator Login."
        confirmLabel="Unlock Admin Login"
        error={gateError}
        loading={gateLoading}
        onClose={() => {
          setGateModalOpen(false);
          setGateError(null);
        }}
        onConfirm={handleVerifyGatePin}
      />
    </div>
  );
}
