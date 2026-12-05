// Talking to an AI provider: where its endpoint may point, how its reply is read, and when a
// reply is abandoned. These lived in the server's start function, so nothing could test that a
// stalled provider eventually gives up instead of holding the socket.

import https from 'https';
import net from 'net';
import { assertPublicHttpUrl, guardedLookup } from './ssrf';

export interface ProviderRequestConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function providerEndpoint(baseUrl: string, route: string): string {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Provider base URL must be an HTTPS URL without credentials, query parameters, or a fragment.');
  }
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${route}`;
  return url.toString();
}

export async function requestProviderJson(
  method: 'GET' | 'POST',
  targetUrl: string,
  headers: Record<string, string>,
  body?: unknown,
  timeoutMs = 30000,
  signal?: AbortSignal,
): Promise<any> {
  const url = await assertPublicHttpUrl(targetUrl);
  if (url.protocol !== 'https:') throw new Error('AI provider endpoints must use HTTPS.');

  return new Promise((resolve, reject) => {
    const req = https.request({
      protocol: url.protocol,
      hostname: url.hostname.replace(/^\[|\]$/g, ''),
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method,
      lookup: guardedLookup as unknown as net.LookupFunction,
      headers: method === 'POST' ? { 'Content-Type': 'application/json', ...headers } : headers,
    }, (res) => {
      const status = res.statusCode || 0;
      let text = '';
      let size = 0;
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => {
        size += Buffer.byteLength(chunk);
        if (size > 2 * 1024 * 1024) {
          res.destroy(new Error('AI provider response exceeded the 2 MB limit.'));
          return;
        }
        text += chunk;
      });
      res.on('end', () => {
        if (status < 200 || status >= 300) {
          reject(new Error(`AI provider error: ${status} ${text.slice(0, 1000)}`));
          return;
        }
        try {
          resolve(JSON.parse(text));
        } catch {
          reject(new Error('AI provider returned invalid JSON.'));
        }
      });
      res.on('error', reject);
    });

    req.setTimeout(timeoutMs, () => req.destroy(new Error('AI provider request timed out.')));
    req.on('error', reject);
    const abortRequest = () => req.destroy(new Error('AI provider request aborted.'));
    const removeAbortListener = () => signal?.removeEventListener('abort', abortRequest);
    req.once('close', removeAbortListener);
    if (signal?.aborted) {
      abortRequest();
      return;
    }
    signal?.addEventListener('abort', abortRequest, { once: true });
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

export const postProviderJson = (
  targetUrl: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs?: number,
  signal?: AbortSignal,
) => requestProviderJson('POST', targetUrl, headers, body, timeoutMs, signal);

export const getProviderJson = (targetUrl: string, headers: Record<string, string>) =>
  requestProviderJson('GET', targetUrl, headers);

// A search the reader's own key paid for came back as an error. The screen must not answer that
// with "add a key": the key is there, and the provider refused it or the account behind it cannot
// pay. These are the words for each case, so a bad key never looks like a missing one.
function providerErrorStatus(error: unknown): number {
  const direct = Number((error as any)?.status ?? (error as any)?.code);
  if (Number.isFinite(direct) && direct >= 400 && direct < 600) return direct;
  // Our own provider errors carry the status in their message: "AI provider error: 401 {...}".
  const message = error instanceof Error ? error.message : String(error ?? '');
  const match = message.match(/^AI provider error: (\d{3})/);
  return match ? Number(match[1]) : 0;
}

export function explainKeyFailure(provider: string, error: unknown): string {
  const status = providerErrorStatus(error);
  if (status === 401 || status === 403) {
    return `${provider} rejected the API key in Settings. Check that the key belongs to this provider and has not expired.`;
  }
  if (status === 402) {
    return `${provider} says the account behind the API key in Settings has no credit left.`;
  }
  if (status === 429) {
    return `${provider} is rate-limiting the API key in Settings, so this search was not run.`;
  }
  return `${provider} did not answer the search, so the API key in Settings was not used.`;
}

export function parseModelJson(text: string): any {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const array = candidate.match(/\[[\s\S]*\]/);
    const object = candidate.match(/\{[\s\S]*\}/);
    const recovered = array?.[0] || object?.[0];
    if (recovered) return JSON.parse(recovered);
    throw new Error('AI provider did not return valid JSON.');
  }
}

// The reply text of an OpenAI-style chat completion, whether the provider returns a
// plain string or an array of content parts.
export const readOpenAIChatText = (data: any): string => {
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((part: any) => typeof part?.text === 'string' ? part.text : '').join('')
      : '';
};

// Anthropic has no server-side timeout of its own here, and the request itself is a raw fetch:
// without a timer a stalled connection is held until the client gives up, on a route that has
// no budget of its own. Every other provider path already bounds its call this way.
const ANTHROPIC_REQUEST_TIMEOUT_MS = 60_000;

export interface AnthropicMessage {
  text: string;
  usage: { input?: number; cachedInput?: number; output?: number };
}

export async function postAnthropicMessage(
  apiKey: string,
  prompt: string,
  model: string,
  maxTokens: number,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<AnthropicMessage> {
  const doFetch = options.fetchImpl || fetch;
  const signal = AbortSignal.timeout(ANTHROPIC_REQUEST_TIMEOUT_MS);
  const resp = await doFetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }]
    }),
    signal,
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Anthropic API error: ${resp.status} ${errText}`);
  }
  const data = await resp.json();
  const text = data.content?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Anthropic returned no message content.');
  return {
    text,
    usage: {
      input: data?.usage?.input_tokens,
      cachedInput: data?.usage?.cache_read_input_tokens,
      output: data?.usage?.output_tokens,
    },
  };
}
