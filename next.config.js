/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/api/sxie/**': ['./.sxie-native/*.node'],
    '/api/cron/process-jobs': ['./.sxie-native/*.node'],
    '/api/webhooks/**': ['./.sxie-native/*.node'],
    '/api/ai/**': ['./.sxie-native/*.node'],
    '/api/agents/**': ['./.sxie-native/*.node'],
    '/api/chat': ['./.sxie-native/*.node'],
    '/api/intelligence/knowledge/publication': ['./.sxie-native/*.node'],
    '/api/integrations/**/webhook': ['./.sxie-native/*.node'],
    '/api/jobs/run': ['./.sxie-native/*.node'],
    '/api/whatsapp/webhook': ['./.sxie-native/*.node'],
  },
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'i.pravatar.cc',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      }
    ],
  },
  async headers() {
    if (process.env.STARX_STAGING_SALES_ENABLED === 'true' || process.env.VERCEL_ENV === 'preview') {
      return [
        {
          source: '/:path*',
          headers: [
            {
              key: 'X-Robots-Tag',
              value: 'noindex, nofollow, noarchive',
            },
          ],
        },
      ];
    }
    return [];
  },
};

export default nextConfig;
