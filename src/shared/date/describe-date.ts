import { capitalize } from '@/shared/text';

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** For example, "lunes 28 de diciembre", with the year at the end when it is not the current one. */
export function describeDay(date: Date) {
  const day = `${WEEKDAYS[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]}`;
  const year = date.getFullYear();
  return year === new Date().getFullYear() ? day : `${day} de ${year}`;
}

/** For example, "Diciembre 2026". */
export function describeMonth(date: Date) {
  return `${capitalize(MONTHS[date.getMonth()])} ${date.getFullYear()}`;
}

/** For example, "lun". */
export function abbreviateWeekday(date: Date) {
  return WEEKDAYS[date.getDay()].slice(0, 3);
}
