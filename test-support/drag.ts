/**
 * Drags rows like the phone does. Jest has no layout or gestures, so the rows are measured here, and
 * the touches go through the store that React Native gives to PanResponder.
 */
import { dirname, join } from 'node:path';

import { act, fireEvent, screen } from 'expo-router/testing-library';

type Touch = { identifier: number; pageX: number; pageY: number; timestamp: number };
type TouchStore = {
  recordTouchTrack: (
    eventName: string,
    event: { touches: Touch[]; changedTouches: Touch[] },
  ) => void;
  touchHistory: object;
};
type Element = ReturnType<typeof screen.getByLabelText>;

const ROW_HEIGHT = 64;
const FIRST_ROW_CENTER = 200;
const STEPS_PER_MOVE = 4;

const { default: touchStore } = jest.requireActual<{ default: TouchStore }>(
  join(
    dirname(require.resolve('react-native/package.json')),
    'src/private/renderer/events/ResponderTouchHistoryStore.js',
  ),
);

/** Each row with a handle has the same height. A positive number of rows moves down. */
export async function dragRow(handleLabel: string, rowCount: number) {
  const { moveBy, drop } = await holdRow(handleLabel);
  await moveBy(rowCount);
  await drop();
}

export async function holdRow(handleLabel: string) {
  const handles = screen.getAllByLabelText(/^Mover /);
  for (const [index, handle] of handles.entries()) {
    const layout = { x: 0, y: index * ROW_HEIGHT, width: 350, height: ROW_HEIGHT };
    await fireEvent.layout(findRow(handle), layout);
  }

  const handle = screen.getByLabelText(handleLabel);
  let pageY = FIRST_ROW_CENTER + handles.indexOf(handle) * ROW_HEIGHT;
  await recordTouch({ eventName: 'topTouchStart', pageY });
  await fireEvent(handle, 'startShouldSetResponderCapture', currentEvent(pageY));
  const isAccepted = await fireEvent(handle, 'startShouldSetResponder', currentEvent(pageY));
  if (!isAccepted) throw new Error(`${handleLabel} does not accept the touch.`);
  await fireEvent(handle, 'responderGrant', currentEvent(pageY));

  return {
    async moveBy(rowCount: number) {
      for (let step = 0; step < STEPS_PER_MOVE; step++) {
        pageY += (rowCount * ROW_HEIGHT) / STEPS_PER_MOVE;
        await recordTouch({ eventName: 'topTouchMove', pageY });
        await fireEvent(handle, 'responderMove', currentEvent(pageY));
      }
    },
    async drop() {
      await recordTouch({ eventName: 'topTouchEnd', pageY });
      await fireEvent(handle, 'responderRelease', currentEvent(pageY));
    },
    /** The list asks for the touch to scroll. If the row gives it up, the drag ends there. */
    async tryToScroll() {
      const isGivenUp = await fireEvent(handle, 'responderTerminationRequest', currentEvent(pageY));
      if (!isGivenUp) return;
      await fireEvent(handle, 'responderTerminate', currentEvent(pageY));
      throw new Error(`The scroll took the drag of ${handleLabel}.`);
    },
    /** The system takes the touch, for example to show a call. */
    async interrupt() {
      await recordTouch({ eventName: 'topTouchCancel', pageY });
      await fireEvent(handle, 'responderTerminate', currentEvent(pageY));
    },
  };
}

/** The phone measures the whole row, not its handle. */
function findRow(handle: Element) {
  let row: Element | null = handle;
  while (row && !row.props.onLayout) row = row.parent;
  if (!row) throw new Error('The row is not measured.');
  return row;
}

type TouchChange = { eventName: string; pageY: number };

async function recordTouch({ eventName, pageY }: TouchChange) {
  await act(async () => jest.advanceTimersByTimeAsync(16));
  const touch = createTouch(pageY);
  const touches = ['topTouchEnd', 'topTouchCancel'].includes(eventName) ? [] : [touch];
  touchStore.recordTouchTrack(eventName, { touches, changedTouches: [touch] });
}

function currentEvent(pageY: number) {
  const touch = createTouch(pageY);
  return {
    nativeEvent: { ...touch, touches: [touch], changedTouches: [touch] },
    touchHistory: touchStore.touchHistory,
  };
}

function createTouch(pageY: number): Touch {
  return { identifier: 0, pageX: 30, pageY, timestamp: Date.now() };
}
