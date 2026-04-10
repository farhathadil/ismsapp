import { addDays, formatISO, parseISO } from 'date-fns';
import type { TaskPhase } from '../types/models.js';

const phaseOffsets: Record<TaskPhase, number> = {
  Communicate: 0,
  Establish: 28,
  'Design & Develop': 56,
  Implement: 98,
  'Review & Improve': 154,
};

export function normalizePhase(raw: string): TaskPhase {
  if (raw === 'Design and Develop') {
    return 'Design & Develop';
  }
  if (raw === 'Review and Improve') {
    return 'Review & Improve';
  }
  return raw as TaskPhase;
}

export function computeTargetDate(baseDate: string, phase: TaskPhase, phaseIndex: number, frequency: string) {
  if (frequency === 'Continuous') {
    return null;
  }

  const start = parseISO(baseDate);
  return formatISO(addDays(start, phaseOffsets[phase] + phaseIndex * 7), { representation: 'date' });
}
