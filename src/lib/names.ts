/** Older saves carry "(test only)" in the translation name; the label is gone now. */
export const cleanTranslationName = (name: string) => name.replace(/\s*\(test only\)\s*$/i, '')
