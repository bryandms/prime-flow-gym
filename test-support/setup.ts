import '@shopify/flash-list/jestSetup';

// The native module does not exist in Jest, and Expo's mock returns undefined.
jest.mock('expo-crypto', () => ({
  randomUUID: jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID,
}));

jest.mock('expo-secure-store', () => jest.requireActual('./secure-store'));

jest.mock('expo-notifications', () => jest.requireActual('./notifications'));
