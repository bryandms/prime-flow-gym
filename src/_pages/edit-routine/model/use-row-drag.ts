import { useCallback, useState } from 'react';
import { useAnimatedValue } from 'react-native';

import { findDropIndex, type RowLayout } from './find-drop-index';

type Drag = { index: number; dropIndex: number; rowHeight: number };

type RowDragOptions = { ids: string[]; onDrop: (id: string, dropIndex: number) => void };

/**
 * Moves the dragged row with the finger, and the rows it passes to the place it leaves. `ids` and
 * `onDrop` cannot change during a drag.
 */
export function useRowDrag({ ids, onDrop }: RowDragOptions) {
  const [layouts] = useState(() => new Map<string, RowLayout>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const offset = useAnimatedValue(0);

  const findDrag = useCallback(
    (id: string, distance: number): Drag | null => {
      const rows = ids.map((rowId) => layouts.get(rowId));
      if (!rows.every((row) => row !== undefined)) return null;
      const index = ids.indexOf(id);
      const dropIndex = findDropIndex(rows, { index, distance });
      return { index, dropIndex, rowHeight: rows[index].height };
    },
    [ids, layouts],
  );

  const moveRow = useCallback(
    (id: string, distance: number) => {
      const nextDrag = findDrag(id, distance);
      offset.setValue(distance);
      setDrag((drag) => (drag?.dropIndex === nextDrag?.dropIndex ? drag : nextDrag));
    },
    [findDrag, offset],
  );

  const dropRow = useCallback(
    (id: string, distance: number) => {
      const finalDrag = findDrag(id, distance);
      setDrag(null);
      if (finalDrag) onDrop(id, finalDrag.dropIndex);
    },
    [findDrag, onDrop],
  );

  const measureRow = (id: string, layout: RowLayout) => layouts.set(id, layout);

  return { drag, offset, measureRow, moveRow, dropRow };
}

/** How far a row moves aside for the dragged one. */
export function findShift({ index, dropIndex, rowHeight }: Drag, otherIndex: number) {
  if (index < otherIndex && otherIndex <= dropIndex) return -rowHeight;
  if (dropIndex <= otherIndex && otherIndex < index) return rowHeight;
  return 0;
}
