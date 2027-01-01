export type RowLayout = { y: number; height: number };

type DraggedRow = { index: number; distance: number };

/** Where the row would land. It passes another one when its edge reaches the middle of that one. */
export function findDropIndex(rows: RowLayout[], { index, distance }: DraggedRow) {
  const top = rows[index].y + distance;
  const bottom = top + rows[index].height;
  return rows.filter(({ y, height }, otherIndex) => {
    if (otherIndex === index) return false;
    const middle = y + height / 2;
    return otherIndex < index ? middle <= top : middle < bottom;
  }).length;
}
