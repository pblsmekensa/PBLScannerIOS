export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  ssr: false,
  css: ["~/assets/main.css"],
  // Hanya untuk `npm run dev`. Di Pages, /api dan /socket.io ditangani folder functions/
  nitro: {
    preset: "cloudflare-pages-static",
    devProxy: {
      "/api": { target: process.env.NUXT_API_URL, changeOrigin: true },
    },
  },
  runtimeConfig: {
    public: {
      scannerKey: "", // NUXT_PUBLIC_SCANNER_KEY
      appVersion: "1.1.3", // NUXT_PUBLIC_APP_VERSION
      // Saat dev, socket konek LANGSUNG ke backend; saat production lewat domain sendiri
      socketUrl:
        process.env.NODE_ENV === "development" ? process.env.NUXT_API_URL : "",
    },
  },
  app: {
    head: {
      title: "PBL Ticket Scanner",
      htmlAttrs: { lang: "id" },
      meta: [
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1, viewport-fit=cover",
        },
        { name: "theme-color", content: "#0F1115" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: "PBL Ticket Scanner" },
        {
          name: "apple-mobile-web-app-status-bar-style",
          content: "black-translucent",
        },
      ],
      link: [
        {
          rel: "stylesheet",
          href: "https://cdn.jsdelivr.net/npm/remixicon@4.6.0/fonts/remixicon.css",
        },
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/pwa-180.png" },
        { rel: "icon", type: "image/png", href: "/logo.png" },
        { rel: "apple-touch-icon", href: "/logo.png" },
      ],
    },
  },
});
