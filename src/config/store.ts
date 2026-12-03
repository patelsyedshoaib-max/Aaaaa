// Store social & branding configuration
// Replace VITE_INSTAGRAM_URL and VITE_WHATSAPP_NUMBER in your environment
// or update the fallback constants below with your store's live handles.

const rawInstagram = import.meta.env.VITE_INSTAGRAM_URL as string | undefined;
const rawWhatsapp = import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined;

function sanitizeExternalUrl(url: string, fallback: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/yosmenswear/'; // [ADD INSTAGRAM PROFILE URL]
const DEFAULT_WHATSAPP_NUMBER = '919876543210'; // [ADD STORE WHATSAPP NUMBER]

const cleanWhatsappDigits = (rawWhatsapp && rawWhatsapp.trim().length > 0
  ? rawWhatsapp
  : DEFAULT_WHATSAPP_NUMBER
).replace(/\D/g, '');

const whatsappPrefill = encodeURIComponent(
  "Hello YOS MEN'S WEAR, I have a question regarding my Digital Loyalty Stamp Card."
);

export const STORE_CONFIG = {
  brandName: "YOS MEN'S WEAR",
  instagramHandle: '@yosmenswear',
  instagramUrl: sanitizeExternalUrl(
    rawInstagram && rawInstagram.trim().length > 0 ? rawInstagram.trim() : DEFAULT_INSTAGRAM_URL,
    DEFAULT_INSTAGRAM_URL
  ),
  whatsappDisplay: rawWhatsapp && rawWhatsapp.trim().length > 0 ? rawWhatsapp.trim() : '+91 98765 43210',
  whatsappUrl: `https://wa.me/${cleanWhatsappDigits || DEFAULT_WHATSAPP_NUMBER}?text=${whatsappPrefill}`,
  heroImage: '/src/assets/images/hero_yos_menswear_atelier_1796026550757.jpg',
  craftImage: '/src/assets/images/yos_tailoring_craft_detail_1796026551571.jpg',
  galleryVideos: [
    {
      id: 'yos-counter-tour',
      title: 'The YOS Counter & Showroom',
      caption: 'Boutique Tour · Flagship Floor',
      src: '/assets/aistudio/WhatsApp_Video_2026-11-30_at_3.57.42_PM_8fad79fc.mp4',
    },
    {
      id: 'yos-lighting-reveal',
      title: 'Boutique Ambience & Racks',
      caption: 'Curated Menswear · Interior',
      src: '/assets/aistudio/WhatsApp_Video_2026-11-30_at_3.57.41_PM_3c1bfbf7.mp4',
    },
  ],
};
