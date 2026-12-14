import { Buffer } from 'node:buffer';
import { AnalyzePinError, MAX_ANALYZE_PIN_BODY_BYTES } from '../../../src/contracts/lookbook/analyzePin.ts';

export async function readPinRequest(request) {
  if (!(request.headers.get('content-type') ?? '').split(';')[0].trim().match(/^application\/json$/i)) {
    throw new AnalyzePinError('INVALID_INPUT', 'Envía los datos en formato JSON.');
  }
  if (Number(request.headers.get('content-length')) > MAX_ANALYZE_PIN_BODY_BYTES) {
    throw new AnalyzePinError('IMAGE_TOO_LARGE', 'La imagen es demasiado grande.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new AnalyzePinError('INVALID_INPUT', 'Faltan datos para analizar el look.');
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ANALYZE_PIN_BODY_BYTES) {
        await reader.cancel();
        throw new AnalyzePinError('IMAGE_TOO_LARGE', 'La imagen es demasiado grande.');
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    if (error instanceof AnalyzePinError) throw error;
    throw new AnalyzePinError('INVALID_INPUT', 'Los datos enviados no son válidos.');
  } finally { reader.releaseLock(); }
}
