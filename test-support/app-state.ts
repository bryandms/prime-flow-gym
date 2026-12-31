import { AppState, type AppStateStatus } from 'react-native';

type AppStateListener = (state: AppStateStatus) => void;

const appStateListeners = new Set<AppStateListener>();
let currentState: AppStateStatus = 'active';

/** React Native's Jest mock accepts listeners but never calls them. */
export function startInForeground() {
  appStateListeners.clear();
  currentState = 'active';
  jest.mocked(AppState.addEventListener).mockImplementation((event, listener) => {
    if (event === 'change') appStateListeners.add(listener);
    return { remove: () => appStateListeners.delete(listener) };
  });
}

export function leaveAndReturnToApp() {
  leaveApp();
  returnToApp();
}

export function leaveApp() {
  changeAppState('background');
}

export function returnToApp() {
  changeAppState('active');
}

export function isAppInForeground() {
  return currentState === 'active';
}

function changeAppState(state: AppStateStatus) {
  currentState = state;
  appStateListeners.forEach((notify) => notify(state));
}
