import { describe, expect, it } from 'vitest';
import { cleanExtractedText } from '../src/lib/pdfExtract';
import {
  countByType,
  formatQuestionnaireAsText,
  generateOfflineQuestionnaire,
  normalizeAiQuestionnaire,
} from '../src/lib/questionnaire';

const PHYSICS_TEXT = `
Electricity — Class 10 Revision
Ohm's Law: States that current flowing through a conductor is directly proportional to potential difference at constant temperature, V = I × R.
Resistance: The property of a conductor to oppose the flow of electric charge. Its SI unit is ohm.
Series circuit: Total resistance equals the sum of individual resistances, and current stays the same across each resistor.
Parallel circuit: Voltage remains the same across every branch, and total resistance decreases when adding more branches.
In a series circuit, adding more resistors increases the total resistance.
Electric Power: The rate at which electrical energy is consumed in a circuit, P = V × I.
Commercial unit of energy: 1 kWh equals 3.6 MJ of electrical energy consumed over 3600 seconds.
Joule heating occurs because flowing charge loses energy due to collisions inside the conductor.
`;

describe('offline PDF/notes questionnaire engine', () => {
  it('cleans extracted PDF ligatures, soft spaces, and hyphenated line breaks', () => {
    const cleaned = cleanExtractedText('elec-\ntricity  ﬁeld\u00a0and   ﬂow\n\n\n\nPage 2');
    expect(cleaned).toBe('electricity field and flow\n\nPage 2');
  });

  it('builds a balanced mixed questionnaire completely offline with zero API calls', () => {
    const q = generateOfflineQuestionnaire(PHYSICS_TEXT, {
      title: 'Electricity Test',
      count: 10,
      difficulty: 'mixed',
      types: ['mcq', 'blank', 'true_false', 'short'],
    });
    expect(q.generatedBy).toBe('offline');
    expect(q.model).toBeNull();
    expect(q.questions.length).toBeGreaterThanOrEqual(6);
    const counts = countByType(q.questions);
    expect(counts.mcq).toBeGreaterThan(0);
    expect(counts.blank).toBeGreaterThan(0);
    expect(counts.true_false).toBeGreaterThan(0);
    expect(counts.short).toBeGreaterThan(0);

    for (const item of q.questions) {
      expect(item.prompt.length).toBeGreaterThan(8);
      expect(item.answer.length).toBeGreaterThan(0);
      expect(item.sourceQuote.length).toBeGreaterThan(0);
      if (item.type === 'mcq') {
        expect(item.options.length).toBeGreaterThanOrEqual(3);
        expect(item.correctIdx).not.toBeNull();
        expect(item.options[item.correctIdx!]).toBe(item.answer);
      }
      if (item.type === 'true_false') {
        expect(item.options).toEqual(['True', 'False']);
      }
    }
  });

  it('exports clean plain-text question paper with optional answer key', () => {
    const q = generateOfflineQuestionnaire(PHYSICS_TEXT, { count: 4 });
    const withoutKey = formatQuestionnaireAsText(q, false);
    const withKey = formatQuestionnaireAsText(q, true);
    expect(withoutKey).not.toContain('--- ANSWER KEY ---');
    expect(withKey).toContain('--- ANSWER KEY ---');
    expect(withKey).toContain('Offline / No API');
  });

  it('returns an honest warning when text is too short', () => {
    const q = generateOfflineQuestionnaire('Hi');
    expect(q.questions).toEqual([]);
    expect(q.warnings.length).toBeGreaterThan(0);
  });

  it('normalizes valid AI questionnaire JSON and drops malformed entries safely', () => {
    const normalized = normalizeAiQuestionnaire(
      {
        title: 'AI Quiz',
        summary: 'Covers Ohm Law',
        questions: [
          {
            type: 'mcq',
            difficulty: 'easy',
            prompt: 'Unit of resistance?',
            options: ['Ohm', 'Volt', 'Ampere', 'Watt'],
            correct_idx: 0,
            answer: 'Ohm',
            explanation: 'Resistance is measured in ohms.',
          },
          { type: 'mcq', prompt: 'Broken missing options', options: ['OnlyOne'], answer: 'OnlyOne' },
          { type: 'true_false', prompt: 'Series keeps current same.', answer: 'True' },
        ],
      },
      'openai/gpt-oss-120b',
      'Fallback',
    );
    expect(normalized).not.toBeNull();
    expect(normalized!.questions.length).toBe(2);
    expect(normalized!.generatedBy).toBe('ai');
    expect(normalized!.model).toBe('openai/gpt-oss-120b');
    expect(normalized!.questions[1]!.options).toEqual(['True', 'False']);
    expect(normalized!.questions[1]!.correctIdx).toBe(0);
  });
});
