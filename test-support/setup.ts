import '@shopify/flash-list/jestSetup';

// Made up, and set here so the tests never use the project of a local .env.
process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://project-of-the-tests.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_of_the_tests';

// The native module does not exist in Jest, and Expo's mock returns undefined.
jest.mock('expo-crypto', () => ({
  randomUUID: jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID,
}));

jest.mock('expo-secure-store', () => jest.requireActual('./secure-store'));

jest.mock('expo-notifications', () => jest.requireActual('./notifications'));
