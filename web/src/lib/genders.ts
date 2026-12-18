export const GENDERS = [
  { value: 'unspecified', label: 'Unspecified' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'nonbinary', label: 'Non-binary' },
  { value: 'other', label: 'Other' },
] as const;

export type Gender = (typeof GENDERS)[number]['value'];

export function genderLabel(gender: Gender): string {
  return GENDERS.find((option) => option.value === gender)?.label ?? 'Unspecified';
}
