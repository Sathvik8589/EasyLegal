import 'dotenv/config';
import { callLLM } from '../src/services/groq.js';

try {
  const result = await callLLM({
    system: 'You are a concise assistant.',
    user: 'Say hello',
    model: process.env.GROQ_MODEL_FAST || process.env.GROQ_MODEL_MAIN,
  });
  console.log(result);
} catch (error) {
  console.error('Groq test failed:', error.message);
  process.exitCode = 1;
}
