import type { Language } from '../i18n'

const stopWords = [
  'for', 'with', 'during', 'between', 'starting', 'from', 'on', 'under', 'budget',
  'in january', 'in february', 'in march', 'in april', 'in may', 'in june',
  'in july', 'in august', 'in september', 'in october', 'in november', 'in december',
  'in spring', 'in summer', 'in autumn', 'in fall', 'in winter',
]

const numberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10,
}

const interestRules = [
  { name: 'Food', pattern: /\b(food|restaurant|cuisine|culinary|cafes?|coffee)\b|खाना|खाने|भोजन|रेस्तरां|कैफ़े|食事|料理|レストラン|カフェ|comida|restaurantes?|cocina|cafés?|nourriture|restaurants?|cuisine|gastronomie/i },
  { name: 'Culture', pattern: /\b(culture|histories|history|historic|museums?|temples?|art|heritage)\b|संस्कृति|इतिहास|संग्रहालय|मंदिर|मंदिरों|कला|文化|歴史|博物館|寺院|芸術|historias?|museos?|templos?|arte|musées?|temples?/i },
  { name: 'Nature', pattern: /\b(nature|parks?|gardens?|outdoors?|hikes?|scenic|wildlife)\b|प्रकृति|पार्क|बगीचा|बगीचे|बगीचों|公園|庭園|自然|ハイキング|naturaleza|parques?|jardines?|senderismo|nature|parcs?|jardins?|randonnée/i },
  { name: 'Architecture', pattern: /\b(architecture|architectural|building|design)\b|वास्तुकला|建築|arquitectura|architecture/i },
  { name: 'Shopping', pattern: /\b(shop|shopping|market|boutique)\b|खरीदारी|बाज़ार|ショッピング|市場|compras|mercado|achats|marché/i },
  { name: 'Family', pattern: /\b(family|kids|children|child-friendly)\b|परिवार|बच्चों|家族|子ども|familia|niños|famille|enfants/i },
]

export type ParsedTripPrompt = {
  destination: string
  dayCount: number
  interests: string[]
}

const localizedNumberWords: Record<Language, Record<string, number>> = {
  en: {},
  hi: { एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10 },
  ja: {},
  es: { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 },
  fr: { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 },
}

function normalizeHindiDigits(value: string): string {
  return value.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)))
}

function japaneseNumber(value: string): number | undefined {
  const digits: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
  if (/^\d+$/.test(value)) return Number(value)
  if (value === '十') return 10
  if (value.includes('十')) {
    const [tens, ones = ''] = value.split('十')
    return (tens ? digits[tens] * 10 : 10) + (ones ? digits[ones] : 0)
  }
  return digits[value]
}

function findDestination(prompt: string, language: Language): string | undefined {
  const patterns: Record<Language, RegExp> = {
    en: new RegExp(`\\b(?:to|in|around|near|visit|visiting)\\s+(.+?)(?=\\s+(?:${stopWords.join('|')})\\b|[,;.!?]|$)`, 'i'),
    hi: /(?:^|\s)((?:[A-Z][\p{L}\p{M}'-]*\s+)?[\p{L}\p{M}'-]+)\s+में/u,
    ja: /^\s*([\p{L}\p{M}][\p{L}\p{M}・ー'-]*?)(?:で|へ|の)/u,
    es: /\b(?:a|en|por|visitar)\s+(.+?)(?=\s+(?:para|con|durante|por|de\s+\d+)|[,;.!?]|$)/i,
    fr: /(?:^|\s)(?:à|en|vers|visiter)\s+(.+?)(?=\s+(?:pour|avec|pendant|entre|de\s+\d+)|[,;.!?]|$)/i,
  }
  const candidates = [...new Set<Language>([language, 'en', 'hi', 'ja', 'es', 'fr'])]
  for (const candidate of candidates) {
    const match = prompt.match(patterns[candidate])
    const destination = match?.[1]?.trim()
    if (destination) return destination
  }
  return undefined
}

function findDuration(prompt: string): number | undefined {
  const japanese = prompt.match(/([0-9一二三四五六七八九十]+)\s*(?:日間?|泊)/u)
  if (japanese) return japaneseNumber(japanese[1])

  const normalized = normalizeHindiDigits(prompt)
  const duration = normalized.match(/(?<![\p{L}\p{M}])(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|une|deux|trois|quatre|cinq|sept|huit|neuf|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस)\s*[- ]?\s*(?:days?|nights?|días?|noches?|jours?|nuits?|दिन|दिवस|रात)(?=$|\s|[,;.!?])/iu)
  if (!duration) return undefined
  const word = duration[1].toLocaleLowerCase()
  return Number(word)
    || numberWords[word]
    || Object.values(localizedNumberWords).map((words) => words[word]).find((value) => value !== undefined)
}

export function parseTripPrompt(prompt: string, language: Language = 'en'): ParsedTripPrompt | null {
  const destination = findDestination(prompt, language)
  if (!destination) return null

  const numericDuration = findDuration(prompt)
  const weekend = /\bweekend\b/i.test(prompt) || /सप्ताहांत|वीकेंड|週末|fin de semana|week-end/i.test(prompt)
  const dayCount = numericDuration ?? (weekend ? 2 : 3)

  return {
    destination,
    dayCount,
    interests: interestRules.filter((rule) => rule.pattern.test(prompt)).map((rule) => rule.name),
  }
}
