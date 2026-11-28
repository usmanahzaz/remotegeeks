import { withPayload } from '@payloadcms/next/withPayload';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Ticket attachments go through server actions: up to 5 files of 10 MB each (checked again on the server)
  experimental: { serverActions: { bodySizeLimit: '26mb' } },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
