import { useRef, useState } from 'react';
import {
  analyzeRisks,
  askQuestion as requestAnswer,
  classifyDocument,
  getApiError,
  getOriginalDocument,
  suggestQuestions as requestSuggestions,
  summarizeDocument,
  uploadFile,
  uploadImages,
  uploadText,
} from '../api.js';

const taskRequests = {
  classification: classifyDocument,
  summary: summarizeDocument,
  risks: analyzeRisks,
};

const idleTasks = {
  classification: 'idle',
  summary: 'idle',
  risks: 'idle',
};

function analysisResult(task, data) {
  if (task === 'risks') {
    return {
      risks: data.risks,
      overallRisk: {
        score: data.overall_risk_score,
        label: data.overall_risk_label,
      },
      verification: data.verification,
    };
  }
  return { [task]: data };
}

export function useAnalysis(notify) {
  const [status, setStatus] = useState('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [document, setDocument] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analysisTasks, setAnalysisTasks] = useState(idleTasks);
  const [analysisErrors, setAnalysisErrors] = useState({});
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsStatus, setSuggestionsStatus] = useState('idle');
  const [suggestionsError, setSuggestionsError] = useState('');
  const [error, setError] = useState('');
  const sourceRef = useRef(null);
  const documentIdRef = useRef(null);

  async function runAnalysis(documentId, taskNames = Object.keys(taskRequests)) {
    if (documentIdRef.current !== documentId) return;
    setStatus('analyzing');
    setAnalysisErrors((current) => {
      const next = { ...current };
      taskNames.forEach((task) => delete next[task]);
      return next;
    });
    setAnalysisTasks((current) => {
      const next = { ...current };
      taskNames.forEach((task) => {
        next[task] = 'running';
      });
      return next;
    });

    const outcomes = await Promise.all(
      taskNames.map(async (task) => {
        try {
          const response = await taskRequests[task](documentId);
          if (documentIdRef.current !== documentId) return null;
          setAnalysis((current) => ({
            ...current,
            ...analysisResult(task, response.data),
          }));
          setAnalysisTasks((current) => ({ ...current, [task]: 'done' }));
          return true;
        } catch (requestError) {
          if (documentIdRef.current !== documentId) return null;
          const message = getApiError(requestError);
          setAnalysisErrors((current) => ({ ...current, [task]: message }));
          setAnalysisTasks((current) => ({ ...current, [task]: 'error' }));
          notify?.(message);
          return false;
        }
      }),
    );

    if (documentIdRef.current === documentId) {
      const failed =
        outcomes.some((outcome) => outcome === false) ||
        Object.keys(taskRequests).some(
          (task) => !taskNames.includes(task) && analysisTasks[task] === 'error',
        );
      setStatus((current) =>
        current === 'analyzing' ? (failed ? 'error' : 'success') : current,
      );
    }
  }

  async function loadOriginalDocument(documentId) {
    try {
      const response = await getOriginalDocument(documentId);
      if (documentIdRef.current !== documentId) return;
      setDocument((current) =>
        current?.documentId === documentId
          ? {
              ...current,
              originalText: response.data.text,
              originalTextLoading: false,
            }
          : current,
      );
    } catch (requestError) {
      if (documentIdRef.current !== documentId) return;
      const message = getApiError(requestError);
      setDocument((current) =>
        current?.documentId === documentId
          ? { ...current, originalTextLoading: false, originalTextError: message }
          : current,
      );
    }
  }

  async function loadSuggestions(documentId) {
    setSuggestionsStatus('loading');
    setSuggestionsError('');
    try {
      const response = await requestSuggestions(documentId);
      if (documentIdRef.current !== documentId) return;
      setSuggestions(response.data.questions);
      setSuggestionsStatus('done');
    } catch (requestError) {
      if (documentIdRef.current !== documentId) return;
      setSuggestionsError(getApiError(requestError));
      setSuggestionsStatus('error');
    }
  }

  async function uploadAndAnalyze(source) {
    sourceRef.current = source;
    documentIdRef.current = null;
    setDocument(null);
    setAnalysis(null);
    setAnalysisTasks({ ...idleTasks, classification: 'pending', summary: 'pending', risks: 'pending' });
    setAnalysisErrors({});
    setSuggestions([]);
    setSuggestionsStatus('idle');
    setSuggestionsError('');
    setError('');
    setUploadProgress(0);
    setStatus('uploading');

    try {
      const response =
        source.type === 'file'
          ? await uploadFile(source.file, source.maskPersonalDetails, setUploadProgress)
          : source.type === 'images'
            ? await uploadImages(
                source.files,
                source.maskPersonalDetails,
                setUploadProgress,
              )
            : await uploadText(
                source.text,
                source.filename,
                source.maskPersonalDetails,
                setUploadProgress,
              );
      const uploadedDocument = {
        ...response.data,
        originalImages: source.type === 'images' ? source.files : [],
        originalTextLoading: true,
      };
      const documentId = uploadedDocument.documentId;
      documentIdRef.current = documentId;
      setDocument(uploadedDocument);
      setUploadProgress(100);
      setStatus('analyzing');
      setAnalysis({
        classification: null,
        summary: null,
        risks: null,
        overallRisk: null,
        verification: null,
      });
      setAnalysisTasks({
        classification: 'pending',
        summary: 'pending',
        risks: 'pending',
      });
      loadOriginalDocument(documentId).catch((err) =>
        console.error('loadOriginalDocument failed:', err.message),
      );
      loadSuggestions(documentId).catch((err) =>
        console.error('loadSuggestions failed:', err.message),
      );
      runAnalysis(documentId).catch((err) =>
        console.error('runAnalysis failed:', err.message),
      );
    } catch (requestError) {
      const message = getApiError(requestError);
      setStatus('error');
      setError(message);
      notify?.(message);
    }
  }

  function startFile(file, maskPersonalDetails = true) {
    void uploadAndAnalyze({ type: 'file', file, maskPersonalDetails });
  }

  function startImages(files, maskPersonalDetails = true) {
    void uploadAndAnalyze({ type: 'images', files, maskPersonalDetails });
  }

  function startText(text, filename, maskPersonalDetails = true) {
    void uploadAndAnalyze({ type: 'text', text, filename, maskPersonalDetails });
  }

  function retry() {
    const documentId = documentIdRef.current;
    if (documentId) {
      const failedTasks = Object.keys(taskRequests).filter(
        (task) => analysisTasks[task] === 'error',
      );
      void runAnalysis(documentId, failedTasks.length ? failedTasks : undefined);
    } else if (sourceRef.current) {
      void uploadAndAnalyze(sourceRef.current);
    }
  }

  function retryTask(task) {
    if (documentIdRef.current && taskRequests[task]) {
      void runAnalysis(documentIdRef.current, [task]);
    }
  }

  async function ask(question, history) {
    const documentId = documentIdRef.current;
    if (!documentId) throw new Error('Upload a document before asking questions.');
    try {
      const response = await requestAnswer(
        documentId,
        question,
        history.slice(-12),
      );
      return response.data;
    } catch (requestError) {
      throw new Error(getApiError(requestError));
    }
  }

  function reset() {
    documentIdRef.current = null;
    sourceRef.current = null;
    setStatus('idle');
    setUploadProgress(0);
    setDocument(null);
    setAnalysis(null);
    setAnalysisTasks(idleTasks);
    setAnalysisErrors({});
    setSuggestions([]);
    setSuggestionsStatus('idle');
    setSuggestionsError('');
    setError('');
  }

  return {
    status,
    uploadProgress,
    document,
    analysis,
    analysisTasks,
    analysisErrors,
    suggestions,
    suggestionsStatus,
    suggestionsError,
    error,
    startFile,
    startImages,
    startText,
    retry,
    retryTask,
    ask,
    reset,
  };
}
