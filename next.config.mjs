import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: false,
  serverExternalPackages: ['@anthropic-ai/sdk'],
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
