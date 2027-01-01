// Everything comes from app.json. This file only adds what is calculated from it.
import type { ConfigContext } from 'expo/config';

const VERSION_FORMAT = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/;

export default function configureApp({ config }: Pick<ConfigContext, 'config'>) {
  return {
    ...config,
    android: { ...config.android, versionCode: androidVersionCode(config.version) },
  };
}

/** Android only installs an update over a lower number: 1.2.10 is 1002010 and 1.3.0 is 1003000. */
function androidVersionCode(version = '') {
  const parts = VERSION_FORMAT.exec(version);
  if (!parts) {
    throw new Error(
      `The version of app.json is "${version}". It needs three numbers up to 999, like 1.2.0.`,
    );
  }
  const [major, minor, patch] = parts.slice(1).map(Number);
  return major * 1_000_000 + minor * 1_000 + patch;
}
