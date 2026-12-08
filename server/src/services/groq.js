import Groq from 'groq-sdk';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const serverDirectory =
  path.basename(process.cwd()) === 'server'
    ? process.cwd()
    : path.resolve(process.cwd(), 'server');
const logDirectory =
  process.env.NETLIFY === 'true' ? null : path.resolve(serverDirectory, 'logs');
const logFile = logDirectory ? path.join(logDirectory, 'llm.log') : null;
const maxAttempts = 3;
const parseRetries = 1;
let groqClient;

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey === 'PASTE_YOUR_KEY_HERE') {
    const error = new Error(
      'Groq is not configured on the server. Set GROQ_API_KEY in Netlify environment variables and redeploy.',
    );
    error.statusCode = 503;
    throw error;
  }

  groqClient ??= new Groq({ apiKey });
  return groqClient;
}

function isRetryable(error) {
  const status = error.status ?? error.statusCode;
  return status === 429 || (status >= 500 && status < 600);
}

function addUsage(total, usage) {
  if (!usage) return total;

  return {
    prompt_tokens: (total?.prompt_tokens ?? 0) + (usage.prompt_tokens ?? 0),
    completion_tokens:
      (total?.completion_tokens ?? 0) + (usage.completion_tokens ?? 0),
    total_tokens: (total?.total_tokens ?? 0) + (usage.total_tokens ?? 0),
  };
}

async function writeCallLog(entry) {
  if (process.env.NETLIFY === 'true') {
    console.info('[llm]', JSON.stringify(entry));
    return;
  }
  await mkdir(logDirectory, { recursive: true });
  await appendFile(logFile, `${JSON.stringify(entry)}\n`, 'utf8');
}

export async function callLLM({
  system,
  user,
  history = [],
  model = process.env.GROQ_MODEL_MAIN,
  json = false,
  temperature = 0.2,
  maxTokens = 2048,
  operation,
}) {
  if (!model) {
    const error = new Error(
      'A model is required; set GROQ_MODEL_MAIN or pass model.',
    );
    error.statusCode = 503;
    throw error;
  }

  const client = getGroqClient();
  const startedAt = Date.now();
  let usage;
  let response;

  for (
    let parseAttempt = 0;
    parseAttempt <= (json ? parseRetries : 0);
    parseAttempt += 1
  ) {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const requestStartedAt = Date.now();
      let requestError;
      response = undefined;

      try {
        response = await client.chat.completions.create({
          model,
          messages: [
            { role: 'system', content: system },
            ...history.map(({ role, content }) => ({ role, content })),
            { role: 'user', content: user },
          ],
          temperature,
          max_tokens: maxTokens,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        });
        usage = addUsage(usage, response.usage);
      } catch (error) {
        requestError = error;
      }

      await writeCallLog({
        timestamp: new Date().toISOString(),
        model: response?.model ?? model,
        tokens: response?.usage ?? null,
        latencyMs: Date.now() - requestStartedAt,
        attempt,
        ...(operation ? { operation } : {}),
        ...(requestError
          ? { status: requestError.status ?? requestError.statusCode ?? null }
          : {}),
      });

      if (requestError) {
        if (!isRetryable(requestError) || attempt === maxAttempts) {
          throw requestError;
        }
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
      } else {
        break;
      }
    }

    const text = response.choices?.[0]?.message?.content ?? '';
    if (!json) {
      return {
        text,
        usage: usage ?? response.usage ?? null,
        model: response.model ?? model,
        latencyMs: Date.now() - startedAt,
      };
    }

    try {
      return {
        data: JSON.parse(text),
        usage: usage ?? response.usage ?? null,
        model: response.model ?? model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      if (parseAttempt === parseRetries) {
        error.message = `Groq returned invalid JSON after ${parseRetries} retry: ${error.message}`;
        throw error;
      }
    }
  }
}
