const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const checkFile = require('eslint-plugin-check-file');

module.exports = defineConfig([
  globalIgnores(['dist/*', 'android/*', 'ios/*']),
  expoConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { '@typescript-eslint/no-explicit-any': 'error' },
  },
  {
    // Files in app/ follow Expo Router's own notation.
    files: ['{src,test-support,__tests__,scripts}/**/*.{ts,tsx,mjs}'],
    plugins: { 'check-file': checkFile },
    rules: {
      'check-file/filename-naming-convention': [
        'error',
        { '**/*.{ts,tsx,mjs}': 'KEBAB_CASE' },
        { ignoreMiddleExtensions: true },
      ],
      // Kebab-case, with the leading underscore of _app and _pages allowed.
      'check-file/folder-naming-convention': ['error', { 'src/**/': '?(_)+([a-z0-9-])' }],
    },
  },
]);
