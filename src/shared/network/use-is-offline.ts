import { useNetworkState } from 'expo-network';

/** Being on a network without internet counts as offline. The state is unknown for a moment. */
export function useIsOffline() {
  const { isInternetReachable } = useNetworkState();
  return isInternetReachable === false;
}
