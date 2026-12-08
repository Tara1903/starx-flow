/**
 * StarX Flow — Shared AI Personality & Multilingual Policy Engine
 * Client- & server-safe pure TypeScript module governing tone, response length,
 * emoji usage, greeting/closing style, terminology, address style, and
 * deterministic multilingual selection/localization without external translation APIs.
 */

export type AIPersonalityTone =
  | 'professional'
  | 'friendly'
  | 'warm'
  | 'casual'
  | 'concise'
  | 'consultative'
  | 'urgent';

export type AIResponseLength = 'short' | 'balanced' | 'detailed';
export type AIEmojiUsage = 'none' | 'minimal' | 'moderate';
export type AIGreetingStyle = 'warm' | 'direct' | 'formal' | 'custom';
export type AITerminologyLevel = 'plain' | 'balanced' | 'industry_specific';
export type AIAddressPreference = 'first_name' | 'formal_title' | 'neutral';
export type AIMultilingualMode = 'auto_match' | 'fixed' | 'preferred_fallback';

export interface AIPersonalityConfig {
  tone?: AIPersonalityTone;
  responseLength?: AIResponseLength;
  emojiUsage?: AIEmojiUsage;
  greetingStyle?: AIGreetingStyle;
  preferredGreeting?: string;
  closingStyle?: string;
  terminologyLevel?: AITerminologyLevel;
  brandVoiceNotes?: string;
  addressPreference?: AIAddressPreference;
  multilingualMode?: AIMultilingualMode;
  defaultLanguage?: string;
  fallbackLanguage?: string;
  supportedLanguages?: string[];
}

export interface SupportedLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
}

export const SUPPORTED_AI_LANGUAGES: SupportedLanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português' },
  { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'zh', label: 'Chinese', nativeLabel: '中文' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'ko', label: 'Korean', nativeLabel: '한국어' },
  { code: 'tr', label: 'Turkish', nativeLabel: 'Türkçe' },
  { code: 'pl', label: 'Polish', nativeLabel: 'Polski' },
  { code: 'ru', label: 'Russian', nativeLabel: 'Русский' },
  { code: 'id', label: 'Indonesian', nativeLabel: 'Bahasa Indonesia' },
  { code: 'ms', label: 'Malay', nativeLabel: 'Bahasa Melayu' },
  { code: 'th', label: 'Thai', nativeLabel: 'ไทย' },
  { code: 'vi', label: 'Vietnamese', nativeLabel: 'Tiếng Việt' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { code: 'sv', label: 'Swedish', nativeLabel: 'Svenska' },
  { code: 'no', label: 'Norwegian', nativeLabel: 'Norsk' },
  { code: 'da', label: 'Danish', nativeLabel: 'Dansk' },
  { code: 'fi', label: 'Finnish', nativeLabel: 'Suomi' },
  { code: 'el', label: 'Greek', nativeLabel: 'Ελληνικά' },
  { code: 'he', label: 'Hebrew', nativeLabel: 'עברית' },
  { code: 'cs', label: 'Czech', nativeLabel: 'Čeština' },
  { code: 'ro', label: 'Romanian', nativeLabel: 'Română' },
  { code: 'uk', label: 'Ukrainian', nativeLabel: 'Українська' },
];

export const PERSONALITY_TONE_OPTIONS: Array<{
  value: AIPersonalityTone;
  label: string;
  description: string;
  temperature: number;
}> = [
  { value: 'professional', label: 'Professional', description: 'Polished, clear, and dependable', temperature: 0.38 },
  { value: 'friendly', label: 'Friendly', description: 'Approachable and conversational', temperature: 0.48 },
  { value: 'warm', label: 'Warm & Empathetic', description: 'Caring, reassuring, and supportive', temperature: 0.5 },
  { value: 'casual', label: 'Casual', description: 'Relaxed, modern, and everyday', temperature: 0.55 },
  { value: 'concise', label: 'Direct & Concise', description: 'Fast, scannable, and minimal fluff', temperature: 0.3 },
  { value: 'consultative', label: 'Consultative', description: 'Helpful, guiding, and solution-oriented', temperature: 0.42 },
  { value: 'urgent', label: 'High-Priority / Urgent', description: 'Action-focused for time-sensitive help', temperature: 0.32 },
];

