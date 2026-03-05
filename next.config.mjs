import { withPayload } from '@payloadcms/next/withPayload'

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    // Fail the build if there are eslint errors
    ignoreDuringBuilds: false,
  },
  typescript: {
    // Fail the build if there are typescript errors
    ignoreBuildErrors: false,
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
