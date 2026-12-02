import { describe, expect, it } from 'vitest';
import { parseNumberDraft } from '../ui/parts/numberInput';

describe('Issue #47: Zahlenentwürfe', () => {
  it('verwirft leere und ungültige Eingaben', () => {
    for (const raw of ['', '  ', 'abc', '-']) expect(parseNumberDraft(raw, false, 20, 200)).toBeNull();
  });
  it('rundet erst nach der Umrechnung auf ganzzahlige Millimeter', () => {
    expect(parseNumberDraft('75,5', false, 20, 200)).toBe(76);
    expect(parseNumberDraft('7.55', true, 20, 200)).toBe(76);
  });
});
