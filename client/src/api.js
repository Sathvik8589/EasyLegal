import axios from 'axios';
import { compressImage } from './utils/compressImage.js';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/',
  headers: { Accept: 'application/json' },
});

export function uploadFile(file, maskPersonalDetails, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('maskPersonalDetails', String(maskPersonalDetails));
  return client.post('/api/upload', formData, {
    onUploadProgress: (event) => {
      if (event.total) onUploadProgress?.(Math.round((event.loaded * 100) / event.total));
    },
  });
}

export async function uploadImages(files, maskPersonalDetails, onUploadProgress) {
  const compressedFiles = [];
  for (const file of files) {
    compressedFiles.push(await compressImage(file));
  }
  const formData = new FormData();
  for (const file of compressedFiles) {
    formData.append('files', file);
  }
  formData.append('maskPersonalDetails', String(maskPersonalDetails));
  return client.post('/api/upload', formData, {
    onUploadProgress: (event) => {
      if (event.total) onUploadProgress?.(Math.round((event.loaded * 100) / event.total));
    },
  });
}

export function uploadText(text, filename, maskPersonalDetails, onUploadProgress) {
  return client.post(
    '/api/upload-text',
    { text, filename, maskPersonalDetails },
    {
      onUploadProgress: (event) => {
        if (event.total) onUploadProgress?.(Math.round((event.loaded * 100) / event.total));
      },
    },
  );
}

export function analyzeDocument(documentId) {
  return client.post(`/api/analyze/${encodeURIComponent(documentId)}`);
}

export function getOriginalDocument(documentId) {
  return client.get(`/api/documents/${encodeURIComponent(documentId)}`);
}

export function classifyDocument(documentId) {
  return client.post(`/api/classify/${encodeURIComponent(documentId)}`);
}

export function summarizeDocument(documentId) {
  return client.post(`/api/summarize/${encodeURIComponent(documentId)}`);
}

export function analyzeRisks(documentId) {
  return client.post(`/api/risks/${encodeURIComponent(documentId)}`);
}

export function suggestQuestions(documentId) {
  return client.post(`/api/suggest-questions/${encodeURIComponent(documentId)}`);
}

export function askQuestion(documentId, question, history) {
  return client.post(`/api/ask/${encodeURIComponent(documentId)}`, {
    question,
    history,
  });
}

export function translateDocument(documentId, language) {
  return client.post(`/api/translate/${encodeURIComponent(documentId)}`, { language });
}

export function getApiError(error) {
  return (
    error.response?.data?.error ||
    error.message ||
    'Something went wrong. Please try again.'
  );
}
