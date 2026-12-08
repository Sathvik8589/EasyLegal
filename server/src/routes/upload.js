import { Router } from 'express';
import mammoth from 'mammoth';
import multer from 'multer';
import path from 'node:path';
import pdfParse from 'pdf-parse';
import { z } from 'zod';
import {
  maxImageBytes,
  maxUploadBytes,
  maxUploadImages,
} from '../config/uploads.js';
import { chunkText, cleanText, countWords } from '../services/documentProcessor.js';
import {
  deleteStoredDocument,
  getStoredDocument,
  storeDocument,
} from '../services/documentStore.js';
import { maskPII } from '../services/piiMasker.js';
import {
  checkImageDocumentText,
  transcribeImages,
} from '../services/imageProcessor.js';

const router = Router();
const supportedDocumentExtensions = ['.pdf', '.docx', '.txt'];
const supportedImageExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(maxUploadBytes, maxImageBytes),
    files: maxUploadImages + 1,
  },
  fileFilter(_request, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    const supportedExtensions =
      file.fieldname === 'files'
        ? supportedImageExtensions
        : supportedDocumentExtensions;
    if (!supportedExtensions.includes(extension)) {
      const error = new Error(
        file.fieldname === 'files'
          ? 'Only JPG, JPEG, PNG, and WEBP images are supported in the "files" field.'
          : 'Only PDF, DOCX, and TXT files are supported.',
      );
      error.statusCode = 415;
      callback(error);
      return;
    }
    callback(null, true);
  },
});

const uploadedFileSchema = z.object({
  originalname: z.string().trim().min(1).max(255),
  size: z.number().int().nonnegative(),
});

const pastedTextSchema = z
  .object({
    text: z.string().trim().min(1, 'Text is required.').max(maxUploadBytes),
    filename: z.string().trim().min(1).max(255).optional(),
    maskPersonalDetails: z.boolean().default(true),
  })
  .strict();
const documentIdSchema = z.string().uuid();
const multipartMaskSchema = z.enum(['true', 'false']).optional();

class UploadError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getSafeFilename(filename) {
  const safeFilename = path.basename(filename.replace(/\\/g, '/'));
  if (!safeFilename) throw new UploadError(400, 'A valid filename is required.');
  return safeFilename;
}

async function storeAndSummarize(
  filename,
  inputText,
  {
    sourceType,
    pageCount = null,
    warnings = [],
    ocrWarnings = [],
    maskPersonalDetails = true,
  },
) {
  const text = cleanText(inputText);
  if (!text) {
    throw new UploadError(422, 'No readable text could be extracted from this document.');
  }

  const chunks = chunkText(text);
  const maskedItemCount = maskPersonalDetails ? maskPII(text).count : 0;
  const documentId = await storeDocument({
    filename,
    text,
    chunks,
    maskPersonalDetails,
    maskedItemCount,
  });

  return {
    documentId,
    filename,
    charCount: text.length,
    wordCount: countWords(text),
    chunkCount: chunks.length,
    preview: text.slice(0, 500),
    sourceType,
    pageCount,
    warnings,
    ocrWarnings,
    maskPersonalDetails,
    maskedItemCount,
  };
}

async function extractFileText(file) {
  const extension = path.extname(file.originalname).toLowerCase();
  try {
    if (extension === '.pdf') {
      if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new UploadError(415, 'The file contents do not match the PDF extension.');
      }
      const result = await pdfParse(file.buffer);
      const text = cleanText(result.text ?? '');
      if (text.length < 100) {
        throw new UploadError(
          422,
          'This PDF seems to be a scanned document. OCR is not supported in this version.',
        );
      }
      return { text, pageCount: result.numpages ?? null };
    }

    if (extension === '.docx') {
      if (file.buffer.subarray(0, 4).toString('binary') !== 'PK\u0003\u0004') {
        throw new UploadError(415, 'The file contents do not match the DOCX extension.');
      }
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return { text: result.value, pageCount: null };
    }

    return {
      text: file.buffer.toString('utf8').replace(/^\uFEFF/, ''),
      pageCount: null,
    };
  } catch (error) {
    if (error instanceof UploadError) throw error;
    console.error('Document text extraction failed:', error.message);
    throw new UploadError(
      422,
      'Unable to extract text. Confirm the file is a valid PDF, DOCX, or TXT document.',
    );
  }
}

