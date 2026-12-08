import 'dotenv/config';
import app from './app.js';

const apiKey = process.env.GROQ_API_KEY;

if (!apiKey || apiKey === 'PASTE_YOUR_KEY_HERE') {
  console.warn(
    'WARNING: GROQ_API_KEY is missing or still set to PASTE_YOUR_KEY_HERE. ' +
    'Set it in environment variables. Analysis endpoints will return 503 until configured.',
  );
}

const port = Number(process.env.PORT) || 5000;

if (!process.env.VERCEL && !process.env.NETLIFY) {
  app.listen(port, () => {
    console.log(`EasyLegal API listening on port ${port}`);
  });
}

export default app;
