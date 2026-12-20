/**
 * Unified Questionnaire Engine — Offline (zero API, deterministic, works everywhere)
 * PLUS strict normalizer for AI-generated questionnaires (`task: 'generate_questionnaire'`).
 * Produces balanced MCQs, Fill-in-the-Blanks, True/False, and Short-Answer questions
 * grounded strictly in the student's PDF / notes text with hints, explanations & source quotes.
 */

export type QuestionType = 'mcq' | 'blank' | 'true_false' | 'short';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type DifficultyChoice = Difficulty | 'mixed';

export interface QuestionnaireItem {
  id: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  options: string[];
  correctIdx: number | null;
  answer: string;
  hint: string;
  explanation: string;
  sourceQuote: string;
}

export interface Questionnaire {
  title: string;
  summary: string;
  generatedBy: 'offline' | 'ai';
  model: string | null;
  warnings: string[];
  questions: QuestionnaireItem[];
  createdAtIso: string;
}

export interface GenerateOfflineOptions {
  title?: string;
  count?: number;
  difficulty?: DifficultyChoice;
  types?: QuestionType[];
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were', 'have', 'has', 'had',
  'not', 'but', 'you', 'your', 'can', 'will', 'all', 'any', 'our', 'out', 'one', 'two', 'three',
  'into', 'also', 'when', 'where', 'what', 'which', 'who', 'whom', 'whose', 'how', 'why', 'more',
  'most', 'some', 'such', 'than', 'then', 'them', 'they', 'their', 'there', 'these', 'those',
  'been', 'being', 'about', 'after', 'before', 'between', 'under', 'over', 'again', 'each', 'other',
  'very', 'just', 'like', 'only', 'both', 'does', 'did', 'done', 'made', 'make', 'used', 'uses',
  'using', 'called', 'known', 'because', 'through', 'during', 'while', 'within', 'without', 'since',
  'its', 'it', 'is', 'in', 'on', 'at', 'of', 'to', 'by', 'as', 'an', 'be', 'or', 'if', 'so', 'no',
  'may', 'might', 'must', 'should', 'would', 'could', 'always', 'never', 'often', 'many', 'much',
  'given', 'shows', 'shown', 'thus', 'hence', 'therefore', 'however', 'example', 'note', 'page',
  'chapter', 'section', 'figure', 'table', 'above', 'below', 'following', 'respectively',
]);

