/**
 * Props for answer boxes: tell browsers and keyboards this is not a form to autofill
 * (no address, contact or password suggestions) and not prose to autocorrect.
 */
export const answerInputProps = {
  name: 'memorizer-answer',
  autoComplete: 'off',
  autoCapitalize: 'off',
  autoCorrect: 'off',
  spellCheck: false,
  'aria-autocomplete': 'none',
  'data-form-type': 'other',
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
} as const
