import { AppState, type AppStateStatus } from 'react-native';

type AppStateListener = (state: AppStateStatus) => void;

const appStateListeners = new Set<AppStateListener>();

/** React Native's Jest mock accepts listeners but never calls them. */
export function startInForeground() {
  appStateListeners.clear();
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

function changeAppState(state: AppStateStatus) {
  appStateListeners.forEach((notify) => notify(state));
}
