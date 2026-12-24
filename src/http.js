// -----------------------------------------------------------------------------
// The one function that talks to the network: an HTTP(S) request to the I Hate
// Money server, on fetch, with an overall deadline and a body size limit. No
// redirect is followed: the credentials go to the address typed, nowhere else.
//
// A failure tells whether the request may have reached the server
// (`maybeSent`): a name that does not resolve or a refused connection never
// left the container, a timeout or a connection cut halfway may have. The
// scene action that adds an expense never retries a request that may have
// been sent (src/actions.js).
//
// The client takes this function as a parameter: the tests replace it with an
// in-memory I Hate Money (test/helpers/world.js).
// -----------------------------------------------------------------------------

// A project of several thousand bills stays well under it.
const MAX_BODY_BYTES = 8 * 1024 * 1024;

// Failures that happen before a single byte of the request is sent.
const NOT_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH']);

export class NetworkError extends Error {
  constructor(message, { code, maybeSent }) {
    super(message);
    this.name = 'NetworkError';
    this.code = code;
    this.maybeSent = maybeSent;
  }
}

/**
 * @param {string} url absolute URL
 * @param {object} [options]
 * @param {string} [options.method]
 * @param {Record<string, string>} [options.headers]
 * @param {string} [options.body]
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ status: number, body: string }>}
 */
export async function httpRequest(
  url,
  { method = 'GET', headers = {}, body, timeoutMs = 20_000 } = {},
) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { accept: 'application/json', ...headers },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    // A redirect (http to https, a login page) is refused before it is followed.
    const redirected = /redirect/i.test(String(err.cause?.message ?? ''));
    const code = redirected
      ? 'EREDIRECT'
      : (err.cause?.code ?? (err.name === 'TimeoutError' ? 'ETIMEDOUT' : err.code));
    throw new NetworkError(
      code === 'ETIMEDOUT'
        ? `Timed out after ${timeoutMs} ms`
        : redirected
          ? 'The server answered with a redirect'
          : `Network error (${code ?? 'unknown'})`,
      { code, maybeSent: !redirected && !NOT_SENT.has(code) },
    );
  }
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) {
    await response.body?.cancel().catch(() => {});
    throw new NetworkError('Response too large', { code: 'ETOOBIG', maybeSent: true });
  }
  let text;
  try {
    text = await response.text();
  } catch (err) {
    throw new NetworkError(`Answer cut (${err.cause?.code ?? err.name})`, {
      code: 'ECUT',
      maybeSent: true,
    });
  }
  if (text.length > MAX_BODY_BYTES) {
    throw new NetworkError('Response too large', { code: 'ETOOBIG', maybeSent: true });
  }
  return { status: response.status, body: text };
}
