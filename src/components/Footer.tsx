import React from 'react';
import { Lock } from 'lucide-react';
import { STORE_CONFIG } from '../config/store';
import { InstagramLogo, WhatsAppLogo } from './Icons';

interface FooterProps {
  onOpenAdminGate: () => void;
}

export function Footer({ onOpenAdminGate }: FooterProps) {
  return (
    <footer id="contact" className="border-t border-white/10 bg-[#070709]">
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/10">
          {/* Brand Column */}
          <div className="md:col-span-5">
            <p className="font-editorial text-2xl font-semibold tracking-[0.14em] text-white">
              {STORE_CONFIG.brandName}
            </p>
            <p className="mt-3 max-w-sm text-sm text-zinc-400 leading-relaxed">
              Bespoke tailoring and contemporary menswear. Collect digital stamps on every store visit and unlock complimentary atelier privileges.
            </p>
          </div>

          {/* Connect Column: Official Instagram & WhatsApp */}
          <div className="md:col-span-7 flex flex-col sm:flex-row sm:items-center md:justify-end gap-4">
            <a
              href={STORE_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-3 rounded-xl border border-white/12 bg-[#111114] px-5 py-3.5 text-sm font-medium text-white hover:border-[#C8A24A]/60 hover:text-[#DFC070] transition-colors whitespace-nowrap shrink-0"
              aria-label="Follow YOS MEN'S WEAR on Instagram"
            >
              <InstagramLogo className="w-5 h-5 text-[#DFC070]" />
              <span>Instagram</span>
              <span className="text-xs text-zinc-400 font-normal">{STORE_CONFIG.instagramHandle}</span>
            </a>

            <a
              href={STORE_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-3 rounded-xl border border-white/12 bg-[#111114] px-5 py-3.5 text-sm font-medium text-white hover:border-[#C8A24A]/60 hover:text-[#DFC070] transition-colors whitespace-nowrap shrink-0"
              aria-label="Chat with YOS MEN'S WEAR on WhatsApp"
            >
              <WhatsAppLogo className="w-5 h-5 text-[#DFC070]" />
              <span>WhatsApp</span>
              <span className="text-xs text-zinc-400 font-mono tabular-nums font-normal">
                {STORE_CONFIG.whatsappDisplay}
              </span>
            </a>
          </div>
        </div>

        {/* Bottom Quiet Bar with Discreet Hidden Admin Access */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center gap-2">
            <span>© {new Date().getFullYear()} YOS MEN&apos;S WEAR</span>
            <span aria-hidden="true">·</span>
            <span>Digital Loyalty Program</span>
          </div>

          {/* Small discreet hidden admin portal trigger */}
          <button
            type="button"
            onClick={onOpenAdminGate}
            className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 hover:text-zinc-300 transition-colors py-1.5 px-2 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C8A24A]"
            title="Authorized Store Desk"
            aria-label="Staff access"
          >
            <Lock className="w-3 h-3" />
            <span>Desk</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
