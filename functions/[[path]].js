import worker from '../worker.js';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const { pathname } = url;

  if (pathname === '/manifest.json' || pathname.startsWith('/api/')) {
    const envWithAssets = {
      ...context.env,
      ASSETS: context.env.ASSETS || {
        fetch: (req) => context.next(req),
      },
    };
    return worker.fetch(context.request, envWithAssets, context);
  }

  const response = await context.next();
  const lastSegment = pathname.split('/').pop() || '';
  if (
    response.status === 404 &&
    context.request.method === 'GET' &&
    !lastSegment.includes('.') &&
    context.env.ASSETS
  ) {
    return context.env.ASSETS.fetch(new Request(new URL('/index.html', url), context.request));
  }
  return response;
}
