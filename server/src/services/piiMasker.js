const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const panPattern = /\b[A-Z]{5}\d{4}[A-Z]\b/gi;
const phonePattern = /(?:\+?91[ \t-]?)?[6-9](?:[ \t().-]?\d){9}/g;
const aadhaarPattern = /(?:\d[ \t-]?){11}\d/g;

function replaceMatches(text, pattern, label, hasDigitBoundary = false) {
  let count = 0;
  const maskedText = text.replace(pattern, (match, offset, source) => {
    if (hasDigitBoundary) {
      const before = source.slice(0, offset).match(/[\d \t().-]*$/)?.[0] ?? '';
      const after =
        source.slice(offset + match.length).match(/^[\d \t().-]*/)?.[0] ?? '';
      if (/\d/.test(before) || /\d/.test(after)) return match;
    }
    count += 1;
    return `[MASKED ${label}]`;
  });
  return { text: maskedText, count };
}

export function maskPII(text) {
  if (typeof text !== 'string') {
    throw new TypeError('Text to mask must be a string.');
  }

  let result = replaceMatches(text, emailPattern, 'EMAIL');
  let next = replaceMatches(result.text, panPattern, 'PAN');
  result = { text: next.text, count: result.count + next.count };
  next = replaceMatches(result.text, phonePattern, 'PHONE', true);
  result = { text: next.text, count: result.count + next.count };
  next = replaceMatches(result.text, aadhaarPattern, 'AADHAAR', true);
  return { text: next.text, count: result.count + next.count };
}
