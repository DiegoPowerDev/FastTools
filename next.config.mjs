/** @type {import('next').NextConfig} */
const nextConfig = {
  // El SDK de Adobe usa módulos de Node (log4js, axios): no empaquetarlo.
  serverExternalPackages: ["@adobe/pdfservices-node-sdk"],
};

export default nextConfig;
