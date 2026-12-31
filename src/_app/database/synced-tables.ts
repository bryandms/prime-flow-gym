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
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    editableColumns: ['updated_at', 'deleted_at'],
  },
  {
    name: 'planned_sets',
    columns: [
      'id',
      'routine_exercise_id',
      'position',
      'reps',
      'weight',
      'weight_unit',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    editableColumns: ['position', 'reps', 'weight', 'weight_unit', 'updated_at', 'deleted_at'],
  },
  {
    name: 'workouts',
    columns: [
      'id',
      'routine_id',
      'routine_name',
      'started_at',
      'finished_at',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    serverWins: 'unlessDeleted',
  },
  {
    name: 'workout_exercises',
    columns: ['id', 'workout_id', 'exercise_id', 'name', 'position', 'created_at', 'updated_at'],
    serverWins: 'always',
  },
  {
    name: 'workout_sets',
    columns: [
      'id',
      'workout_exercise_id',
      'position',
      'planned_reps',
      'planned_weight',
      'weight_unit',
      'reps',
      'weight',
      'completed_at',
      'corrected_at',
      'created_at',
      'updated_at',
    ],
    serverWins: 'unlessCorrected',
  },
];
