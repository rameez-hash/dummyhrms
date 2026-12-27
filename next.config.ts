import type { NextConfig } from "next";

// Dummy US HRMS uses Eastern Time for server-side Date operations
process.env.TZ = 'America/New_York';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core', 'pdfkit'],
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: 'bmdhouse.com',
      },
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
    ],
    unoptimized: true,
  },
};

export default nextConfig;
