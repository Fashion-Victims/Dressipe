import { DomainError } from '../../../src/contracts/outfits/index.ts';
import { SUGGEST_SYSTEM, buildSuggestPrompt } from './c-suggest-prompt.mjs';
import { parseAiSuggestions } from './c-suggest-validation.mjs';

function extractJson(content) {
  if (typeof content !== 'string' || content.trim() === '') {
    throw new DomainError('INVALID_AI_RESPONSE', 'La respuesta de la IA está vacía.', true);
  }
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new DomainError('INVALID_AI_RESPONSE', 'La respuesta de la IA no es JSON válido.', true);
  }
}

/** Proveedor OpenAI-compatible e inyectable: en pruebas se sustituye por un doble. */
export function createSuggestAiProvider({
  apiKey,
  model = 'gpt-4o-mini',
  baseUrl = 'https://api.openai.com/v1',
  fetcher = fetch,
  timeoutMs = 8000,
} = {}) {
  return {
    async suggest(input) {
      if (!apiKey) {
        throw new DomainError(
          'AI_NOT_CONFIGURED',
          'La generación con IA no está configurada todavía.',
          false,
        );
      }
      let response;
      try {
        response = await fetcher(baseUrl.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
          body: JSON.stringify({
            model,
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: SUGGEST_SYSTEM },
              { role: 'user', content: buildSuggestPrompt(input) },
            ],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new DomainError('AI_UNAVAILABLE', 'La IA está tardando demasiado.', true);
      }
      if (!response.ok) {
        throw new DomainError(
          'AI_UNAVAILABLE',
          'No se han podido generar las propuestas.',
          response.status === 429 || response.status >= 500,
        );
      }
      const body = await response.json().catch(() => null);
      const content = body?.choices?.[0]?.message?.content;
      return parseAiSuggestions(extractJson(content), input);
    },
  };
}
