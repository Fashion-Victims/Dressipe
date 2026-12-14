import { DomainError } from '../../../src/contracts/wardrobe/index.ts';
import { TAG_PROMPT, TAG_SYSTEM } from './b-tag-prompt.mjs';

function extractJson(content) {
  if (typeof content !== 'string' || content.trim() === '') {
    throw new DomainError('INVALID_AI_RESPONSE', 'La respuesta de visión está vacía.', true);
  }
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new DomainError('INVALID_AI_RESPONSE', 'La respuesta de visión no es JSON válido.', true);
  }
}

export function createVisionProvider({
  apiKey,
  model = 'gpt-4o-mini',
  baseUrl = 'https://api.openai.com/v1',
  fetcher = fetch,
} = {}) {
  return {
    async tag({ imageUrl }) {
      if (!apiKey) {
        throw new DomainError(
          'AI_NOT_CONFIGURED',
          'El análisis automático no está configurado todavía.',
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
              { role: 'system', content: TAG_SYSTEM },
              {
                role: 'user',
                content: [
                  { type: 'text', text: TAG_PROMPT },
                  { type: 'image_url', image_url: { url: imageUrl } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(30000),
        });
      } catch {
        throw new DomainError('AI_UNAVAILABLE', 'El análisis está tardando demasiado.', true);
      }
      if (!response.ok) {
        throw new DomainError(
          'AI_UNAVAILABLE',
          'No hemos podido analizar la prenda. Inténtalo de nuevo.',
          response.status >= 429,
        );
      }
      const body = await response.json().catch(() => null);
      const content = body?.choices?.[0]?.message?.content;
      return extractJson(content);
    },
  };
}
