const LOCAL_AR_TO_EN: [string, string][] = [
  ['شاورما دجاج', 'Chicken Shawarma'],
  ['شاورما لحم', 'Beef Shawarma'],
  ['شاورما', 'Shawarma'],
  ['سوري', 'Syrian'],
  ['دمشقي', 'Damascene'],
  ['كريسبي', 'Crispy Chicken'],
  ['إسكالوب', 'Escalope'],
  ['شيش طاووق', 'Shish Tawook'],
  ['ماريا', 'Maria Saj'],
  ['صينية', 'Tray'],
  ['وجبة', 'Meal'],
  ['ساندوتش', 'Sandwich'],
  ['بطاطس', 'Fries'],
  ['ثومية', 'Garlic Toum'],
  ['مخلل', 'Pickles'],
  ['فرع', 'Branch'],
  ['وسط البلد', 'Downtown'],
  ['مصر الجديدة', 'Heliopolis'],
  ['مدينة نصر', 'Nasr City'],
  ['إمبابة', 'Imbaba'],
  ['دجاج', 'Chicken'],
  ['لحم', 'Beef'],
  ['كبير', 'Large'],
  ['صغير', 'Small'],
  ['دبل', 'Double'],
  ['سنجل', 'Single'],
];

export function quickLocalTranslate(text: string): string {
  let out = String(text || '').trim();
  for (const [ar, en] of LOCAL_AR_TO_EN) {
    if (out.includes(ar)) {
      out = out.replaceAll(ar, en);
    }
  }
  return out;
}

export async function autoTranslateText(
  text: string,
  from: 'ar' | 'en' = 'ar',
  to: 'ar' | 'en' = 'en'
): Promise<string> {
  const clean = String(text || '').trim();
  if (!clean) return '';
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, from, to }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; translatedText?: string };
      if (data.ok && data.translatedText) {
        return data.translatedText;
      }
    }
  } catch {
    // fallback below
  }
  return to === 'en' ? quickLocalTranslate(clean) : clean;
}
