import { handleR2Upload } from '../../worker.js';

export async function onRequestPost(context) {
  return handleR2Upload(context.request, context.env);
}