const DEF_PATTERNS: RegExp[] = [
  /^([A-Z][A-Za-z0-9'()\/\- ]{2,55}?)\s*[:=–—]\s*(.{12,260})$/,
  /^([A-Za-z][A-Za-z0-9'()\/\- ]{2,50}?)\s+(?:is defined as|refers to|is known as|means|stands for|represents|consists of|is the process of|is the study of|states that)\s+(.{10,240})$/i,
  /^([A-Z][A-Za-z0-9'()\/\- ]{2,42}?)\s+(?:is|are)\s+(a|an|the)\s+(.{12,220})$/,
];

const FLIP_PAIRS: Array<[RegExp, string, string]> = [
  [/\bincreases\b/i, 'increases', 'decreases'],
  [/\bdecreases\b/i, 'decreases', 'increases'],
  [/\bhigher\b/i, 'higher', 'lower'],
  [/\blower\b/i, 'lower', 'higher'],
  [/\bgreater\b/i, 'greater', 'smaller'],
  [/\bsmaller\b/i, 'smaller', 'greater'],
  [/\bdirect(?:ly)?\b/i, 'directly', 'inversely'],
  [/\binverse(?:ly)?\b/i, 'inversely', 'directly'],
  [/\bseries\b/i, 'series', 'parallel'],
  [/\bparallel\b/i, 'parallel', 'series'],
  [/\balways\b/i, 'always', 'never'],
  [/\bpositive\b/i, 'positive', 'negative'],
  [/\bnegative\b/i, 'negative', 'positive'],
  [/\babsorbs\b/i, 'absorbs', 'releases'],
  [/\breleases\b/i, 'releases', 'absorbs'],
  [/\bproducers\b/i, 'producers', 'consumers'],
  [/\bconvex\b/i, 'convex', 'concave'],
  [/\bconcave\b/i, 'concave', 'convex'],
  [/\bacidic\b/i, 'acidic', 'basic'],
  [/\bbasic\b/i, 'basic', 'acidic'],
  [/\bmetal(?:s)?\b/i, 'metals', 'non-metals'],
  [/\brenewable\b/i, 'renewable', 'non-renewable'],
  [/\btrue\b/i, 'true', 'false'],
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function normalizeSpace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function stripLeadingBullet(line: string): string {
  return line.replace(/^[\s•\-*·▪►✓✔\d.)]+/, '').trim();
}

function trimSentence(s: string, maxLen = 190): string {
  const clean = normalizeSpace(s).replace(/^["']|["']$/g, '');
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function extractSentences(rawText: string): string[] {
  const lines = rawText.split(/\r?\n/);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    const line = stripLeadingBullet(rawLine);
    if (line.length < 16) continue;
    // Skip obvious bare page numbers / headers
    if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(line) || /^\d{1,3}$/.test(line)) continue;

    // Keep clean definition lines intact before splitting prose
    if (/^[^:=–—]{2,60}\s*[:=–—]\s*.{8,240}$/.test(line)) {
      const key = line.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(normalizeSpace(line));
      }
      continue;
    }

    const parts = line.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/);
    for (const part of parts) {
      const s = normalizeSpace(part);
      if (s.length < 22 || s.length > 340) continue;
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(s);
    }
  }
  return result;
}

interface TermDef {
  term: string;
  def: string;
  source: string;
}

function extractTermDefinitions(sentences: string[]): TermDef[] {
  const out: TermDef[] = [];
  const seen = new Set<string>();

  for (const s of sentences) {
    for (let pIdx = 0; pIdx < DEF_PATTERNS.length; pIdx++) {
      const pat = DEF_PATTERNS[pIdx]!;
      const m = s.match(pat);
      if (!m) continue;
      const term = normalizeSpace(m[1]!).replace(/^[,;:\s]+|[,;:\s]+$/g, '');
      const def = normalizeSpace(pIdx === 2 ? `${m[2]} ${m[3]}` : m[2]!).replace(/\.$/, '');
      if (term.length < 2 || term.length > 52 || def.length < 8) continue;
      if (term.split(' ').length > 6) continue;
      if (STOPWORDS.has(term.toLowerCase())) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ term, def, source: s });
      break;
    }
  }
  return out;
}

function extractKeyTerms(rawText: string, limit = 80): string[] {
  const counts = new Map<string, { display: string; count: number; score: number }>();
  const tokens = rawText.match(/[A-Za-z][A-Za-z0-9\-']{3,26}/g) ?? [];

  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (STOPWORDS.has(low) || /^\d+$/.test(low)) continue;
    const prev = counts.get(low);
    const isProper = /^[A-Z]/.test(tok) && tok.length >= 4;
    const boost = (isProper ? 1.5 : 0) + (tok.length >= 7 ? 0.6 : 0);
    if (prev) {
      prev.count += 1;
      prev.score += 1 + boost * 0.25;
    } else {
      counts.set(low, { display: tok, count: 1, score: 1 + boost });
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.display);
}

function pickBlankTarget(sentence: string, keyTerms: string[]): { target: string; isNumber: boolean } | null {
  // Prefer formulas/numbers with units first on medium/hard sentences
  const numMatch = sentence.match(/\b\d+(?:\.\d+)?(?:\s*(?:%|°C|K|Hz|m\/s|km\/h|J|kWh|W|V|A|Ω|N|kg|g|cm|mm|m|s|years?|BC|AD|CE))?\b/);
  if (numMatch && numMatch[0].length >= 2 && !/^(1|2|3|4|5)\.?$/.test(numMatch[0].trim())) {
    const idx = sentence.indexOf(numMatch[0]);
    if (idx > 6) return { target: numMatch[0].trim(), isNumber: true };
  }

  const lowerSent = sentence.toLowerCase();
  const candidates = keyTerms.filter((t) => {
    const tl = t.toLowerCase();
    if (tl.length < 4 || STOPWORDS.has(tl)) return false;
    const re = new RegExp(`\\b${tl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return re.test(lowerSent);
  });

  if (candidates.length > 0) {
    // Prefer a term that isn't the very first word for cleaner cloze sentences
    const nonStart = candidates.find((c) => sentence.toLowerCase().indexOf(c.toLowerCase()) > 8);
    return { target: nonStart ?? candidates[0]!, isNumber: false };
  }

  // Fallback: longest non-stopword
  const words = (sentence.match(/[A-Za-z]{5,}/g) ?? []).filter((w) => !STOPWORDS.has(w.toLowerCase()));
  if (words.length === 0) return null;
  words.sort((a, b) => b.length - a.length);
  return { target: words[0]!, isNumber: false };
}

function makeNumericDistractors(answer: string, rng: () => number): string[] {
  const m = answer.match(/^(\d+(?:\.\d+)?)(.*)$/);
  if (!m) return [];
  const val = Number(m[1]);
  const suffix = m[2] ?? '';
  if (!Number.isFinite(val)) return [];
  const isFloat = m[1]!.includes('.');
  const pool = new Set<string>();
  const offsets = [0.5, 1.5, 2, -0.5, 0.25, 1.25, 10, -2];
  for (const mult of shuffleWithRng(offsets, rng)) {
    let candidate: number;
    if (Math.abs(mult) >= 2 && val > 10) candidate = val + mult;
    else candidate = val * Math.max(0.2, Math.abs(mult));
    if (candidate <= 0 || Math.abs(candidate - val) < 1e-6) continue;
    const formatted = isFloat ? candidate.toFixed(1) : String(Math.round(candidate));
    if (`${formatted}${suffix}` !== answer) pool.add(`${formatted}${suffix}`);
    if (pool.size >= 3) break;
  }
  return Array.from(pool);
}

function makeHint(answer: string): string {
  const words = answer.trim().split(/\s+/);
  if (words.length === 1) {
    const w = words[0]!;
    return w.length <= 3 ? `${w.length} characters` : `Starts with "${w[0]!.toUpperCase()}" (${w.length} letters)`;
  }
  return `${words.length} words — starts with "${words[0]!.slice(0, 2)}…"`;
}

function inferDifficulty(sentence: string, type: QuestionType): Difficulty {
  const len = sentence.length;
  const hasNum = /\d/.test(sentence);
  if (type === 'short' || len > 165) return 'hard';
  if (type === 'true_false' && len < 105 && !hasNum) return 'easy';
  if (hasNum || len > 115) return 'medium';
  return 'easy';
}

function inferTitle(text: string): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((l) => stripLeadingBullet(l))
    .find((l) => l.length >= 4 && l.length <= 72);
  if (!firstLine) return 'Study Questionnaire';
  const beforeColon = firstLine.split(/[:—–]/)[0]?.trim();
  return trimSentence(beforeColon && beforeColon.length >= 4 ? beforeColon : firstLine, 56);
}

function scoreSentence(s: string): number {
  let score = 0;
  if (/(is defined as|refers to|states that|means|known as|consists of|because|therefore|results in)/i.test(s)) score += 4;
  if (/[:=–—]/.test(s)) score += 3;
  if (/\d/.test(s)) score += 2;
  if (s.length >= 40 && s.length <= 180) score += 2;
  if (/[A-Z][a-z]+/.test(s.slice(1))) score += 1;
  return score;
}

export function generateOfflineQuestionnaire(
  rawText: string,
  options: GenerateOfflineOptions = {},
): Questionnaire {
  const cleaned = rawText.trim();
  const warnings: string[] = [];

  if (cleaned.length < 30) {
    return {
      title: options.title?.trim() || 'Study Questionnaire',
      summary: 'Add a bit more text (at least a short paragraph or 2–3 definitions) to generate questions.',
      generatedBy: 'offline',
      model: null,
      warnings: ['Not enough text found. Paste chapter notes or upload a text-based PDF.'],
      questions: [],
      createdAtIso: new Date().toISOString(),
    };
  }

  const targetCount = Math.max(3, Math.min(30, Math.round(options.count ?? 12)));
  const wantedTypes: QuestionType[] =
    options.types && options.types.length > 0 ? options.types : ['mcq', 'blank', 'true_false', 'short'];
  const diffChoice: DifficultyChoice = options.difficulty ?? 'mixed';

  const rng = makeRng(hashString(`${cleaned.slice(0, 800)}:${targetCount}:${diffChoice}:${wantedTypes.join(',')}`));
  const sentences = extractSentences(cleaned);
  const scoredSentences = [...sentences].sort((a, b) => scoreSentence(b) - scoreSentence(a));
  const termDefs = extractTermDefinitions(sentences);
  const keyTerms = extractKeyTerms(cleaned, 100);
  const allDefAnswers = termDefs.map((td) => trimSentence(td.def, 120));

  const questions: QuestionnaireItem[] = [];
  const usedPrompts = new Set<string>();
  const usedSources = new Set<string>();

  const pushQ = (item: Omit<QuestionnaireItem, 'id'>): boolean => {
    const pKey = item.prompt.toLowerCase().trim();
    if (usedPrompts.has(pKey) || !item.prompt.trim() || !item.answer.trim()) return false;
    if (diffChoice !== 'mixed' && item.difficulty !== diffChoice && questions.length >= Math.floor(targetCount * 0.5)) {
      // Allow graceful overflow once preferred difficulty items run low
    }
    usedPrompts.add(pKey);
    questions.push({ ...item, id: `q-${questions.length + 1}` });
    return true;
  };

  // Build candidate pools per type
  const mcqPool: Array<Omit<QuestionnaireItem, 'id'>> = [];
  const blankPool: Array<Omit<QuestionnaireItem, 'id'>> = [];
  const tfPool: Array<Omit<QuestionnaireItem, 'id'>> = [];
  const shortPool: Array<Omit<QuestionnaireItem, 'id'>> = [];

  // 1) MCQs from definitions (Term -> Definition)
  for (let i = 0; i < termDefs.length; i++) {
    const td = termDefs[i]!;
    const correct = trimSentence(td.def, 120);
    const distractors: string[] = [];
    for (let j = 1; j < allDefAnswers.length && distractors.length < 3; j++) {
      const cand = allDefAnswers[(i + j) % allDefAnswers.length]!;
      if (cand.toLowerCase() !== correct.toLowerCase() && !distractors.some((d) => d.toLowerCase() === cand.toLowerCase())) {
        distractors.push(cand);
      }
    }
    if (distractors.length < 2) continue;
    // Pad to 4 options if only 2 distractors exist from a tiny note
    if (distractors.length === 2) distractors.push('None of the statements above');
    const opts = shuffleWithRng([correct, ...distractors.slice(0, 3)], rng);
    mcqPool.push({
      type: 'mcq',
      difficulty: inferDifficulty(td.source, 'mcq'),
      prompt: `Which option best describes "${td.term}"?`,
      options: opts,
      correctIdx: opts.indexOf(correct),
      answer: correct,
      hint: makeHint(td.term),
      explanation: `From your notes: ${trimSentence(td.source, 170)}`,
      sourceQuote: trimSentence(td.source, 160),
    });
  }

  // 2) Additional MCQs & Blanks from top informative sentences
  for (const s of scoredSentences) {
    const target = pickBlankTarget(s, keyTerms);
    if (!target) continue;
    const escaped = target.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const blanked = s.replace(new RegExp(`\\b${escaped}\\b`, 'i'), '________');
    if (blanked === s) continue;

    blankPool.push({
      type: 'blank',
      difficulty: inferDifficulty(s, 'blank'),
      prompt: blanked,
      options: [],
      correctIdx: null,
      answer: target.target,
      hint: makeHint(target.target),
      explanation: `Complete statement: ${trimSentence(s, 170)}`,
      sourceQuote: trimSentence(s, 160),
    });

    // Also build a cloze MCQ with smart distractors
    const dists = target.isNumber
      ? makeNumericDistractors(target.target, rng)
      : shuffleWithRng(
          keyTerms.filter(
            (kt) =>
              kt.toLowerCase() !== target.target.toLowerCase() &&
              !s.toLowerCase().includes(kt.toLowerCase()) &&
              Math.abs(kt.length - target.target.length) <= 6,
          ),
          rng,
        ).slice(0, 3);
    if (dists.length >= 3) {
      const opts = shuffleWithRng([target.target, ...dists.slice(0, 3)], rng);
      mcqPool.push({
        type: 'mcq',
        difficulty: inferDifficulty(s, 'mcq'),
        prompt: `Fill in the best term: ${blanked}`,
        options: opts,
        correctIdx: opts.indexOf(target.target),
        answer: target.target,
        hint: makeHint(target.target),
        explanation: `From your notes: ${trimSentence(s, 170)}`,
        sourceQuote: trimSentence(s, 160),
      });
    }
  }

  // 3) True / False questions (mix of accurate statements & smart perturbed false ones)
  let tfToggle = 0;
  for (const s of scoredSentences) {
    if (s.length < 28 || s.length > 180 || /[:=–—]/.test(s.slice(0, 35))) continue;
    let madeFalse = false;
    if (tfToggle % 2 === 1) {
      for (const [re, aWord, bWord] of FLIP_PAIRS) {
        if (re.test(s)) {
          const flipped = s.replace(re, (m) => {
            const replacement = m.toLowerCase() === aWord.toLowerCase() ? bWord : aWord;
            return m[0] === m[0]!.toUpperCase() ? replacement[0]!.toUpperCase() + replacement.slice(1) : replacement;
          });
          if (flipped !== s) {
            tfPool.push({
              type: 'true_false',
              difficulty: inferDifficulty(s, 'true_false'),
              prompt: flipped,
              options: ['True', 'False'],
              correctIdx: 1,
              answer: 'False',
              hint: 'Check the key direction, sign, or comparing word carefully.',
              explanation: `False — the original note states: "${trimSentence(s, 160)}"`,
              sourceQuote: trimSentence(s, 160),
            });
            madeFalse = true;
            break;
          }
        }
      }
      if (!madeFalse && termDefs.length >= 2) {
        const matchTd = termDefs.find((td) => s === td.source);
        if (matchTd) {
          const other = termDefs.find((td) => td.term !== matchTd.term);
          if (other) {
            const swapped = s.replace(matchTd.term, other.term);
            if (swapped !== s) {
              tfPool.push({
                type: 'true_false',
                difficulty: 'medium',
                prompt: swapped,
                options: ['True', 'False'],
                correctIdx: 1,
                answer: 'False',
                hint: `Does this really describe "${other.term}"?`,
                explanation: `False — this statement actually describes "${matchTd.term}", not "${other.term}".`,
                sourceQuote: trimSentence(s, 160),
              });
              madeFalse = true;
            }
          }
        }
      }
    }
    if (!madeFalse) {
      tfPool.push({
        type: 'true_false',
        difficulty: inferDifficulty(s, 'true_false'),
        prompt: s,
        options: ['True', 'False'],
        correctIdx: 0,
        answer: 'True',
        hint: 'Read carefully and compare against the main concept.',
        explanation: `True — stated directly in your notes.`,
        sourceQuote: trimSentence(s, 160),
      });
    }
    tfToggle += 1;
  }

  // 4) Short Answer / Conceptual prompts
  for (const td of termDefs) {
    shortPool.push({
      type: 'short',
      difficulty: inferDifficulty(td.source, 'short'),
      prompt: `In your own words, define "${td.term}".`,
      options: [],
      correctIdx: null,
      answer: trimSentence(td.def, 200),
      hint: `Key concept: ${td.term}`,
      explanation: `Include the core meaning from your notes: ${trimSentence(td.def, 180)}`,
      sourceQuote: trimSentence(td.source, 160),
    });
  }
  for (const s of scoredSentences) {
    if (/(because|therefore|due to|results in|causes|helps|allows|used to|important)/i.test(s)) {
      const target = pickBlankTarget(s, keyTerms);
      if (!target) continue;
      shortPool.push({
        type: 'short',
        difficulty: 'hard',
        prompt: `Explain the role or reason related to "${target.target}" based on the chapter.`,
        options: [],
        correctIdx: null,
        answer: trimSentence(s, 220),
        hint: `Focus on how "${target.target}" connects to the rest of the statement.`,
        explanation: `Model answer key point: ${trimSentence(s, 200)}`,
        sourceQuote: trimSentence(s, 160),
      });
    }
  }

  const pools: Record<QuestionType, Array<Omit<QuestionnaireItem, 'id'>>> = {
    mcq: diffChoice === 'mixed' ? mcqPool : [...mcqPool.filter((q) => q.difficulty === diffChoice), ...mcqPool.filter((q) => q.difficulty !== diffChoice)],
    blank: diffChoice === 'mixed' ? blankPool : [...blankPool.filter((q) => q.difficulty === diffChoice), ...blankPool.filter((q) => q.difficulty !== diffChoice)],
    true_false: diffChoice === 'mixed' ? tfPool : [...tfPool.filter((q) => q.difficulty === diffChoice), ...tfPool.filter((q) => q.difficulty !== diffChoice)],
    short: diffChoice === 'mixed' ? shortPool : [...shortPool.filter((q) => q.difficulty === diffChoice), ...shortPool.filter((q) => q.difficulty !== diffChoice)],
  };

  // Interleave selected question types evenly while avoiding duplicate source sentences where possible
  const cursors: Record<QuestionType, number> = { mcq: 0, blank: 0, true_false: 0, short: 0 };
  let rounds = 0;
  while (questions.length < targetCount && rounds < targetCount * 4) {
    let addedInRound = false;
    for (const type of wantedTypes) {
      if (questions.length >= targetCount) break;
      const pool = pools[type];
      while (cursors[type] < pool.length) {
        const cand = pool[cursors[type]++]!;
        const sourceKey = cand.sourceQuote.toLowerCase().slice(0, 50);
        // Prefer fresh sentences on early passes; reuse gracefully if the text is compact
        if (usedSources.has(sourceKey) && rounds < 2 && pool.length - cursors[type] > 2) continue;
        if (pushQ(cand)) {
          usedSources.add(sourceKey);
          addedInRound = true;
          break;
        }
      }
    }
    if (!addedInRound) break;
    rounds += 1;
  }

  if (questions.length === 0) {
    warnings.push('Could not extract enough distinct sentences. Try pasting full sentences or "Term: Definition" lines.');
  } else if (questions.length < targetCount) {
    warnings.push(`Created ${questions.length} strong questions (your text was a bit short for ${targetCount}).`);
  }

  const counts = countByType(questions);
  const summaryParts = [
    counts.mcq ? `${counts.mcq} MCQ` : '',
    counts.blank ? `${counts.blank} Blank` : '',
    counts.true_false ? `${counts.true_false} True/False` : '',
    counts.short ? `${counts.short} Short Answer` : '',
  ].filter(Boolean);

  return {
    title: options.title?.trim() || inferTitle(cleaned),
    summary: questions.length > 0
      ? `Offline instant questionnaire (${summaryParts.join(' · ')}) built privately in your browser — zero API calls.`
      : 'No questions generated yet.',
    generatedBy: 'offline',
    model: null,
    warnings,
    questions,
    createdAtIso: new Date().toISOString(),
  };
}

export function normalizeAiQuestionnaire(raw: unknown, model: string | null, fallbackTitle: string): Questionnaire | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawQs = Array.isArray(obj.questions) ? obj.questions : [];
  const questions: QuestionnaireItem[] = [];

  rawQs.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const q = item as Record<string, unknown>;
    const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
    const answer = typeof q.answer === 'string' ? q.answer.trim() : '';
    if (!prompt || !answer) return;

    const rawType = typeof q.type === 'string' ? q.type.toLowerCase() : 'mcq';
    const type: QuestionType =
      rawType === 'blank' || rawType === 'true_false' || rawType === 'short' ? rawType : 'mcq';
    const rawDiff = typeof q.difficulty === 'string' ? q.difficulty.toLowerCase() : 'medium';
    const difficulty: Difficulty = rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';

    let options: string[] = Array.isArray(q.options)
      ? q.options.map((o) => String(o).trim()).filter(Boolean)
      : [];
    let correctIdx: number | null = typeof q.correct_idx === 'number' ? q.correct_idx : null;

    if (type === 'true_false') {
      options = ['True', 'False'];
      correctIdx = answer.toLowerCase().startsWith('f') ? 1 : 0;
    } else if (type === 'mcq') {
      if (options.length < 2) return;
      if (correctIdx === null || correctIdx < 0 || correctIdx >= options.length) {
        const matchIdx = options.findIndex((o) => o.toLowerCase() === answer.toLowerCase());
        correctIdx = matchIdx >= 0 ? matchIdx : 0;
      }
    } else {
      options = [];
      correctIdx = null;
    }

    questions.push({
      id: `ai-${idx + 1}`,
      type,
      difficulty,
      prompt,
      options,
      correctIdx,
      answer,
      hint: typeof q.hint === 'string' ? q.hint.trim() : makeHint(answer),
      explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
      sourceQuote: typeof q.source_quote === 'string' ? q.source_quote.trim() : '',
    });
  });

  if (questions.length === 0) return null;

  return {
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : fallbackTitle,
    summary: typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim()
      : `AI-crafted questionnaire with ${questions.length} grounded questions.`,
    generatedBy: 'ai',
    model,
    warnings: Array.isArray(obj.warnings) ? obj.warnings.map((w) => String(w)).filter(Boolean) : [],
    questions,
    createdAtIso: new Date().toISOString(),
  };
}

export function countByType(questions: QuestionnaireItem[]): Record<QuestionType, number> {
  const counts: Record<QuestionType, number> = { mcq: 0, blank: 0, true_false: 0, short: 0 };
  questions.forEach((q) => {
    counts[q.type] += 1;
  });
  return counts;
}

export function formatQuestionnaireAsText(q: Questionnaire, includeAnswers = true): string {
  const lines: string[] = [];
  lines.push(q.title);
  lines.push('='.repeat(Math.min(48, q.title.length)));
  lines.push(`Generated via ClassPulse (${q.generatedBy === 'ai' ? `AI${q.model ? ` · ${q.model}` : ''}` : 'Offline / No API'})`);
  lines.push('');

  q.questions.forEach((item, idx) => {
    const badge = item.type === 'mcq' ? 'MCQ' : item.type === 'blank' ? 'Fill Blank' : item.type === 'true_false' ? 'True/False' : 'Short Answer';
    lines.push(`${idx + 1}. [${badge} · ${item.difficulty}] ${item.prompt}`);
    if (item.options.length > 0) {
      item.options.forEach((opt, oi) => {
        lines.push(`   ${String.fromCharCode(65 + oi)}) ${opt}`);
      });
    }
    if (item.type === 'short') lines.push('   ___________________________________________');
    lines.push('');
  });

  if (includeAnswers) {
    lines.push('--- ANSWER KEY ---');
    q.questions.forEach((item, idx) => {
      const letter = item.correctIdx !== null && item.type === 'mcq' ? `${String.fromCharCode(65 + item.correctIdx)}) ` : '';
      lines.push(`${idx + 1}. ${letter}${item.answer}`);
      if (item.explanation) lines.push(`   Why: ${item.explanation}`);
    });
  }

  return lines.join('\n');
}
