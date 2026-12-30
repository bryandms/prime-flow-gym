import type { SyncedTable } from '@/shared/sync';

export const SYNCED_TABLES: SyncedTable[] = [
  {
    name: 'routines',
    columns: ['id', 'name', 'is_available', 'created_at', 'updated_at', 'deleted_at'],
    booleanColumns: ['is_available'],
    editableColumns: ['name', 'is_available', 'updated_at', 'deleted_at'],
  },
  {
    name: 'exercises',
    columns: ['id', 'name', 'created_at', 'updated_at'],
  },
  {
    name: 'routine_exercises',
    columns: [
      'id',
      'routine_id',
      'exercise_id',
      'position',
      'weight_unit',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    editableColumns: ['weight_unit', 'updated_at', 'deleted_at'],
  },
  {
    name: 'planned_sets',
    columns: [
      'id',
      'routine_exercise_id',
      'position',
      'reps',
      'weight',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    editableColumns: ['position', 'reps', 'weight', 'updated_at', 'deleted_at'],
  },
];
