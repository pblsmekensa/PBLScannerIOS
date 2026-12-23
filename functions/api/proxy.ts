import type { Context } from "../../types/t";

const ALLOWED = [
  "tickets/scan",
  "tickets/scannerStatus",
  "configs/getHomeIcon",
];
const FORWARD = [
  "content-type",
  "x-scanner-key",
  "x-app-version",
  "x-device-id",
];

export async function onRequest({ request, env }: Context) {
  const query = new URL(request.url).searchParams;
  const target = `${query.get("path")}/${query.get("ep")}`;
  if (!ALLOWED.includes(target))
    return new Response("Invalid path or endpoint", { status: 400 });

  const headers = new Headers();
  for (const name of FORWARD) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  return fetch(`${env.NUXT_API_URL.replace(/\/+$/, "")}/${target}`, {
    method: request.method,
    headers,
    body: request.method === "POST" ? await request.text() : undefined,
  });
}
