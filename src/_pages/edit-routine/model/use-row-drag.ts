import { useCallback, useState } from 'react';
import { useAnimatedValue } from 'react-native';

import { findDropIndex, type RowLayout } from './find-drop-index';

type Drag = { index: number; dropIndex: number; rowHeight: number };

type RowDragOptions = {
  ids: string[];
  onGrab: () => void;
  onDrop: (id: string, dropIndex: number) => void;
  onCancel: () => void;
};

/**
 * Moves the dragged row with the finger, and the rows it passes to the place it leaves. The options
 * cannot change during a drag.
 */
export function useRowDrag({ ids, onGrab, onDrop, onCancel }: RowDragOptions) {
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

  const grabRow = useCallback(
    (id: string) => {
      onGrab();
      moveRow(id, 0);
    },
    [moveRow, onGrab],
  );

  const cancelDrag = useCallback(() => {
    setDrag(null);
    onCancel();
  }, [onCancel]);

  const dropRow = useCallback(
    (id: string, distance: number) => {
      const finalDrag = findDrag(id, distance);
      if (!finalDrag) {
        cancelDrag();
        return;
      }
      setDrag(null);
      onDrop(id, finalDrag.dropIndex);
    },
    [findDrag, cancelDrag, onDrop],
  );

  const measureRow = (id: string, layout: RowLayout) => layouts.set(id, layout);

  return {
    drag,
    offset,
    measureRow,
    onGrab: grabRow,
    onMove: moveRow,
    onDrop: dropRow,
    onCancel: cancelDrag,
  };
}

/** How far a row moves aside for the dragged one. */
export function findShift({ index, dropIndex, rowHeight }: Drag, otherIndex: number) {
  if (index < otherIndex && otherIndex <= dropIndex) return -rowHeight;
  if (dropIndex <= otherIndex && otherIndex < index) return rowHeight;
  return 0;
}
