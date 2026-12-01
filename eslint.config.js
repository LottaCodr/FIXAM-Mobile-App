// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // FixAm's surface language is flat: cards are separated by borders,
    // background tints and spacing, never by drop shadows or elevation.
    // The theme no longer ships shadow tokens; this catches anyone adding the
    // raw style props instead.
    files: ['**/*.{ts,tsx}'],
    ignores: ['dist/*', 'node_modules/*'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Property[key.name=/^(elevation|boxShadow|shadowColor|shadowOffset|shadowOpacity|shadowRadius)$/]',
          message:
            'Keep cards flat — use borderColor/borderWidth, background tints or spacing instead of shadows or elevation.',
        },
      ],
    },
  },
]);
