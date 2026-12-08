import 'dotenv/config';
import app from './app.js';

const apiKey = process.env.GROQ_API_KEY;

if (!apiKey || apiKey === 'PASTE_YOUR_KEY_HERE') {
  console.error(
    'GROQ_API_KEY is missing or still set to PASTE_YOUR_KEY_HERE. Set it in server/.env before starting the server.',
  );
  process.exit(1);
}

const port = Number(process.env.PORT) || 5000;

if (!process.env.VERCEL && !process.env.NETLIFY) {
  app.listen(port, () => {
    console.log(`EasyLegal API listening on port ${port}`);
  });
}

export default app;
