import { expect, it } from 'vitest';
import { projectSavedLabel } from '../ui/projectSavedLabel';

it('unterscheidet ungespeicherte Projekte von einem tatsächlichen Speicherzeitpunkt', () => {
  expect(projectSavedLabel()).toBe('Noch nicht gespeichert');
  expect(projectSavedLabel('2026-07-15T12:00:00.000Z')).toContain('15.7.2026');
});
