import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

export function useIsKeyboardOpen() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', () => setIsOpen(true)),
      Keyboard.addListener('keyboardDidHide', () => setIsOpen(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return isOpen;
}
