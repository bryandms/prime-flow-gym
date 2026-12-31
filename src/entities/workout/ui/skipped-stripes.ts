import { colors } from '@/shared/ui';

const STRIPE = colors.mutedText;
const GAP = colors.raisedSurface;

/** The diagonal stripes of a skipped exercise. Each tile continues those of the next one. */
export const SKIPPED_STRIPES = {
  backgroundColor: GAP,
  backgroundImage: `linear-gradient(135deg, ${STRIPE} 25%, ${GAP} 25%, ${GAP} 50%, ${STRIPE} 50%, ${STRIPE} 75%, ${GAP} 75%)`,
  backgroundSize: '12px 12px',
};