function asyncRoute(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

function validateFileSize(file, maximumBytes, message) {
  if (file.size > maximumBytes) throw new UploadError(413, message);
}

function getSourceType(filename) {
  return path.extname(filename).toLowerCase().slice(1);
}

router.post(
  '/upload',
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'files', maxCount: maxUploadImages },
  ]),
  asyncRoute(async (request, response) => {
    const maskValidation = multipartMaskSchema.safeParse(
      request.body?.maskPersonalDetails,
    );
    if (!maskValidation.success) {
      throw new UploadError(400, 'maskPersonalDetails must be true or false.');
    }
    const maskPersonalDetails = maskValidation.data !== 'false';

    const documentFiles = request.files?.file ?? [];
    const imageFiles = request.files?.files ?? [];
    if (documentFiles.length && imageFiles.length) {
      throw new UploadError(400, 'Upload either one document file or image pages, not both.');
    }

    if (imageFiles.length) {
      for (const file of imageFiles) {
        const validation = uploadedFileSchema.safeParse(file);
        if (!validation.success) throw validation.error;
      }

      const ocr = await transcribeImages(imageFiles);
      if (!ocr.text) {
        throw new UploadError(
          422,
          "We couldn't find readable text in this image. Please upload a clearer, well-lit photo.",
        );
      }

      const ocrWarnings = [...ocr.warnings];
      const warnings = [...ocrWarnings];
      const isLegalOrOfficial = await checkImageDocumentText(ocr.text, {
        maskPersonalDetails,
      });
      if (!isLegalOrOfficial) {
        warnings.push(
          'This image may not be a legal or official document. Analysis may be less reliable.',
        );
      }

      const firstFilename = getSafeFilename(imageFiles[0].originalname);
      const filename =
        imageFiles.length === 1
          ? firstFilename
          : `${firstFilename} (+${imageFiles.length - 1} pages)`.slice(0, 255);
      response
        .status(201)
        .json(
          await storeAndSummarize(filename, ocr.text, {
            sourceType: 'image',
            pageCount: ocr.pageCount,
            warnings,
            ocrWarnings,
            maskPersonalDetails,
          }),
        );
      return;
    }

    const file = documentFiles[0];
    if (!file) {
      throw new UploadError(
        400,
        'Provide a document in the "file" field or image pages in the "files" field.',
      );
    }

    const validation = uploadedFileSchema.safeParse(file);
    if (!validation.success) throw validation.error;
    validateFileSize(
      file,
      maxUploadBytes,
      `File exceeds the maximum size of ${maxUploadBytes / (1024 * 1024)} MB.`,
    );

    const filename = getSafeFilename(file.originalname);
    const extracted = await extractFileText(file);
    response
      .status(201)
      .json(
        await storeAndSummarize(filename, extracted.text, {
          sourceType: getSourceType(filename),
          pageCount: extracted.pageCount,
          warnings: [],
          maskPersonalDetails,
        }),
      );
  }),
);

router.get(
  '/documents/:documentId',
  asyncRoute(async (request, response) => {
    const validation = documentIdSchema.safeParse(request.params.documentId);
    if (!validation.success) {
      throw new UploadError(400, 'documentId must be a valid UUID.');
    }

    const document = await getStoredDocument(validation.data);
    if (!document || document.expiresAt <= Date.now()) {
      await deleteStoredDocument(validation.data);
      throw new UploadError(404, 'Document was not found or has expired.');
    }

    response.json({
      documentId: validation.data,
      filename: document.filename,
      text: document.text,
    });
  }),
);

router.post(
  '/upload-text',
  asyncRoute(async (request, response) => {
    const validation = pastedTextSchema.safeParse(request.body);
    if (!validation.success) throw validation.error;

    const filename = getSafeFilename(validation.data.filename ?? 'pasted-text.txt');
    response
      .status(201)
      .json(
        await storeAndSummarize(filename, validation.data.text, {
          sourceType: 'text',
          pageCount: null,
          warnings: [],
          maskPersonalDetails: validation.data.maskPersonalDetails,
        }),
      );
  }),
);

export default router;
