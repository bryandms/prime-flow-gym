declare module '*.png' {
  import type { ImageRequireSource } from 'react-native';
  const image: ImageRequireSource;
  export default image;
}
