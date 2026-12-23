type Context = { request: Request; env: { NUXT_API_URL: string } };

// Hanya endpoint yang dipakai scanner
const ALLOWED = ["", "tickets/scan", "tickets/scannerStatus", "configs/getHomeIcon", "app/version"];

export function onRequest({ request, env }: Context) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
  if (!ALLOWED.includes(path)) return new Response("Not found", { status: 404 });
  const target = `${env.NUXT_API_URL.replace(/\/+$/, "")}/${path}${url.search}`;
  return fetch(new Request(target, request));
}
