import { Fragment, type ReactNode } from 'react';
import { useLanguage } from './useLanguage';

/** Mounts a screen again when the language changes, so that every `t()` in it is evaluated again. */
export function LanguageScreen({ children }: { children: ReactNode }) {
  return <Fragment key={useLanguage()}>{children}</Fragment>;
}
