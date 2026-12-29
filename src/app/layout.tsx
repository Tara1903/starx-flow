import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono, Cormorant_Garamond, Inter_Tight, Instrument_Serif, Geist_Mono, Barlow } from 'next/font/google';
import localFont from 'next/font/local';
import './globals.css';
import '../styles/public-obsidian.css';
import '../styles/public-redesign.css';
import '../styles/commercial-motion.css';
import '../styles/public-brand.css';
import '../styles/final-blueprint.css';
import '../styles/flagship-polish.css';
import '../styles/starx-motion.css';
import '../styles/starx-lusion.css';
import '../cursor/cursor.css';
import { ClientShell } from '@/components/ClientShell';
import { SEO_CONFIG } from '@/lib/seoConfig';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  variable: '--font-cormorant',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
  preload: false,
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
  preload: false,
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

const playfairDisplay = localFont({
  src: './fonts/playfair-display-latin.woff2',
  variable: '--font-serif',
  weight: '400 700',
  display: 'swap',
  preload: false,
});

const interTight = Inter_Tight({
  subsets: ['latin'],
  variable: '--font-sx-sans',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  preload: false,
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  variable: '--font-sx-serif',
  weight: '400',
  style: ['normal', 'italic'],
  display: 'swap',
  preload: false,
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-sx-mono',
  weight: ['400', '500', '600'],
  display: 'swap',
  preload: false,
});

const barlow = Barlow({
  subsets: ['latin'],
  variable: '--font-barlow',
  weight: ['300', '400', '500', '600'],
  display: 'swap',
  preload: false,
});

export const metadata: Metadata = {
  title: {
    template: `%s | ${SEO_CONFIG.siteName}`,
    default: SEO_CONFIG.siteName,
  },
  description: SEO_CONFIG.defaultDescription,
  applicationName: SEO_CONFIG.siteName,
  manifest: '/manifest.json',
  metadataBase: new URL(SEO_CONFIG.siteUrl),
  openGraph: {
    title: SEO_CONFIG.siteName,
    description: SEO_CONFIG.defaultDescription,
    url: SEO_CONFIG.siteUrl,
    siteName: SEO_CONFIG.siteName,
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: SEO_CONFIG.siteName,
      },
    ],
    locale: SEO_CONFIG.locale,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: SEO_CONFIG.siteName,
    description: SEO_CONFIG.defaultDescription,
    creator: SEO_CONFIG.twitterHandle,
    images: [SEO_CONFIG.defaultOgImage],
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: {
      ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : {}),
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark scroll-smooth ${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable} ${playfairDisplay.variable} ${cormorantGaramond.variable} ${interTight.variable} ${instrumentSerif.variable} ${geistMono.variable} ${barlow.variable}`}
    >
      <head>
        <meta name="theme-color" content={SEO_CONFIG.themeColor} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=location.pathname||'';var app=/^(\\/dashboard|\\/setup|\\/admin|\\/command|\\/login|\\/signup|\\/auth)/.test(p);if(!app)return;var m=localStorage.getItem('starx_theme');var d=m==='light'?false:m==='dark'?true:m==='system'?!(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches):true;document.documentElement.classList.toggle('dark',d);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen text-ink font-sans overflow-x-hidden bg-canvas flex flex-col relative z-0 selection:bg-emerald-500/30">
        <ClientShell>{children}</ClientShell>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