export const RESPONSE_LENGTH_OPTIONS: Array<{
  value: AIResponseLength;
  label: string;
  guidance: string;
  maxTokens: number;
}> = [
  { value: 'short', label: 'Concise', guidance: '1-3 crisp sentences; prioritize clarity and direct next steps.', maxTokens: 360 },
  { value: 'balanced', label: 'Balanced', guidance: 'Clear explanation in 2-5 sentences without unnecessary padding.', maxTokens: 650 },
  { value: 'detailed', label: 'Detailed', guidance: 'Thorough, structured answers covering relevant facts cleanly.', maxTokens: 900 },
];

export const EMOJI_USAGE_OPTIONS: Array<{ value: AIEmojiUsage; label: string; guidance: string }> = [
  { value: 'none', label: 'None', guidance: 'Never use emojis in responses.' },
  { value: 'minimal', label: 'Minimal', guidance: 'Use at most 1 tasteful emoji when warm or celebratory.' },
  { value: 'moderate', label: 'Moderate', guidance: 'Use light conversational emojis naturally where suitable.' },
];

export const GREETING_STYLE_OPTIONS: Array<{ value: AIGreetingStyle; label: string; guidance: string }> = [
  { value: 'warm', label: 'Warm welcome', guidance: 'Open warmly with a friendly greeting and readiness to help.' },
  { value: 'direct', label: 'Direct answer', guidance: 'Greet briefly or go straight into answering the request.' },
  { value: 'formal', label: 'Formal hospitality', guidance: 'Use polite formal salutations appropriate for enterprise or clinical care.' },
  { value: 'custom', label: 'Custom greeting', guidance: 'Prefer the configured custom greeting on conversation openings.' },
];

export const TERMINOLOGY_LEVEL_OPTIONS: Array<{ value: AITerminologyLevel; label: string; guidance: string }> = [
  { value: 'plain', label: 'Simple everyday wording', guidance: 'Explain options in plain everyday terms without jargon.' },
  { value: 'balanced', label: 'Accessible domain terms', guidance: 'Use clear everyday language alongside familiar industry terms.' },
  { value: 'industry_specific', label: 'Industry-precise terminology', guidance: 'Use accurate professional terminology suited to informed clients.' },
];

export const ADDRESS_PREFERENCE_OPTIONS: Array<{ value: AIAddressPreference; label: string; guidance: string }> = [
  { value: 'neutral', label: 'Respectful neutral', guidance: 'Address the client respectfully without assuming formality or nicknames.' },
  { value: 'first_name', label: 'First name when known', guidance: 'Use the client first name naturally when confirmed.' },
  { value: 'formal_title', label: 'Formal courtesy', guidance: 'Use polite formal address unless invited to be casual.' },
];

export const MULTILINGUAL_MODE_OPTIONS: Array<{ value: AIMultilingualMode; label: string; description: string }> = [
  {
    value: 'auto_match',
    label: 'Auto-match customer language',
    description: 'Detect each customer’s language and reply naturally in that same language.',
  },
  {
    value: 'preferred_fallback',
    label: 'Supported languages + fallback',
    description: 'Match supported workspace languages; otherwise reply in your fallback language.',
  },
  {
    value: 'fixed',
    label: 'Always respond in primary language',
    description: 'Keep all assistant replies consistently in your chosen workspace language.',
  },
];

const LANGUAGE_MAP = new Map(SUPPORTED_AI_LANGUAGES.map((l) => [l.code, l]));

export function normalizeLanguageCode(raw: string | null | undefined): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (!cleaned) return 'en';
  const base = cleaned.split('-')[0];
  if (LANGUAGE_MAP.has(base)) return base;
  const byName = SUPPORTED_AI_LANGUAGES.find(
    (l) => l.label.toLowerCase() === cleaned || l.nativeLabel.toLowerCase() === cleaned
  );
  return byName ? byName.code : base.slice(0, 8) || 'en';
}

export function getLanguageLabel(code: string): string {
  const norm = normalizeLanguageCode(code);
  return LANGUAGE_MAP.get(norm)?.label || norm.toUpperCase();
}

export function normalizeSupportedLanguages(langs?: unknown): string[] {
  if (!Array.isArray(langs)) return ['en'];
  const out: string[] = [];
  for (const item of langs) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const norm = normalizeLanguageCode(item);
    if (!out.includes(norm)) out.push(norm);
    if (out.length >= 20) break;
  }
  return out.length > 0 ? out : ['en'];
}

