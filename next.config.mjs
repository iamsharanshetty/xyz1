import { withPayload } from '@payloadcms/next/withPayload'

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    // This will still show warnings but won't fail the build
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Ignore TypeScript errors during build (temporary)
    ignoreBuildErrors: true,
  },
  // Optimize for production
  reactStrictMode: true,
  // Suppress warnings about missing alt attributes temporarily
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default withPayload(nextConfig);
