export interface TranslateResult {
  translatedText: string;
  manualRequired?: boolean;
}

export async function autoTranslateText(
  text: string,
  from: 'ar' | 'en' = 'ar',
  to: 'ar' | 'en' = 'en'
): Promise<TranslateResult> {
  const clean = String(text || '').trim();
  if (!clean) return { translatedText: '' };
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, from, to }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; translatedText?: string };
      if (data.ok && data.translatedText) {
        return { translatedText: data.translatedText };
      }
    }
  } catch {
    // ignore
  }
  return { translatedText: '', manualRequired: true };
}
