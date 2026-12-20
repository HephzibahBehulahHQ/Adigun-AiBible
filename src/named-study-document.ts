import { validateStudy } from './domain.ts';
import type { StudyState } from './types';

export interface NamedStudyDocument { format: 'Adigun-AiBible/named-study'; version: 1; study: StudyState }
export function validateNamedStudyDocument(value: unknown): NamedStudyDocument {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Choose a native study project.');
  const record = value as Record<string, unknown>;
  if (record.format !== 'Adigun-AiBible/named-study' || record.version !== 1 || Object.keys(record).some(key => !['format', 'version', 'study'].includes(key))) throw new Error('Choose a supported native study project.');
  if (JSON.stringify(record).length > 1000000) throw new Error('This study project exceeds the cloud limit. Save a native file instead.');
  return { format: 'Adigun-AiBible/named-study', version: 1, study: validateStudy(record.study) };
}
