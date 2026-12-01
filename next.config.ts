import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Все страницы CRM динамические (данные зависят от пользователя), Cache Components не используем.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
