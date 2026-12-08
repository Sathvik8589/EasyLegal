import { useEffect, useMemo, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  FileText,
  ImagePlus,
  LoaderCircle,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

const accept = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};
const supportedImageExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const supportedDocumentExtensions = new Set(['.pdf', '.docx', '.txt']);
const maxDocumentMb = Number(import.meta.env.VITE_MAX_FILE_MB ?? '10');
const maxDocumentBytes = maxDocumentMb * 1024 * 1024;

function extensionOf(file) {
  return file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UploadCard({
  status,
  uploadProgress,
  document,
  error,
  onFile,
  onImages,
  onText,
  onRetry,
  onNotify,
  privacyAcknowledged,
  privacyStorageAvailable,
  onAcknowledgePrivacy,
  maskPersonalDetails,
  onMaskPersonalDetailsChange,
}) {
  const [tab, setTab] = useState('file');
  const [file, setFile] = useState(null);
  const [pages, setPages] = useState([]);
  const [text, setText] = useState('');
  const [filename, setFilename] = useState('pasted-text.txt');
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');
  const cameraInputRef = useRef(null);
  const draggedPageIdRef = useRef(null);
  const isBusy = status === 'uploading' || status === 'analyzing';

  const previewPages = useMemo(
    () =>
      pages.map((page) => ({
        ...page,
        preview: URL.createObjectURL(page.file),
      })),
    [pages],
  );

  useEffect(
    () => () => previewPages.forEach(({ preview }) => URL.revokeObjectURL(preview)),
    [previewPages],
  );

  function handleFiles(selectedFiles, rejectedFiles = []) {
    if (rejectedFiles.length) {
      onNotify('Choose a PDF, DOCX, TXT, JPG, PNG, or WEBP file.');
    }

    const supportedFiles = selectedFiles.filter((selectedFile) => {
      const extension = extensionOf(selectedFile);
      return (
        supportedImageExtensions.has(extension) ||
        supportedDocumentExtensions.has(extension)
      );
    });
    if (supportedFiles.length !== selectedFiles.length) {
      onNotify('Choose JPG, PNG, or WEBP images, or a PDF, DOCX, or TXT document.');
    }
    if (!supportedFiles.length) return;

    const imageFiles = supportedFiles.filter((selectedFile) =>
      supportedImageExtensions.has(extensionOf(selectedFile)),
    );
    const documentFiles = supportedFiles.filter((selectedFile) =>
      supportedDocumentExtensions.has(extensionOf(selectedFile)),
    );

    if (imageFiles.length && documentFiles.length) {
      onNotify('Upload either one document or a set of page images at a time.');
      return;
    }

    if (documentFiles.length) {
      if (pages.length) {
        onNotify('Remove the selected page images before choosing a document.');
        return;
      }
      if (documentFiles.length > 1) {
        onNotify('Choose one PDF, DOCX, or TXT document at a time.');
        return;
      }
      if (documentFiles[0].size > maxDocumentBytes) {
        onNotify(`Documents must be ${maxDocumentMb} MB or smaller.`);
        return;
      }
      setFile(documentFiles[0]);
      return;
    }

    if (file) {
      onNotify('Remove the selected document before choosing page images.');
      return;
    }
    setPages((current) => [
      ...current,
      ...imageFiles.map((imageFile) => ({
        id: crypto.randomUUID(),
        file: imageFile,
      })),
    ]);
  }

  const { getInputProps, getRootProps, isDragActive, open } = useDropzone({
    accept,
    multiple: true,
    noClick: true,
    noKeyboard: true,
    disabled: isBusy,
    onDrop: handleFiles,
  });

  function movePage(sourceId, targetId) {
    if (!sourceId || sourceId === targetId) return;
    const sourceIndex = pages.findIndex((page) => page.id === sourceId);
    if (sourceIndex < 0 || !pages.some((page) => page.id === targetId)) return;
    const next = [...pages];
    const [movedPage] = next.splice(sourceIndex, 1);
    const adjustedTarget = next.findIndex((page) => page.id === targetId);
    next.splice(adjustedTarget, 0, movedPage);
    setPages(next);
    setReorderAnnouncement(`Moved ${movedPage.file.name} to page ${adjustedTarget + 1}.`);
  }

  function movePageBy(pageId, offset) {
    const index = pages.findIndex((page) => page.id === pageId);
    const targetIndex = index + offset;
    if (index < 0 || targetIndex < 0 || targetIndex >= pages.length) return;
    const next = [...pages];
    const [page] = next.splice(index, 1);
    next.splice(targetIndex, 0, page);
    setPages(next);
    setReorderAnnouncement(`Moved ${page.file.name} to page ${targetIndex + 1}.`);
  }

  function submit() {
    if (!privacyAcknowledged) {
      onNotify('Please acknowledge the privacy notice before uploading.');
      return;
    }
    if (tab === 'paste') {
      if (!text.trim()) {
        onNotify('Paste some document text to continue.');
        return;
      }
      onText(text, filename.trim() || 'pasted-text.txt', maskPersonalDetails);
    } else if (file) {
      onFile(file, maskPersonalDetails);
    } else if (pages.length) {
      onImages(
        pages.map(({ file: pageFile }) => pageFile),
        maskPersonalDetails,
      );
    } else {
      onNotify('Choose a document, add page images, or paste text to continue.');
    }
  }

  function handleCameraCapture(event) {
    handleFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_70px_-45px_rgba(15,23,42,0.3)]">
      <div className="border-b border-slate-100 px-5 py-5 sm:px-8 sm:py-7">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-800">
            <FileText aria-hidden="true" size={23} />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
              Start with a document
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Make sense of the fine print
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
              Upload a legal document or paste its text. EasyLegal will explain the key
              points in plain language.
            </p>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-8">
        {!privacyAcknowledged && (
          <div
            aria-labelledby="privacy-notice-title"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
            role="group"
          >
            <p className="text-sm font-bold" id="privacy-notice-title">
              Before you upload
            </p>
            <p className="mt-1 text-xs leading-5">
              Photos of documents may contain personal details such as names, Aadhaar or
              phone numbers. Hide sensitive information you don&apos;t want processed.
            </p>
            <label className="mt-3 inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                checked={false}
                className="h-4 w-4 rounded border-amber-400 text-teal-700 focus:ring-teal-600"
                onChange={onAcknowledgePrivacy}
                type="checkbox"
              />
              I understand
            </label>
          </div>
        )}
        {privacyAcknowledged && !privacyStorageAvailable && (
          <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950" role="status">
            Your browser blocked session storage, so this acknowledgment will not persist
            after you reload or close this page.
          </p>
        )}

        <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm font-semibold text-slate-800">
            <input
              checked={maskPersonalDetails}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              disabled={isBusy}
              onChange={(event) => onMaskPersonalDetailsChange(event.target.checked)}
              type="checkbox"
            />
            <span>Mask personal details before AI analysis</span>
          </label>
          <p className="ml-[26px] mt-1 text-xs leading-5 text-slate-600">
            When on, Aadhaar numbers, PAN, phone numbers and emails are masked in document
            text sent for analysis. Images are sent to the OCR service as uploaded.
          </p>
        </div>

        <div className="mb-5 flex flex-wrap gap-2" aria-label="Document input type">
          <button
            aria-pressed={tab === 'file'}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 ${
              tab === 'file'
                ? 'bg-teal-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setTab('file')}
            type="button"
          >
            <Upload aria-hidden="true" size={16} />
            Upload document
          </button>
          <button
            aria-pressed={tab === 'paste'}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 ${
              tab === 'paste'
                ? 'bg-teal-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setTab('paste')}
            type="button"
          >
            <ClipboardPaste aria-hidden="true" size={16} />
            Paste text
          </button>
        </div>

        {tab === 'file' ? (
          <>
            <div
              {...getRootProps({
                'aria-describedby': 'upload-hint',
                'aria-label': 'Document and page image drop zone',
                role: 'region',
              })}
              className={`rounded-2xl border-2 border-dashed px-5 py-8 text-center transition sm:px-8 ${
                isDragActive
                  ? 'border-teal-500 bg-teal-50'
                  : 'border-slate-300 bg-slate-50/70 hover:border-teal-400 hover:bg-teal-50/40'
              } ${isBusy ? 'pointer-events-none opacity-70' : ''}`}
            >
              <input
                {...getInputProps({
                  'aria-label': 'Choose PDF, DOCX, TXT, JPG, PNG, or WEBP files',
                })}
              />
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-teal-700 shadow-sm ring-1 ring-slate-200">
                {isDragActive ? (
                  <ImagePlus aria-hidden="true" size={24} />
                ) : (
                  <Upload aria-hidden="true" size={24} />
                )}
              </span>
              <p className="mt-4 text-sm font-semibold text-slate-800">
                {isDragActive
                  ? 'Drop your document or page images here'
                  : 'Drag and drop your document or page images'}
              </p>
              <p id="upload-hint" className="mt-1 text-xs text-slate-500">
                PDF, DOCX, TXT, JPG, PNG, or WEBP
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-600 hover:text-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={isBusy}
                  onClick={open}
                  type="button"
                >
                  Browse files
                </button>
                <button
                  className="min-h-10 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 transition hover:bg-teal-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50 sm:hidden"
                  disabled={isBusy}
                  onClick={() => cameraInputRef.current?.click()}
                  type="button"
                >
                  <ImagePlus aria-hidden="true" className="mr-2 inline" size={16} />
                  Take a photo
                </button>
                <input
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={handleCameraCapture}
                  ref={cameraInputRef}
                  tabIndex={-1}
                  type="file"
                />
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-slate-500">
              Your document is stored temporarily for processing and automatically deleted within 1 hour.
            </p>
          </>
        ) : (
          <div>
            <label
              className="mb-2 block text-sm font-semibold text-slate-700"
              htmlFor="document-name"
            >
              Document name
            </label>
            <input
              className="mb-4 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              id="document-name"
              maxLength={255}
              onChange={(event) => setFilename(event.target.value)}
              placeholder="pasted-text.txt"
              value={filename}
            />
            <label
              className="mb-2 block text-sm font-semibold text-slate-700"
              htmlFor="document-text"
            >
              Document text
            </label>
            <textarea
              className="min-h-52 w-full resize-y rounded-xl border border-slate-300 px-3.5 py-3 text-sm leading-6 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              id="document-text"
              maxLength={10 * 1024 * 1024}
              onChange={(event) => setText(event.target.value)}
              placeholder="Paste the text of your legal document here…"
              value={text}
            />
          </div>
        )}

        {file && tab === 'file' && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white text-teal-700 ring-1 ring-slate-200">
              <FileText aria-hidden="true" size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-800">
                {file.name}
              </span>
              <span className="text-xs text-slate-500">{formatBytes(file.size)}</span>
            </span>
            <button
              aria-label={`Remove ${file.name}`}
              className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
              disabled={isBusy}
              onClick={() => setFile(null)}
              type="button"
            >
              <X aria-hidden="true" size={17} />
            </button>
          </div>
        )}

        {previewPages.length > 0 && tab === 'file' && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold text-slate-600">
              {previewPages.length} page{previewPages.length === 1 ? '' : 's'} · drag to
              reorder
            </p>
            <ol className="space-y-2" aria-label="Selected document pages">
              {previewPages.map((page, index) => (
                <li
                  className="flex items-center gap-3 rounded-lg bg-white p-2.5"
                  draggable={!isBusy}
                  key={page.id}
                  onDragEnd={() => {
                    draggedPageIdRef.current = null;
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragStart={(event) => {
                    draggedPageIdRef.current = page.id;
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', page.id);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    movePage(
                      draggedPageIdRef.current || event.dataTransfer.getData('text/plain'),
                      page.id,
                    );
                    draggedPageIdRef.current = null;
                  }}
                >
                  <img
                    alt={`Preview of page ${index + 1}`}
                    className="h-16 w-12 shrink-0 rounded border border-slate-200 object-cover"
                    src={page.preview}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-teal-800">
                      Page {index + 1}
                    </span>
                    <span className="block truncate text-sm font-semibold text-slate-800">
                      {page.file.name}
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatBytes(page.file.size)}
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      aria-label={`Move page ${index + 1} up`}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-40"
                      disabled={isBusy || index === 0}
                      onClick={() => movePageBy(page.id, -1)}
                      type="button"
                    >
                      <ArrowUp aria-hidden="true" size={16} />
                    </button>
                    <button
                      aria-label={`Move page ${index + 1} down`}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-40"
                      disabled={isBusy || index === previewPages.length - 1}
                      onClick={() => movePageBy(page.id, 1)}
                      type="button"
                    >
                      <ArrowDown aria-hidden="true" size={16} />
                    </button>
                    <button
                      aria-label={`Remove page ${index + 1}, ${page.file.name}`}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
                      disabled={isBusy}
                      onClick={() =>
                        setPages((current) => current.filter(({ id }) => id !== page.id))
                      }
                      type="button"
                    >
                      <X aria-hidden="true" size={17} />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-slate-500">
              Add more page images by dropping or browsing again. Use the arrow buttons to
              reorder pages with a keyboard. Images are compressed in your browser before
              upload.
            </p>
            <p className="sr-only" aria-live="polite" role="status">
              {reorderAnnouncement}
            </p>
          </div>
        )}

        {document?.warnings?.length > 0 && (
          <ul
            aria-label="Upload processing warnings"
            className="mt-4 space-y-2"
            role="status"
          >
            {document.warnings.map((warning) => (
              <li
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950"
                key={warning}
              >
                {warning}
              </li>
            ))}
          </ul>
        )}

        {status === 'uploading' && (
          <div className="mt-4" aria-live="polite">
            <div className="mb-1.5 flex justify-between text-xs font-medium text-slate-600">
              <span>Uploading document</span>
              <span>{uploadProgress}%</span>
            </div>
            <div
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={uploadProgress}
              className="h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
            >
              <div
                className="h-full rounded-full bg-teal-600 transition-[width] duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div
            className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            <span>{error}</span>
            <button
              className="shrink-0 font-semibold underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-700"
              onClick={onRetry}
              type="button"
            >
              Retry
            </button>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isBusy || !privacyAcknowledged}
            onClick={submit}
            type="button"
          >
            {isBusy ? (
              <>
                <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                {status === 'uploading' ? 'Uploading…' : 'Analyzing…'}
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" size={17} />
                Analyze document
              </>
            )}
          </button>
          {!privacyAcknowledged && (
            <p className="text-xs text-amber-900" role="status">
              Acknowledge the privacy notice to continue.
            </p>
          )}
          {document && status === 'error' && (
            <p className="text-xs text-slate-500">
              Uploaded: {document.filename}. Retry will run the analysis again.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
