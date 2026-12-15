import { handleR2Delete, handleR2Serve } from '../../../worker.js';

export async function onRequestGet(context) {
  const key = Array.isArray(context.params?.key)
    ? context.params.key.join('/')
    : context.params?.key || '';
  return handleR2Serve(context.request, context.env, key);
}

export async function onRequestDelete(context) {
  const key = Array.isArray(context.params?.key)
    ? context.params.key.join('/')
    : context.params?.key || '';
  return handleR2Delete(context.request, context.env, key);
}
