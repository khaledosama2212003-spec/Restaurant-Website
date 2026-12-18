import { ensureCoreSchema, getDbBinding } from './api/_init.js';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const isApi = url.pathname.startsWith('/api/');

  try {
    const db = getDbBinding(context.env);
    if (db) {
      await ensureCoreSchema(db);
    }
    return await context.next();
  } catch (err) {
    if (isApi) {
      return Response.json(
        {
          ok: false,
          success: false,
          error: err?.message || 'حدث خطأ في قاعدة البيانات أو الخادم.',
        },
        {
          status: 500,
          headers: {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        }
      );
    }
    try {
      return await context.next();
    } catch {
      return new Response('Internal Server Error', { status: 500 });
    }
  }
}
