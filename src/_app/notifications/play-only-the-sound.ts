import { setNotificationHandler } from 'expo-notifications';

import { isAlertSoundOn } from '@/entities/workout';

/**
 * While the app is open, because the screen already says what the notification would. The library
 * plays the sound itself then, also when the user turned it off in the settings of the phone.
 */
export function playOnlyTheSound() {
  setNotificationHandler({
    handleNotification: async (notification) => ({
      shouldPlaySound: await isAlertSoundOn(notification),
      shouldShowBanner: false,
      shouldShowList: false,
      shouldSetBadge: false,
    }),
  });
}
