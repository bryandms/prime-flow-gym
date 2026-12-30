/** The weight as the user writes it, or an empty text without one. */
export function formatWeight(weight: number | null) {
  return weight === null ? '' : String(weight).replace('.', ',');
}
