import { MetadataRoute } from 'next';
import { SEO_CONFIG } from '@/lib/seoConfig';

// Keep /login and /signup crawlable so search engines can read their noindex meta tag
const privateRoutes = [
  '/dashboard',
  '/admin',
  '/command',
  '/setup',
  '/api',
  '/pair',
  '/oauth',
  '/auth',
  '/chat',
  '/intake',
  '/book',
  '/cursor-playground',
  '/motion-prototype',
  '/optical-studio',
  '/pay',
  '/signup/invite',
];
const privatePaths = privateRoutes.flatMap(route => [route + '$', route + '/', route + '?']);

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // 1. Traditional Web Search Crawlers (explicit Googlebot/Bingbot + universal fallback)
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
        ],
        allow: '/',
        disallow: privatePaths,
      },
      {
        userAgent: '*',
        allow: '/',
        disallow: privatePaths,
      },
      // 2. Commercial AI Search Retrieval & Answer Engines (Real-time citation indexers)
      {
        userAgent: [
          'OAI-SearchBot',
          'PerplexityBot',
          'Claude-SearchBot',
        ],
        allow: ['/', '/llms.txt', '/llms-full.txt'],
        disallow: privatePaths,
      },
      // 3. User-Triggered Interactive Fetching (On-demand URL retrieval by end users)
      {
        userAgent: [
          'ChatGPT-User',
        ],
        allow: ['/', '/llms.txt', '/llms-full.txt'],
        disallow: privatePaths,
      },
      // 4. Foundation Model Training & Data Mining (Authorized for StarX-Flow AI discovery)
      {
        userAgent: [
          'GPTBot',
          'ClaudeBot',
          'Google-Extended',
          'Applebot-Extended',
        ],
        allow: ['/', '/llms.txt', '/llms-full.txt'],
        disallow: privatePaths,
      },
      // 5. Aggressive Bulk Scrapers & Low-Attribution Harvesters
      {
        userAgent: [
          'Bytespider',
          'CCBot',
        ],
        disallow: ['/'],
      },
    ],
    sitemap: `${SEO_CONFIG.siteUrl}/sitemap.xml`,
  };
}
