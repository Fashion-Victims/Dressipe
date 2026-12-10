import { AnalyzePinError, parseLookPieces } from '../../../src/contracts/lookbook/analyzePin.ts';
import { ANALYZE_PIN_SYSTEM, ANALYZE_PIN_USER } from './b-analyze-pin-prompt.mjs';

function extractJson(content) {
  if (typeof content !== 'string' || content.trim() === '') {
    throw new AnalyzePinError('INVALID_AI_RESPONSE', 'La respuesta de visión está vacía.', true);
  }
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AnalyzePinError(
      'INVALID_AI_RESPONSE',
      'La respuesta de visión no es JSON válido.',
      true,
    );
  }
}

export function createAnalyzePinProvider({
  apiKey,
  model = 'gpt-4o-mini',
  baseUrl = 'https://api.openai.com/v1',
  fetcher = fetch,
} = {}) {
  return {
    async analyze(request) {
      if (!apiKey) {
        throw new AnalyzePinError(
          'AI_NOT_CONFIGURED',
          'El análisis automático no está configurado todavía.',
        );
      }
      const imageUrl =
        'image' in request
          ? 'data:' + request.image.mimeType + ';base64,' + request.image.base64
          : request.url;
      let response;
      try {
        response = await fetcher(baseUrl.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_tokens: 1200,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: ANALYZE_PIN_SYSTEM },
              {
                role: 'user',
                content: [
                  { type: 'text', text: ANALYZE_PIN_USER },
                  { type: 'image_url', image_url: { url: imageUrl } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(30000),
        });
      } catch {
        throw new AnalyzePinError('AI_UNAVAILABLE', 'El análisis está tardando demasiado.', true);
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new AnalyzePinError('AI_NOT_CONFIGURED', 'El servicio de visión rechazó la clave.');
        }
        throw new AnalyzePinError(
          response.status === 429 ? 'AI_BUSY' : 'AI_UNAVAILABLE',
          'No hemos podido analizar la imagen. Inténtalo de nuevo.',
          true,
        );
      }
      const body = await response.json().catch(() => null);
      const answer = extractJson(body?.choices?.[0]?.message?.content);
      if (!answer || !Array.isArray(answer.pieces)) {
        throw new AnalyzePinError(
          'INVALID_AI_RESPONSE',
          'No hemos podido identificar las prendas del look.',
          true,
        );
      }
      return parseLookPieces(answer.pieces);
    },
  };
}
