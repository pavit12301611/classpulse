import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(resolve(p), 'utf8');

describe('Student Wellbeing & Learning Accessibility', () => {
  it('provides free confidential India helplines with zero tracking or essay-mill links', () => {
    const card = read('src/components/class/WellbeingSupportCard.tsx');
    expect(card).toContain('14416'); // Tele-MANAS
    expect(card).toContain('1098'); // CHILDLINE
    expect(card).toContain('1930'); // Cyber Crime
    expect(card).toContain('tel:');
    expect(card).toContain('not a doctor or counselor');
    expect(card).not.toContain('acadlance');
    expect(card).not.toContain('supabase');
    expect(card).not.toContain('fetch(');
  });

  it('wires WellbeingSupportCard into FocusTab and GroupDoubtsTab', () => {
    expect(read('src/components/class/FocusTab.tsx')).toContain('WellbeingSupportCard');
    expect(read('src/components/class/GroupDoubtsTab.tsx')).toContain('WellbeingSupportCard compact');
  });

  it('adds dyslexia/ADHD-friendly Reading Comfort and Reduce Motion toggles', () => {
    const css = read('src/index.css');
    expect(css).toContain('html[data-reading-comfort="true"]');
    expect(css).toContain('html[data-reduce-motion="true"]');

    const settings = read('src/components/class/SettingsTab.tsx');
    expect(settings).toContain('Reading Comfort');
    expect(settings).toContain('Reduce Motion');

    const app = read('src/App.tsx');
    expect(app).toContain('cp_reading_comfort');
    expect(app).toContain('cp_reduce_motion');
    expect(app).toContain('data-reading-comfort');
    expect(app).toContain('data-reduce-motion');
  });
});
