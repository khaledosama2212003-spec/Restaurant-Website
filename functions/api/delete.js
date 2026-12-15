import { handleR2Delete } from '../../worker.js';

export async function onRequestDelete(context) {
  return handleR2Delete(context.request, context.env);
}

export async function onRequestPost(context) {
  return handleR2Delete(context.request, context.env);
}
