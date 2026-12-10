import type { NextConfig } from "next";

const rawBackendUrl = process.env.BACKEND_URL || "";
const BACKEND_URL =
  process.env.VERCEL &&
  (!rawBackendUrl || rawBackendUrl.includes("127.0.0.1") || rawBackendUrl.includes("localhost"))
    ? "https://api.kanle.net"
    : rawBackendUrl || "http://localhost:4000";

const MEDIA_ORIGIN = (
  process.env.NEXT_PUBLIC_MEDIA_ORIGIN || BACKEND_URL
).replace(/\/$/, "");

const isEsaBuild = process.env.ESA_BUILD === "1";
const isVercelBuild = process.env.VERCEL === "1";

const nextConfig: NextConfig = {
  // ESA / Vercel 使用默认 .next 产物；EdgeOne / 本地 PM2 继续使用 standalone。
  output: isEsaBuild || isVercelBuild ? undefined : "standalone",
  compress: true,
  staticPageGenerationTimeout: 300,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cravatar.cn",
      },
      {
        protocol: "https",
        hostname: "cravatar.com",
      },
      {
        protocol: "https",
        hostname: "cn.cravatar.com",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
      {
        protocol: "https",
        hostname: "kanle.net",
      },
      {
        protocol: "https",
        hostname: "api.kanle.net",
      },
      {
        protocol: "https",
        hostname: "img.kanle.net",
      },
      {
        protocol: "https",
        hostname: "gimg0.baidu.com",
      },
      {
        protocol: "https",
        hostname: "img1.doubanio.com",
      },
      {
        protocol: "https",
        hostname: "img2.doubanio.com",
      },
      {
        protocol: "https",
        hostname: "img3.doubanio.com",
      },
      {
        protocol: "https",
        hostname: "img9.doubanio.com",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "4000",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/post/:id",
        destination: "/moments/:id",
        permanent: true,
      },
      {
        source: "/profile",
        destination: "/archives",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      afterFiles: [
        {
          source: "/api/:path*",
          destination: `${BACKEND_URL}/api/:path*`,
        },
        {
          source: "/uploads/:path*",
          destination: `${MEDIA_ORIGIN}/uploads/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
