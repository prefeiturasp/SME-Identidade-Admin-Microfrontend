/** @type {import('next').NextConfig} */
const basePath = process.env.NEXT_BASE_PATH ?? "/admin";
const nextConfig = {
  output: "standalone",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
}

export default nextConfig
