type Context = { request: Request; env: { NUXT_API_URL: string } };

export function onRequest({ request, env }: Context) {
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.NUXT_API_URL);
  return fetch(new Request(target, request));
}
