export interface LanguageDisplay {
  code: string;
  name: string;
  flag: string;
}

const LANGUAGE_MAP: Record<string, { name: string; flag: string }> = {
  EN: { name: 'English', flag: '🇺🇸' },
  HI: { name: 'Hindi', flag: '🇮🇳' },
  JA: { name: 'Japanese', flag: '🇯🇵' },
  KO: { name: 'Korean', flag: '🇰🇷' },
  ES: { name: 'Spanish', flag: '🇪🇸' },
  FR: { name: 'French', flag: '🇫🇷' },
  DE: { name: 'German', flag: '🇩🇪' },
  IT: { name: 'Italian', flag: '🇮🇹' },
  PT: { name: 'Portuguese', flag: '🇵🇹' },
  ZH: { name: 'Chinese', flag: '🇨🇳' },
  CN: { name: 'Cantonese', flag: '🇭🇰' },
  RU: { name: 'Russian', flag: '🇷🇺' },
  TR: { name: 'Turkish', flag: '🇹🇷' },
  TA: { name: 'Tamil', flag: '🇮🇳' },
  TE: { name: 'Telugu', flag: '🇮🇳' },
  ML: { name: 'Malayalam', flag: '🇮🇳' },
  KN: { name: 'Kannada', flag: '🇮🇳' },
  BN: { name: 'Bengali', flag: '🇧🇩' },
  PA: { name: 'Punjabi', flag: '🇮🇳' },
  MR: { name: 'Marathi', flag: '🇮🇳' },
  AR: { name: 'Arabic', flag: '🇸🇦' },
  TH: { name: 'Thai', flag: '🇹🇭' },
  ID: { name: 'Indonesian', flag: '🇮🇩' },
  VI: { name: 'Vietnamese', flag: '🇻🇳' },
  TL: { name: 'Filipino', flag: '🇵🇭' },
  SV: { name: 'Swedish', flag: '🇸🇪' },
  DA: { name: 'Danish', flag: '🇩🇰' },
  NO: { name: 'Norwegian', flag: '🇳🇴' },
  FI: { name: 'Finnish', flag: '🇫🇮' },
  NL: { name: 'Dutch', flag: '🇳🇱' },
  PL: { name: 'Polish', flag: '🇵🇱' },
  CS: { name: 'Czech', flag: '🇨🇿' },
  HU: { name: 'Hungarian', flag: '🇭🇺' },
  UK: { name: 'Ukrainian', flag: '🇺🇦' },
  EL: { name: 'Greek', flag: '🇬🇷' },
  HE: { name: 'Hebrew', flag: '🇮🇱' },
  FA: { name: 'Persian', flag: '🇮🇷' },
  RO: { name: 'Romanian', flag: '🇷🇴' },
  MS: { name: 'Malay', flag: '🇲🇾' },
};

export function getLanguageDisplay(rawCode?: string): LanguageDisplay | null {
  const code = rawCode?.trim().toUpperCase();
  if (!code) return null;
  const match = LANGUAGE_MAP[code];
  if (match) {
    return { code, name: match.name, flag: match.flag };
  }
  return { code, name: code, flag: '🌐' };
}
