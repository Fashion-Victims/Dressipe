const TEXT = "'((?:[^'\\\\]|\\\\.)*)'";

/** Source without the translation calls, so that a test can look for the Spanish text of a screen. */
export function plainSource(source) {
  return source
    .replace(new RegExp('=\\{t\\(' + TEXT + '\\)\\}', 'g'), '="$1"')
    .replace(new RegExp('\\{t\\(' + TEXT + '\\)\\}', 'g'), '$1')
    .replace(new RegExp('\\bt\\(' + TEXT + '\\)', 'g'), "'$1'");
}
