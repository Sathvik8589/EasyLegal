import { deleteExpiredDocuments } from '../../server/src/services/documentStore.js';

export const config = { schedule: '* * * * *' };

export default async function handler() {
  const deleted = await deleteExpiredDocuments();
  console.info(`[document-cleanup] deleted ${deleted} expired documents`);
  return new Response('Expired documents cleaned up.');
}
