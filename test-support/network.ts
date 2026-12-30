/**
 * Replaces the native module behind expo-network, which does not exist in Jest.
 * It reports the same states, in the same order, as the module does on Android.
 */
import type { NetworkState } from 'expo-network';

type NetworkListener = (state: NetworkState) => void;

const networkListeners = new Set<NetworkListener>();
let networkState = createNetworkState({ isConnected: true, isInternetReachable: true });

const simulatedNetwork = {
  async getNetworkStateAsync() {
    return networkState;
  },
  addListener(_eventName: string, listener: NetworkListener) {
    networkListeners.add(listener);
    return { remove: () => networkListeners.delete(listener) };
  },
};

export default simulatedNetwork;

export function startWithNetwork() {
  networkState = createNetworkState({ isConnected: true, isInternetReachable: true });
}

export function disconnectNetwork() {
  changeNetwork({ isConnected: false, isInternetReachable: false });
}

/** Android connects to the network first, and confirms that it has internet later. */
export function reconnectNetwork() {
  changeNetwork({ isConnected: true, isInternetReachable: false });
  changeNetwork({ isConnected: true, isInternetReachable: true });
}

type Connection = { isConnected: boolean; isInternetReachable: boolean };

function changeNetwork(connection: Connection) {
  networkState = createNetworkState(connection);
  networkListeners.forEach((notify) => notify(networkState));
}

function createNetworkState(connection: Connection) {
  return { type: connection.isConnected ? 'WIFI' : 'NONE', ...connection } as NetworkState;
}
