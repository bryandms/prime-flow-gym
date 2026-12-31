import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** False in the background, also with the phone locked. */
export function useIsAppActive() {
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setIsActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);

  return isActive;
}
