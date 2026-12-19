/**
 * Zero-cost client-side Smart Note -> Flashcards & MCQ Extractor.
 * Parses "Term: Definition", "Term = Formula", "Term - Explanation", and
 * bullet definitions offline in milliseconds with zero AI API calls.
 */

export interface GeneratedCard {
  prompt: string;
  answer: string;
}

export interface GeneratedMcq {
  prompt: string;
  options: string[];
  correctIdx: number;
}

export function extractCardsFromNoteText(rawText: string, maxCards = 12): GeneratedCard[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•\-*\d.)]+/, '').trim())
    .filter((l) => l.length >= 6);

  const cards: GeneratedCard[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (cards.length >= maxCards) break;
    // Match "Term: Definition", "Term = Meaning", or "Term — Definition"
    const match = line.match(/^([^:=–—\-]{2,72})\s*[:=–—\-]\s*(.{3,240})$/);
    if (!match) continue;
    const term = match[1]!.trim();
    const def = match[2]!.trim();
    const key = term.toLowerCase();
    if (seen.has(key) || term.length < 2 || def.length < 2) continue;
    seen.add(key);
    cards.push({
      prompt: `What is ${term}?`,
      answer: def,
    });
  }

  return cards;
}

export function buildMcqsFromCards(cards: GeneratedCard[]): GeneratedMcq[] {
  if (cards.length < 2) return [];
  return cards.map((card, idx) => {
    const distractors: string[] = [];
    for (let offset = 1; offset < cards.length && distractors.length < 3; offset++) {
      const candidate = cards[(idx + offset) % cards.length]!.answer;
      if (candidate !== card.answer && !distractors.includes(candidate)) {
        distractors.push(candidate);
      }
    }
    const rawOpts = [card.answer, ...distractors];
    // Deterministic shuffle so answers aren't always index 0
    const shift = idx % rawOpts.length;
    const rotated = rawOpts.map((_, i) => rawOpts[(i + shift) % rawOpts.length]!);
    return {
      prompt: card.prompt,
      options: rotated,
      correctIdx: rotated.indexOf(card.answer),
    };
  });
}
