import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @returns {import('next').NextConfig} */
export default function nextConfig(phase) {
  const basePath =
    process.env.NEXT_PUBLIC_BASE_PATH ??
    (phase === PHASE_DEVELOPMENT_SERVER ? "" : "/element");

  return {
    output: "export",
    transpilePackages: ["@element/cookie-notice"],
    basePath,
    env: {
      NEXT_PUBLIC_BASE_PATH: basePath,
      NEXT_PUBLIC_CRM_ORIGIN:
        process.env.NEXT_PUBLIC_CRM_ORIGIN ?? "https://crm.element-edu.ru",
    },
  };
}
