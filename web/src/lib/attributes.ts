import type { AttributeKey } from '../types/facet';

export interface AttributeMeta {
  key: AttributeKey;
  label: string;
  shortLabel: string;
  defaultDescription: string;
  accent: string;
}

export const ATTRIBUTES: AttributeMeta[] = [
  {
    key: 'looks',
    label: 'Looks',
    shortLabel: 'Looks',
    defaultDescription: "Your impression of the person's appearance",
    accent: '#D1FF65',
  },
  {
    key: 'competence',
    label: 'Competence',
    shortLabel: 'Comp',
    defaultDescription: 'How capable and effective you find them',
    accent: '#60A5FA',
  },
  {
    key: 'real',
    label: 'Real',
    shortLabel: 'Real',
    defaultDescription: 'How consistently they treat people face-to-face and speak about them when absent',
    accent: '#B29AFF',
  },
  {
    key: 'humble',
    label: 'Humble',
    shortLabel: 'Humble',
    defaultDescription: 'How modest they are and how readily they acknowledge others',
    accent: '#34D399',
  },
  {
    key: 'normality',
    label: 'Normality',
    shortLabel: 'Norm',
    defaultDescription: 'Not yet defined by the group. Admins can customize this description in Settings.',
    accent: '#FBBF24',
  },
];

export function getAttributeDescription(key: AttributeKey, normalityDescription?: string): string {
  if (key === 'normality' && normalityDescription && normalityDescription.trim() !== '') {
    return normalityDescription;
  }
  return ATTRIBUTES.find((a) => a.key === key)?.defaultDescription ?? '';
}

export function formatScore(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) {
    return '—';
  }
  return Number.isInteger(val) && digits === 0 ? String(val) : val.toFixed(digits);
}
