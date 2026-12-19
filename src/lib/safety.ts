/**
 * Lightweight client-side text safety filter (school-website-recommendations.md §4).
 * Prevents abusive/bullying language in Anonymous Doubt Box & Group Task Board.
 * Server RLS + moderator report button remain the real authority.
 */

const BLOCKED_TERMS = [
  'idiot',
  'stupid',
  'loser',
  'shut up',
  'kill yourself',
  'kys',
  'hate you',
  'dumbass',
  'moron',
  'chutiya',
  'madarchod',
  'bhenchod',
  'bc ',
  'mc ',
  'gaali',
  'bakwas',
];

export function checkTextSafety(text: string): { safe: true } | { safe: false; reason: string } {
  const n = ` ${text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ')} `;
  return BLOCKED_TERMS.some((t) => n.includes(t.includes(' ') ? t : ` ${t} `))
    ? { safe: false, reason: 'Please keep posts respectful and school-safe.' }
    : { safe: true };
}
