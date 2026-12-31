import type { Incident } from '../api/find-workout';

export const INCIDENT_REASONS = ['out_of_service', 'equipment_busy', 'not_done', 'other'] as const;

export type IncidentReason = (typeof INCIDENT_REASONS)[number];

const REASON_NAMES: Record<IncidentReason, string> = {
  out_of_service: 'máquina fuera de servicio',
  equipment_busy: 'equipo ocupado',
  not_done: 'ejercicio no realizado',
  other: 'otro motivo',
};

export function nameReason(reason: IncidentReason) {
  return REASON_NAMES[reason];
}

/** For example, "Omitido: equipo ocupado". The notes go apart. */
export function describeIncident({ reason }: Incident) {
  return `Omitido: ${nameReason(reason)}`;
}
