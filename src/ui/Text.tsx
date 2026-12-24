/**
 * Drop-in `Text` and `TextInput` in Lato. Use them instead of the React Native ones.
 *
 * Each Lato weight is its own font file, so `fontWeight` picks the file and is then reset: Android
 * and web would otherwise embolden Lato Bold a second time.
 */
import {
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { fontForWeight } from './theme.ts';

function lato(style: StyleProp<TextStyle>): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  return { ...flat, fontFamily: fontForWeight(flat.fontWeight), fontWeight: 'normal' };
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={lato(style)} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeTextInput {...props} style={lato(style)} />;
}
