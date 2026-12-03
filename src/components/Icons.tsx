import React from 'react';

interface IconProps {
  className?: string;
}

// Bespoke menswear tailoring icons for stamp slots (cycles cleanly for 6, 8, 10, 12+ slots)
export function MenswearStampIcon({ index, className = 'w-6 h-6' }: { index: number; className?: string }) {
  const variant = index % 6;

  switch (variant) {
    case 0:
      // Tailored Blazer / Suit Jacket
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M8.5 3.5L12 10.5L15.5 3.5" />
          <path d="M8.5 3.5L4.5 6L3 13.5L6.5 14.5L7.5 10.5V20.5H16.5V10.5L17.5 14.5L21 13.5L19.5 6L15.5 3.5" />
          <path d="M12 10.5V20.5" />
          <circle cx="14.25" cy="14" r="0.6" fill="currentColor" />
          <circle cx="14.25" cy="17" r="0.6" fill="currentColor" />
        </svg>
      );
    case 1:
      // Crisp Dress Shirt
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9 3.5L12 6.5L15 3.5" />
          <path d="M9 3.5H7.5L3.5 7L6 10.5L7.5 9.5V20.5H16.5V9.5L18 10.5L20.5 7L16.5 3.5H15" />
          <path d="M12 6.5V20.5" />
          <path d="M13.75 11.5H15.25" />
        </svg>
      );
    case 2:
      // Silk Necktie
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9.5 3.5H14.5L13.5 7H10.5L9.5 3.5Z" />
          <path d="M10.5 7L8.75 16.75L12 20.5L15.25 16.75L13.5 7" />
          <path d="M10.2 12.2L14 9.8" />
          <path d="M9.5 15.8L14.6 12.7" />
        </svg>
      );
    case 3:
      // Tailored Trousers
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M6.5 3.5H17.5L18.5 20.5H14L12 10.5L10 20.5H5.5L6.5 3.5Z" />
          <path d="M6.3 6.5H17.7" />
          <path d="M12 3.5V6.5" />
        </svg>
      );
    case 4:
      // Bespoke Bowtie
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M3.5 8.5V15.5L10 13V11L3.5 8.5Z" />
          <path d="M20.5 8.5V15.5L14 13V11L20.5 8.5Z" />
          <rect x="10" y="9.75" width="4" height="4.5" rx="1" />
        </svg>
      );
    case 5:
    default:
      // Atelier Crown / Signature Reward Slot
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M3.5 17.5L5.2 8L9.5 12L12 6.5L14.5 12L18.8 8L20.5 17.5H3.5Z" />
          <path d="M4.5 20H19.5" />
        </svg>
      );
  }
}

export function InstagramLogo({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function WhatsAppLogo({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20.4 11.7a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1.3-4.3a8.5 8.5 0 1 1 15.6-4.5Z" />
      <path d="M9.6 8.9c-.2-.4-.4-.4-.7-.4h-.5c-.2 0-.6.1-.9.5-.3.4-1.1 1.1-1.1 2.7s1.1 3.1 1.3 3.3c.2.2 2.2 3.4 5.4 4.6 2.7 1 3.2.8 3.8.8.6-.1 1.9-.8 2.1-1.5.3-.8.3-1.4.2-1.5-.1-.1-.3-.2-.7-.4s-1.9-.9-2.2-1c-.3-.1-.5-.2-.7.2-.2.3-.8 1-.9 1.2-.2.2-.3.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-2-1.8-2.3-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6-.1-.2-.6-1.6-.8-2.1Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
