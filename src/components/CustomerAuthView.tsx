import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, KeyRound, Pause, Phone, Play, User, Volume2, VolumeX } from 'lucide-react';
import { STORE_CONFIG } from '../config/store';
import { api } from '../lib/api';
import type { CustomerProfile } from '../types';
import { StampCard } from './StampCard';

interface CustomerAuthViewProps {
  onAuthenticated: (token: string, profile: CustomerProfile) => void;
}

const PREVIEW_CARD = {
  id: 'preview_card',
  customer_id: 'preview',
  card_number: 'YOS-604920',
  cycle_number: 1,
  stamp_count: 4,
  stamp_limit: 6,
  status: 'active' as const,
  created_at: new Date().toISOString(),
  completed_at: null,
  updated_at: new Date().toISOString(),
};

function GalleryVideoCard({
  src,
  title,
  caption,
}: {
  src: string;
  title: string;
  caption: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);

  function togglePlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }

  function toggleMute() {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  }

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/12 bg-[#09090B] aspect-[9/16] shadow-[0_24px_70px_-28px_rgba(0,0,0,0.9)]">
      <video
        ref={videoRef}
        src={src}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="h-full w-full object-cover"
      />

      {/* Measured contrast scrim for caption & playback controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#DFC070] truncate">{caption}</p>
          <p className="mt-0.5 font-editorial text-xl font-semibold text-white truncate">
            {title}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? `Unmute ${title}` : `Mute ${title}`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm hover:border-[#C8A24A] hover:text-[#DFC070] transition-colors"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm hover:border-[#C8A24A] hover:text-[#DFC070] transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CustomerAuthView({ onAuthenticated }: CustomerAuthViewProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Login OTP state
  const [loginMobile, setLoginMobile] = useState('');
  const [otpStep, setOtpStep] = useState<'mobile' | 'code'>('mobile');
  const [otpCode, setOtpCode] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [otpFirstName, setOtpFirstName] = useState<string>('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setRegError(null);
    setRegLoading(true);
    try {
      const result = await api.registerCustomer(fullName, regMobile);
      onAuthenticated(result.token, result.profile);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setRegLoading(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.requestCustomerOtp(loginMobile);
      setPreviewOtp(res.previewOtp);
      setOtpFirstName(res.customerFirstName);
      setOtpStep('code');
      setOtpCode('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.verifyCustomerOtp(loginMobile, otpCode);
      onAuthenticated(res.token, res.profile);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoginLoading(false);
    }
  }

  return (
    <main>
      {/* Hero & Member Portal Split */}
      <section id="loyalty-card" className="relative overflow-hidden border-b border-white/10">
        {/* Background Editorial Atelier Photo with Measured Contrast Scrim */}
        <div className="pointer-events-none absolute inset-0">
          {!heroImgFailed ? (
            <img
              src={STORE_CONFIG.heroImage}
              alt="YOS MEN'S WEAR bespoke atelier interior"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover object-center opacity-35"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#141418] via-[#09090B] to-[#1A150B]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/90 to-[#09090B]/70" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-[#09090B]/60" />
        </div>

        <div className="relative mx-auto max-w-6xl px-5 sm:px-8 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Editorial Copy Left */}
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-medium tracking-[0.22em] text-[#DFC070] uppercase">
                Bespoke Member Privileges
              </p>
              <h1
                className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] text-white"
                style={{ textWrap: 'balance' }}
              >
                Your Private Digital Stamp Card at YOS Men&apos;s Wear.
              </h1>
              <p className="max-w-xl text-base text-zinc-300 leading-relaxed">
                Every tailored piece brings you closer to a complimentary atelier reward. Collect six golden stamps on your personal digital card—verified seamlessly at the boutique counter with instant updates.
              </p>

              <div className="grid grid-cols-3 gap-6 pt-4 border-t border-white/10 max-w-lg">
                <div>
                  <p className="font-editorial text-3xl font-semibold text-white tabular-nums">6</p>
                  <p className="mt-1 text-xs text-zinc-400">Stamps per cycle</p>
                </div>
                <div>
                  <p className="font-editorial text-3xl font-semibold text-[#DFC070] tabular-nums">1:1</p>
                  <p className="mt-1 text-xs text-zinc-400">Unique member card</p>
                </div>
                <div>
                  <p className="font-editorial text-3xl font-semibold text-white">Live</p>
                  <p className="mt-1 text-xs text-zinc-400">Instant stamp sync</p>
                </div>
              </div>
            </div>

            {/* Member Registration / OTP Sign-In Panel Right */}
            <div className="lg:col-span-6">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl border border-white/12 bg-[#111114]/95 backdrop-blur-md p-6 sm:p-8 shadow-2xl"
              >
                {/* Mode Segmented Switch */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#09090B] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setLoginError(null);
                    }}
                    className={`py-2.5 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      mode === 'register'
                        ? 'bg-[#C8A24A] text-[#09090B] font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setRegError(null);
                    }}
                    className={`py-2.5 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      mode === 'login'
                        ? 'bg-[#C8A24A] text-[#09090B] font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Member Login
                  </button>
                </div>

                {mode === 'register' ? (
                  <form onSubmit={handleRegister} className="mt-6 space-y-5">
                    <div>
                      <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-white">
                        Claim Your Stamp Card
                      </h2>
                      <p className="mt-1 text-sm text-zinc-400">
                        Register once with your name and mobile number to activate your 6-stamp loyalty card.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label htmlFor="reg-fullname" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Full Name
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="reg-fullname"
                            type="text"
                            required
                            minLength={2}
                            maxLength={80}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="e.g. Kabir Sharma"
                            className="w-full h-12 rounded-lg border border-white/15 bg-[#09090B] pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-mobile" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Mobile Number
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="reg-mobile"
                            type="tel"
                            required
                            value={regMobile}
                            onChange={(e) => setRegMobile(e.target.value)}
                            placeholder="e.g. 9876543210"
                            className="w-full h-12 rounded-lg border border-white/15 bg-[#09090B] pl-10 pr-4 font-mono text-sm tabular-nums text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
                          />
                        </div>
                      </div>
                    </div>

                    {regError && (
                      <p className="text-sm text-red-400" role="alert">
                        {regError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={regLoading}
                      className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-lg bg-[#C8A24A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#DFC070] transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <span>{regLoading ? 'Creating Account...' : 'Create Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <p className="text-xs text-zinc-500 text-center">
                      Each mobile number holds one active digital loyalty card with permanent history.
                    </p>
                  </form>
                ) : (
                  <div className="mt-6 space-y-5">
                    <div>
                      <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-white">
                        Welcome Back
                      </h2>
                      <p className="mt-1 text-sm text-zinc-400">
                        Sign in securely with your registered mobile number and a one-time verification code.
                      </p>
                    </div>

                    {otpStep === 'mobile' ? (
                      <form onSubmit={handleRequestOtp} className="space-y-4">
                        <div>
                          <label htmlFor="login-mobile" className="block text-xs font-medium text-zinc-300 mb-1.5">
                            Registered Mobile Number
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="login-mobile"
                              type="tel"
                              required
                              value={loginMobile}
                              onChange={(e) => setLoginMobile(e.target.value)}
                              placeholder="Enter mobile number"
                              className="w-full h-12 rounded-lg border border-white/15 bg-[#09090B] pl-10 pr-4 font-mono text-sm tabular-nums text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
                            />
                          </div>
                        </div>

                        {loginError && (
                          <p className="text-sm text-red-400" role="alert">
                            {loginError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={loginLoading}
                          className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-lg bg-[#C8A24A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#DFC070] transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          <span>{loginLoading ? 'Sending OTP...' : 'Send Verification Code'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <p className="text-xs text-zinc-500 text-center">
                          Demo member numbers available for testing: <span className="font-mono text-zinc-400">9876543210</span> · <span className="font-mono text-zinc-400">9123456789</span>
                        </p>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyOtp} className="space-y-4">
                        {/* Preview SMS delivery card so OTP login is fully testable without paid SMS gateway */}
                        {previewOtp && (
                          <div className="rounded-xl border border-[#C8A24A]/35 bg-[#17130A] p-4 text-xs text-zinc-200">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#DFC070]">
                                Verification Code for {otpFirstName}
                              </span>
                              <span className="font-mono text-base font-semibold tracking-[0.2em] text-white tabular-nums">
                                {previewOtp}
                              </span>
                            </div>
                            <p className="mt-1 text-zinc-400">
                              Valid for 5 minutes. Enter this 6-digit code below to open your card.
                            </p>
                          </div>
                        )}

                        <div>
                          <label htmlFor="otp-code" className="block text-xs font-medium text-zinc-300 mb-1.5">
                            6-Digit Verification Code
                          </label>
                          <div className="relative">
                            <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="otp-code"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              required
                              autoFocus
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="000000"
                              className="w-full h-12 rounded-lg border border-white/15 bg-[#09090B] pl-10 pr-4 font-mono text-lg tracking-[0.35em] tabular-nums text-white placeholder:text-zinc-600 focus:border-[#C8A24A] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25"
                            />
                          </div>
                        </div>

                        {loginError && (
                          <p className="text-sm text-red-400" role="alert">
                            {loginError}
                          </p>
                        )}

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpStep('mobile');
                              setLoginError(null);
                              setPreviewOtp(null);
                            }}
                            className="px-4 h-12 rounded-lg border border-white/12 text-sm text-zinc-300 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                          >
                            Change Number
                          </button>
                          <button
                            type="submit"
                            disabled={loginLoading || otpCode.length !== 6}
                            className="flex-1 h-12 inline-flex items-center justify-center gap-2 rounded-lg bg-[#C8A24A] px-5 text-sm font-semibold text-[#09090B] hover:bg-[#DFC070] transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            <span>{loginLoading ? 'Verifying...' : 'Verify & Open Card'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works & Interactive Card Preview */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-5 sm:px-8 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-8">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] text-[#DFC070] uppercase">
                How It Works
              </p>
              <h2
                className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Effortless Loyalty, Tailored to Every Visit.
              </h2>
            </div>

            <div className="space-y-6 divide-y divide-white/10">
              <div className="pt-0">
                <h3 className="text-base font-semibold text-white font-sans">
                  01. Activate Your Card
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                  Register with your full name and mobile number. Your unique 6-slot digital card is generated immediately.
                </p>
              </div>
              <div className="pt-5">
                <h3 className="text-base font-semibold text-white font-sans">
                  02. Collect Verified Gold Stamps
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                  At checkout, share your mobile number with our store stylist. Your card updates live with a golden checkmark seal.
                </p>
              </div>
              <div className="pt-5">
                <h3 className="text-base font-semibold text-white font-sans">
                  03. Unlock Bespoke Rewards
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                  Complete all six stamps to unlock your YOS MEN&apos;S WEAR signature reward, then seamlessly start your next loyalty cycle.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <StampCard
              customerName="Member Preview"
              mobileNumber="+91 98765 43210"
              card={PREVIEW_CARD}
              compact
            />
          </div>
        </div>
      </section>

      {/* Store Gallery Section */}
      <section id="gallery" className="border-t border-white/10 bg-[#0D0D10]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <p className="text-xs font-medium tracking-[0.2em] text-[#DFC070] uppercase">
                Store Gallery
              </p>
              <h2
                className="font-editorial text-3xl sm:text-4xl font-semibold text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Inside YOS Men&apos;s Wear.
              </h2>
              <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                Step inside our flagship boutique—where curated menswear, crisp tailoring, and effortless personal service meet a permanent digital loyalty experience.
              </p>

              <ul className="space-y-3 pt-2 text-sm text-zinc-300">
                <li className="flex items-center gap-3">
                  <CheckCircle2 className="w-4 h-4 text-[#DFC070] shrink-0" />
                  <span>Protected by boutique PIN verification on every stamp</span>
                </li>
                <li className="flex items-center gap-3">
                  <CheckCircle2 className="w-4 h-4 text-[#DFC070] shrink-0" />
                  <span>Full archive of previous completed cards and redeemed rewards</span>
                </li>
                <li className="flex items-center gap-3">
                  <CheckCircle2 className="w-4 h-4 text-[#DFC070] shrink-0" />
                  <span>Private customer dashboard accessible only with your verified OTP</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
              {STORE_CONFIG.galleryVideos.map((video) => (
                <GalleryVideoCard
                  key={video.id}
                  src={video.src}
                  title={video.title}
                  caption={video.caption}
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
