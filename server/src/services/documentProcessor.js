const pageNumberLine =
  /^(?:(?:page\s*|p\.\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?|[-–—]\s*\d+\s*[-–—])$/i;

export function cleanText(input) {
  const lines = input
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => !pageNumberLine.test(line));

  const lineCounts = new Map();
  for (const line of lines) {
    if (line && line.length <= 160) {
      const key = line.toLocaleLowerCase();
      lineCounts.set(key, (lineCounts.get(key) ?? 0) + 1);
    }
  }

  const seenLines = new Set();
  return lines
    .filter((line) => {
      if (!line || line.length > 160) return true;

      const key = line.toLocaleLowerCase();
      if (lineCounts.get(key) === 1) return true;
      if (seenLines.has(key)) return false;
      seenLines.add(key);
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function findLastBoundary(text, start, end, pattern) {
  let boundary;
  for (const match of text.slice(start, end).matchAll(pattern)) {
    boundary = start + match.index + match[0].length;
  }
  return boundary;
}

function findChunkEnd(text, start, target) {
  const minimum = start + Math.floor((target - start) * 0.6);
  const paragraph = text.lastIndexOf('\n\n', target - 1);
  if (paragraph >= minimum) return Math.min(target, paragraph + 2);

  const clause = findLastBoundary(
    text,
    minimum,
    target,
    /[;:!?\.](?:["'’”)\]}]*)\s+/gu,
  );
  if (clause) return clause;

  const line = text.lastIndexOf('\n', target - 1);
  return line >= minimum ? line + 1 : target;
}

function findOverlapStart(text, end, overlap) {
  if (overlap === 0) return end;

  const desired = end - overlap;
  const paragraph = text.lastIndexOf('\n\n', desired);
  if (paragraph >= desired - 100) return Math.min(end - 1, paragraph + 2);

  const whitespace = Math.max(text.lastIndexOf(' ', desired), text.lastIndexOf('\n', desired));
  if (whitespace >= desired - 40) return Math.min(end - 1, whitespace + 1);
  return desired;
}

export function chunkText(text, maxChars = 3000, overlap = 200) {
  if (
    !Number.isInteger(maxChars) ||
    !Number.isInteger(overlap) ||
    maxChars <= 0 ||
    overlap < 0 ||
    overlap > Math.floor(maxChars / 2)
  ) {
    throw new RangeError('Chunk size must be positive and overlap cannot exceed half the size.');
  }

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const target = Math.min(start + maxChars, text.length);
    const end = target === text.length ? text.length : findChunkEnd(text, start, target);
    const chunk = text.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end === text.length) break;

    start = findOverlapStart(text, end, overlap);
  }

  return chunks;
}

export function countWords(text) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
