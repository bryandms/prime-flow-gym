import { setNotificationHandler } from 'expo-notifications';

/** While the app is open, because the screen already says what the notification would. */
export function playOnlyTheSound() {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldShowBanner: false,
      shouldShowList: false,
      shouldSetBadge: false,
    }),
  });
}