export function searchSupportedLanguages(query: string): SupportedLanguageOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return SUPPORTED_AI_LANGUAGES;
  return SUPPORTED_AI_LANGUAGES.filter(
    (l) =>
      l.code.includes(q) ||
      l.label.toLowerCase().includes(q) ||
      l.nativeLabel.toLowerCase().includes(q)
  );
}

export function normalizePersonalityTone(raw: unknown): AIPersonalityTone | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toLowerCase();
  const valid = PERSONALITY_TONE_OPTIONS.find((t) => t.value === clean);
  return valid ? valid.value : undefined;
}

function cleanShortText(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.replace(/[\r\n\t]+/g, ' ').replace(/[<>]/g, '').trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

export function normalizePersonalityConfig(raw: unknown): AIPersonalityConfig {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: AIPersonalityConfig = {};

  const tone = normalizePersonalityTone(obj.tone);
  if (tone) out.tone = tone;

  if (obj.responseLength === 'short' || obj.responseLength === 'balanced' || obj.responseLength === 'detailed') {
    out.responseLength = obj.responseLength;
  }
  if (obj.emojiUsage === 'none' || obj.emojiUsage === 'minimal' || obj.emojiUsage === 'moderate') {
    out.emojiUsage = obj.emojiUsage;
  }
  if (
    obj.greetingStyle === 'warm' ||
    obj.greetingStyle === 'direct' ||
    obj.greetingStyle === 'formal' ||
    obj.greetingStyle === 'custom'
  ) {
    out.greetingStyle = obj.greetingStyle;
  }
  const preferredGreeting = cleanShortText(obj.preferredGreeting, 200);
  if (preferredGreeting) out.preferredGreeting = preferredGreeting;

  const closingStyle = cleanShortText(obj.closingStyle, 160);
  if (closingStyle) out.closingStyle = closingStyle;

  if (
    obj.terminologyLevel === 'plain' ||
    obj.terminologyLevel === 'balanced' ||
    obj.terminologyLevel === 'industry_specific'
  ) {
    out.terminologyLevel = obj.terminologyLevel;
  }

  const brandVoiceNotes = cleanShortText(obj.brandVoiceNotes, 400);
  if (brandVoiceNotes) out.brandVoiceNotes = brandVoiceNotes;

  if (obj.addressPreference === 'first_name' || obj.addressPreference === 'formal_title' || obj.addressPreference === 'neutral') {
    out.addressPreference = obj.addressPreference;
  }

  if (obj.multilingualMode === 'auto_match' || obj.multilingualMode === 'fixed' || obj.multilingualMode === 'preferred_fallback') {
    out.multilingualMode = obj.multilingualMode;
  }

  if (typeof obj.defaultLanguage === 'string' && obj.defaultLanguage.trim()) {
    out.defaultLanguage = normalizeLanguageCode(obj.defaultLanguage);
  }
  if (typeof obj.fallbackLanguage === 'string' && obj.fallbackLanguage.trim()) {
    out.fallbackLanguage = normalizeLanguageCode(obj.fallbackLanguage);
  }
  if (Array.isArray(obj.supportedLanguages)) {
    out.supportedLanguages = normalizeSupportedLanguages(obj.supportedLanguages);
  }

  return out;
}

/**
 * Lightweight zero-cost script + high-confidence token language detector.
 */
export function detectMessageLanguage(text: string, fallbackLanguage = 'en'): string {
  const sample = (text || '').trim();
  if (!sample) return normalizeLanguageCode(fallbackLanguage);

  // Script-level detection (near-100% precision)
  if (/[\u0900-\u097F]/.test(sample)) return 'hi';
  if (/[\u0600-\u06FF]/.test(sample)) return 'ar';
  if (/[\u0B80-\u0BFF]/.test(sample)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(sample)) return 'te';
  if (/[\u0980-\u09FF]/.test(sample)) return 'bn';
  if (/[\u0A80-\u0AFF]/.test(sample)) return 'gu';
  if (/[\u0A00-\u0A7F]/.test(sample)) return 'pa';
  if (/[\u3040-\u30FF]/.test(sample)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh';
  if (/[\u0400-\u04FF]/.test(sample)) return /[іїєґ]/i.test(sample) ? 'uk' : 'ru';
  if (/[\u0370-\u03FF]/.test(sample)) return 'el';
  if (/[\u0590-\u05FF]/.test(sample)) return 'he';
  if (/[\u0E00-\u0E7F]/.test(sample)) return 'th';

  // Latin-script distinctive diacritics & unambiguous token scoring
  if (/[ñ¿¡]/i.test(sample)) return 'es';
  if (/[äöüß]/i.test(sample)) return 'de';
  if (/[çãõ]/i.test(sample)) return 'pt';
  if (/[ğşı]/i.test(sample)) return 'tr';
  if (/[ăâîșț]/i.test(sample)) return 'ro';
  if (/[ąęćłńóśźż]/i.test(sample)) return 'pl';

  const padded = ` ${sample.toLowerCase().replace(/[^\p{L}\s'-]/gu, ' ')} `;
  const scores: Record<string, number> = {
    en: (padded.match(/ (the|is|are|what|when|how|price|hours|appointment|book|thank|hello|hi|can|you|your|please) /g) || []).length,
    es: (padded.match(/ (hola|gracias|precio|horario|cita|reservar|buenos|dias|buenas|tardes|donde|cuando|quiero|necesito|como|por favor|esta|estan) /g) || []).length,
    fr: (padded.match(/ (bonjour|merci|combien|horaire|rendez|vous|prix|pouvez|je voudrais|salut|bonsoir|adresse|ouvert) /g) || []).length,
    de: (padded.match(/ (hallo|guten|danke|preis|preise|termin|buchen|offnungszeiten|wann|wie|bitte|können|sprechen) /g) || []).length,
    it: (padded.match(/ (ciao|buongiorno|grazie|prezzo|orari|appuntamento|prenotare|quanto|dove|per favore) /g) || []).length,
    pt: (padded.match(/ (ola|olá|obrigado|obrigada|preco|preço|horario|agendar|quanto|bom dia|boa tarde|por favor) /g) || []).length,
    nl: (padded.match(/ (hallo|dank|afspraak|prijzen|openingstijden|wanneer|graag|alstublieft) /g) || []).length,
    id: (padded.match(/ (halo|selamat|terima kasih|harga|jadwal|jam buka|apakah|tolong|bisa) /g) || []).length,
  };

  let bestLang = normalizeLanguageCode(fallbackLanguage);
  let bestScore = 0;
  for (const [code, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      bestLang = code;
    }
  }
  return bestScore > 0 ? bestLang : normalizeLanguageCode(fallbackLanguage);
}

export const MULTILINGUAL_HUMAN_REQUEST_RE =
  /(speak (?:to|with) (?:a )?(?:human|manager|owner|person|representative)|talk to (?:human|staff|manager)|billing dispute|ruined my|lawsuit|mitarbeiter|geschäftsführer|mensch.*sprechen|hablar con (?:una persona|alguien|gerente|humano)|parler (?:à|avec) un (?:humain|conseiller|responsable)|parlare con (?:un operatore|una persona)|falar com (?:atendente|alguém|gerente)|इंसान|मैनेजर|स्टाफ से बात)/i;

export const MULTILINGUAL_UNLISTED_RE =
  /(connect you with (?:a human|our team)|human team member|team member will follow up|flagged this for our team|not listed|do not offer|do not have information|no tenemos informaci[oó]n|kein information|nicht aufgelistet|pas d'information|n'avons pas cette information|no listad|team wird sich|equipo se pondr[aá]|équipa va|equipe va)/i;

const LOCALIZED_NOTICES: Record<
  string,
  {
    handoff_suffix: string;
    human_handoff: string;
    read_only: string;
    failure_recovery: string;
    ack_prefix: (business: string) => string;
  }
> = {
  en: {
    handoff_suffix: 'Our team is reviewing your message and will follow up shortly.',
    human_handoff: 'I understand you would like to speak directly with our team. I have flagged this conversation for priority review and a team member will assist you shortly.',
    read_only: 'Our team is reviewing your message and will respond shortly.',
    failure_recovery: 'Our team is reviewing your message and will follow up shortly.',
    ack_prefix: (b) => `Thank you for contacting ${b}! We have received your message and our team is reviewing your inquiry to follow up shortly.`,
  },
  es: {
    handoff_suffix: 'Nuestro equipo está revisando tu mensaje y se pondrá en contacto contigo en breve.',
    human_handoff: 'Entiendo que prefieres hablar directamente con nuestro equipo. He marcado esta conversación como prioritaria y un especialista te atenderá en breve.',
    read_only: 'Nuestro equipo está revisando tu mensaje y te responderá pronto.',
    failure_recovery: 'Nuestro equipo está revisando tu mensaje y se pondrá en contacto contigo en breve.',
    ack_prefix: (b) => `¡Gracias por contactar con ${b}! Hemos recibido tu mensaje y nuestro equipo lo está revisando para responderte pronto.`,
  },
  de: {
    handoff_suffix: 'Unser Team prüft Ihre Nachricht und meldet sich in Kürze bei Ihnen.',
    human_handoff: 'Gerne verbinde ich Sie direkt mit unserem Team. Ich habe dieses Gespräch zur bevorzugten Bearbeitung markiert.',
    read_only: 'Unser Team prüft Ihre Nachricht und antwortet Ihnen in Kürze.',
    failure_recovery: 'Unser Team prüft Ihre Nachricht und meldet sich in Kürze bei Ihnen.',
    ack_prefix: (b) => `Vielen Dank für Ihre Nachricht an ${b}! Unser Team prüft Ihre Anfrage und meldet sich in Kürze.`,
  },
  fr: {
    handoff_suffix: 'Notre équipe examine votre message et vous répondra très prochainement.',
    human_handoff: 'Je comprends que vous souhaitez échanger directement avec notre équipe. J’ai transmis cette conversation en priorité à un conseiller.',
    read_only: 'Notre équipe examine votre message et vous répondra sous peu.',
    failure_recovery: 'Notre équipe examine votre message et vous répondra très prochainement.',
    ack_prefix: (b) => `Merci d'avoir contacté ${b} ! Nous avons bien reçu votre message et notre équipe vous répondra rapidement.`,
  },
  it: {
    handoff_suffix: 'Il nostro team sta esaminando il tuo messaggio e ti risponderà a breve.',
    human_handoff: 'Capisco che desideri parlare direttamente con il nostro team. Ho segnalato questa conversazione con priorità.',
    read_only: 'Il nostro team sta esaminando il tuo messaggio e ti risponderà presto.',
    failure_recovery: 'Il nostro team sta esaminando il tuo messaggio e ti risponderà a breve.',
    ack_prefix: (b) => `Grazie per aver contattato ${b}! Abbiamo ricevuto il tuo messaggio e il nostro team ti risponderà a breve.`,
  },
  pt: {
    handoff_suffix: 'Nossa equipe está analisando sua mensagem e responderá em breve.',
    human_handoff: 'Entendi que você prefere falar diretamente com nossa equipe. Marquei esta conversa como prioritária.',
    read_only: 'Nossa equipe está analisando sua mensagem e responderá em breve.',
    failure_recovery: 'Nossa equipe está analisando sua mensagem e responderá em breve.',
    ack_prefix: (b) => `Obrigado por entrar em contato com ${b}! Recebemos sua mensagem e nossa equipe responderá em breve.`,
  },
  hi: {
    handoff_suffix: 'हमारी टीम आपके संदेश की समीक्षा कर रही है और शीघ्र ही आपसे संपर्क करेगी।',
    human_handoff: 'मैं समझता हूँ कि आप हमारी टीम से सीधे बात करना चाहते हैं। मैंने आपकी बातचीत को प्राथमिकता के लिए आगे भेज दिया है।',
    read_only: 'हमारी टीम आपके संदेश की समीक्षा कर रही है और जल्द ही उत्तर देगी।',
    failure_recovery: 'हमारी टीम आपके संदेश की समीक्षा कर रही है और शीघ्र ही आपसे संपर्क करेगी।',
    ack_prefix: (b) => `${b} से संपर्क करने के लिए धन्यवाद! हमें आपका संदेश मिल गया है और हमारी टीम जल्द ही आपसे संपर्क करेगी।`,
  },
  ar: {
    handoff_suffix: 'يقوم فريقنا بمراجعة رسالتك وسيتواصل معك قريباً.',
    human_handoff: 'أفهم أنك ترغب في التحدث مباشرة مع فريقنا. لقد قمت بتحويل هذه المحادثة للمتابعة العاجلة.',
    read_only: 'يقوم فريقنا بمراجعة رسالتك وسيرد عليك قريباً.',
    failure_recovery: 'يقوم فريقنا بمراجعة رسالتك وسيتواصل معك قريباً.',
    ack_prefix: (b) => `شكراً لتواصلك مع ${b}! تم استلام رسالتك وسيقوم فريقنا بالرد عليك قريباً.`,
  },
};

export function localizeSystemNotice(
  kind: 'handoff_suffix' | 'human_handoff' | 'read_only' | 'failure_recovery',
  languageCode: string,
): string {
  const code = normalizeLanguageCode(languageCode);
  return LOCALIZED_NOTICES[code]?.[kind] || LOCALIZED_NOTICES.en[kind];
}

export function localizeFallbackAck(businessName: string, languageCode: string): string {
  const code = normalizeLanguageCode(languageCode);
  const entry = LOCALIZED_NOTICES[code] || LOCALIZED_NOTICES.en;
  return entry.ack_prefix(businessName || 'us');
}

export interface ResolvedAIPersonality {
  tone: AIPersonalityTone;
  responseLength: AIResponseLength;
  emojiUsage: AIEmojiUsage;
  greetingStyle: AIGreetingStyle;
  preferredGreeting?: string;
  closingStyle?: string;
  terminologyLevel: AITerminologyLevel;
  brandVoiceNotes?: string;
  addressPreference: AIAddressPreference;
  multilingualMode: AIMultilingualMode;
  defaultLanguage: string;
  fallbackLanguage: string;
  supportedLanguages: string[];
  detectedCustomerLanguage: string;
  targetResponseLanguage: string;
  temperature: number;
  maxTokens: number;
}

export function resolveEffectivePersonality(params: {
  workspaceConfig?: AIPersonalityConfig | null;
  workspaceSupportedLanguages?: string[] | null;
  workflowTone?: string | null;
  agentTone?: string | null;
  agentConfig?: AIPersonalityConfig | null;
  agentSupportedLanguages?: string[] | null;
  overrideTone?: string | null;
  overrideLanguage?: string | null;
  customerMessage?: string | null;
}): ResolvedAIPersonality {
  const ws = normalizePersonalityConfig(params.workspaceConfig);
  const ag = normalizePersonalityConfig(params.agentConfig);

  const supportedLanguages = normalizeSupportedLanguages(
    ag.supportedLanguages && ag.supportedLanguages.length > 0
      ? ag.supportedLanguages
      : params.agentSupportedLanguages && params.agentSupportedLanguages.length > 0
        ? params.agentSupportedLanguages
        : ws.supportedLanguages && ws.supportedLanguages.length > 0
          ? ws.supportedLanguages
          : params.workspaceSupportedLanguages && params.workspaceSupportedLanguages.length > 0
            ? params.workspaceSupportedLanguages
            : ['en']
  );

  const defaultLanguage = normalizeLanguageCode(
    ag.defaultLanguage || ws.defaultLanguage || supportedLanguages[0] || 'en'
  );
  const fallbackLanguage = normalizeLanguageCode(
    ag.fallbackLanguage || ws.fallbackLanguage || defaultLanguage || 'en'
  );
  const multilingualMode: AIMultilingualMode =
    ag.multilingualMode || ws.multilingualMode || 'auto_match';

  const tone: AIPersonalityTone =
    normalizePersonalityTone(params.overrideTone) ||
    normalizePersonalityTone(params.agentTone) ||
    ag.tone ||
    normalizePersonalityTone(params.workflowTone) ||
    ws.tone ||
    'professional';

  const responseLength: AIResponseLength = ag.responseLength || ws.responseLength || 'balanced';
  const emojiUsage: AIEmojiUsage = ag.emojiUsage || ws.emojiUsage || 'minimal';
  const greetingStyle: AIGreetingStyle = ag.greetingStyle || ws.greetingStyle || 'warm';
  const terminologyLevel: AITerminologyLevel = ag.terminologyLevel || ws.terminologyLevel || 'balanced';
  const addressPreference: AIAddressPreference = ag.addressPreference || ws.addressPreference || 'neutral';
  const preferredGreeting = ag.preferredGreeting || ws.preferredGreeting;
  const closingStyle = ag.closingStyle || ws.closingStyle;
  const brandVoiceNotes = ag.brandVoiceNotes || ws.brandVoiceNotes;

  const detectedCustomerLanguage = params.customerMessage
    ? detectMessageLanguage(params.customerMessage, fallbackLanguage)
    : defaultLanguage;

  let targetResponseLanguage = defaultLanguage;
  if (params.overrideLanguage) {
    targetResponseLanguage = normalizeLanguageCode(params.overrideLanguage);
  } else if (multilingualMode === 'fixed') {
    targetResponseLanguage = defaultLanguage;
  } else if (multilingualMode === 'preferred_fallback') {
    targetResponseLanguage = supportedLanguages.includes(detectedCustomerLanguage)
      ? detectedCustomerLanguage
      : fallbackLanguage;
  } else {
    targetResponseLanguage = params.customerMessage ? detectedCustomerLanguage : defaultLanguage;
  }

  const toneMeta = PERSONALITY_TONE_OPTIONS.find((t) => t.value === tone) || PERSONALITY_TONE_OPTIONS[0];
  const lengthMeta = RESPONSE_LENGTH_OPTIONS.find((l) => l.value === responseLength) || RESPONSE_LENGTH_OPTIONS[1];

  return {
    tone,
    responseLength,
    emojiUsage,
    greetingStyle,
    preferredGreeting,
    closingStyle,
    terminologyLevel,
    brandVoiceNotes,
    addressPreference,
    multilingualMode,
    defaultLanguage,
    fallbackLanguage,
    supportedLanguages,
    detectedCustomerLanguage,
    targetResponseLanguage,
    temperature: toneMeta.temperature,
    maxTokens: lengthMeta.maxTokens,
  };
}

export function formatPersonalityPromptBlock(resolved: ResolvedAIPersonality): string {
  const toneDesc =
    PERSONALITY_TONE_OPTIONS.find((t) => t.value === resolved.tone)?.description || resolved.tone;
  const lengthGuidance =
    RESPONSE_LENGTH_OPTIONS.find((l) => l.value === resolved.responseLength)?.guidance || '';
  const emojiGuidance =
    EMOJI_USAGE_OPTIONS.find((e) => e.value === resolved.emojiUsage)?.guidance || '';
  const greetingGuidance =
    GREETING_STYLE_OPTIONS.find((g) => g.value === resolved.greetingStyle)?.guidance || '';
  const termGuidance =
    TERMINOLOGY_LEVEL_OPTIONS.find((t) => t.value === resolved.terminologyLevel)?.guidance || '';
  const addressGuidance =
    ADDRESS_PREFERENCE_OPTIONS.find((a) => a.value === resolved.addressPreference)?.guidance || '';

  const langNames = resolved.supportedLanguages
    .map((code) => `${getLanguageLabel(code)} (${code})`)
    .join(', ');
  const targetLangName = getLanguageLabel(resolved.targetResponseLanguage);

  const languageRule =
    resolved.multilingualMode === 'fixed'
      ? `LANGUAGE POLICY (FIXED): Always respond strictly in ${targetLangName} (${resolved.targetResponseLanguage}), even if the customer writes in another language.`
      : resolved.multilingualMode === 'preferred_fallback'
        ? `LANGUAGE POLICY (SUPPORTED + FALLBACK): Reply in the customer's language when it is among supported languages (${langNames}); otherwise respond warmly in ${getLanguageLabel(resolved.fallbackLanguage)} (${resolved.fallbackLanguage}). For this turn, respond in ${targetLangName} (${resolved.targetResponseLanguage}).`
        : `LANGUAGE POLICY (AUTO-MATCH): Always detect and respond naturally in the customer's current language without losing accuracy or tone. Supported workspace languages: ${langNames}. Primary target for this turn: ${targetLangName} (${resolved.targetResponseLanguage}).`;

  const lines = [
    `PERSONALITY TONE: ${resolved.tone} (${toneDesc})`,
    `RESPONSE LENGTH: ${resolved.responseLength} — ${lengthGuidance}`,
    `EMOJI POLICY: ${resolved.emojiUsage} — ${emojiGuidance}`,
    `GREETING STYLE: ${resolved.greetingStyle} — ${greetingGuidance}`,
    `TERMINOLOGY LEVEL: ${resolved.terminologyLevel} — ${termGuidance}`,
    `CUSTOMER ADDRESSING: ${resolved.addressPreference} — ${addressGuidance}`,
    languageRule,
  ];

  if (resolved.preferredGreeting) {
    lines.push(`PREFERRED OPENING GREETING: "${resolved.preferredGreeting}" (adapt naturally to target language if non-English)`);
  }
  if (resolved.closingStyle) {
    lines.push(`SIGN-OFF / CLOSING STYLE: "${resolved.closingStyle}"`);
  }
  if (resolved.brandVoiceNotes) {
    lines.push(`BRAND VOICE GUIDELINES: ${resolved.brandVoiceNotes}`);
  }

  return lines.join('\n');
}
