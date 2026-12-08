export function normalizeText(value) {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function matchesRiskClause(expected, actual) {
  const expectedText = normalizeText(expected);
  const actualText = normalizeText(actual);
  if (!expectedText || !actualText) return false;
  if (expectedText === actualText) return true;

  const shorter = expectedText.length <= actualText.length ? expectedText : actualText;
  const longer = shorter === expectedText ? actualText : expectedText;
  return longer.includes(shorter) && shorter.length / longer.length >= 0.6;
}

export function percentage(numerator, denominator) {
  return denominator ? numerator / denominator : 0;
}

export function scoreRisks(expectedClauses, risks) {
  const unmatchedExpected = new Set(expectedClauses.map((_, index) => index));
  let truePositives = 0;

  for (const risk of risks) {
    const matchIndex = [...unmatchedExpected].find((index) =>
      matchesRiskClause(expectedClauses[index], risk.clause_text),
    );
    if (matchIndex !== undefined) {
      unmatchedExpected.delete(matchIndex);
      truePositives += 1;
    }
  }

  const falsePositives = risks.length - truePositives;
  const falseNegatives = unmatchedExpected.size;
  const precision = percentage(truePositives, truePositives + falsePositives);
  const recall = percentage(truePositives, truePositives + falseNegatives);
  return {
    truePositives,
    falsePositives,
    falseNegatives,
    precision,
    recall,
    f1: percentage(2 * precision * recall, precision + recall),
  };
}

export function isCorrectAnswer(question, result) {
  const answer = normalizeText(result.answer);
  if (!question.answerable) {
    return answer.includes(normalizeText('I could not find this in the document.'));
  }
  return question.expected_answer_keywords.every((term) =>
    answer.includes(normalizeText(term)),
  );
}
