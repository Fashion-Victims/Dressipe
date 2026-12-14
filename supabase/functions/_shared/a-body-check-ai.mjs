// US-03 (#19): OpenAI-compatible vision call for the full-body check (same shape as B's tagger).
import { DomainError } from '../../../src/contracts/account/result.ts';
import { BODY_CHECK_PROMPT, BODY_CHECK_SYSTEM } from './a-body-check-prompt.mjs';

// Diagnostics only: status and a short excerpt, never the API key or the photo.
function log(message, detail) {
  console.error(
    'check-body-photo: ' + message,
    detail === undefined ? '' : String(detail).slice(0, 300),
  );
}

function extractJson(content) {
  if (typeof content !== 'string' || content.trim() === '') {
    log('empty model answer');
    throw new DomainError('INVALID_AI_RESPONSE', 'La respuesta de visión está vacía.', true);
  }
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    log('model answer is not JSON:', cleaned);
    throw new DomainError('INVALID_AI_RESPONSE', 'La respuesta de visión no es JSON válido.', true);
  }
}

export function createBodyCheckProvider({
  apiKey,
  model = 'gpt-4o-mini',
  baseUrl = 'https://api.openai.com/v1',
  fetcher = fetch,
} = {}) {
  const root = baseUrl.replace(/\/$/, '');
  // `detail` is an OpenAI-only option; other compatible providers (Gemini) may reject it.
  const openai = /(^|\.)openai\.com(\/|$)/.test(root.replace(/^https?:\/\//, ''));
  return {
    async inspect({ imageBase64, mimeType }) {
      if (!apiKey) {
        throw new DomainError(
          'AI_NOT_CONFIGURED',
          'La comprobación de la foto no está configurada todavía.',
          false,
        );
      }
      let response;
      try {
        response = await fetcher(root + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
          body: JSON.stringify({
            model,
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: BODY_CHECK_SYSTEM },
              {
                role: 'user',
                content: [
                  { type: 'text', text: BODY_CHECK_PROMPT },
                  {
                    type: 'image_url',
                    image_url: {
                      url: 'data:' + mimeType + ';base64,' + imageBase64,
                      ...(openai ? { detail: 'low' } : {}),
                    },
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(30000),
        });
      } catch (error) {
        log('request to the vision provider failed:', error?.message);
        throw new DomainError('AI_UNAVAILABLE', 'La comprobación está tardando demasiado.', true);
      }
      if (!response.ok) {
        log(
          'vision provider answered ' + response.status + ':',
          await response.text().catch(() => ''),
        );
        throw new DomainError(
          'AI_UNAVAILABLE',
          'No hemos podido comprobar la foto. Inténtalo de nuevo.',
          response.status >= 429,
        );
      }
      const body = await response.json().catch(() => null);
      const verdict = extractJson(body?.choices?.[0]?.message?.content);
      console.info('check-body-photo: model verdict', JSON.stringify(verdict));
      return verdict;
    },
  };
}
