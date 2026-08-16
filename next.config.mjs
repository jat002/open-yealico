/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 抓取目标多为 http 或不带 charset 的站点，避免 Next 自行嗅探导致误判
  experimental: {},
};

export default nextConfig;
