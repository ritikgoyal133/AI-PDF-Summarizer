// Splits large text into manageable chunks for AI processing
function chunkText(text, chunkSize = 4000, overlap = 200) {
  // Clean the text first
  const cleanedText = text.trim().replace(/\n{3,}/g, '\n\n');
  
  // If text is smaller than chunk size, return as single chunk
  if (cleanedText.length <= chunkSize) {
    return [cleanedText];
  }

  const chunks = [];
  let startIndex = 0;

  while (startIndex < cleanedText.length) {
    let endIndex = startIndex + chunkSize;

    // If not the last chunk, try to break at a sentence or paragraph boundary
    if (endIndex < cleanedText.length) {
      // Look for paragraph break (double newline) within the last 500 chars
      const lookback = Math.min(500, chunkSize);
      const paragraphBreak = cleanedText.lastIndexOf('\n\n', endIndex);
      const sentenceBreak = cleanedText.lastIndexOf('. ', endIndex);
      const newlineBreak = cleanedText.lastIndexOf('\n', endIndex);

      // Prefer paragraph break, then sentence, then newline
      if (paragraphBreak > endIndex - lookback) {
        endIndex = paragraphBreak + 2;
      } else if (sentenceBreak > endIndex - lookback) {
        endIndex = sentenceBreak + 2;
      } else if (newlineBreak > endIndex - lookback) {
        endIndex = newlineBreak + 1;
      }
    }

    // Extract chunk
    const chunk = cleanedText.substring(startIndex, endIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Move start index with overlap
    startIndex = endIndex - overlap;
    if (startIndex >= cleanedText.length) {
      break;
    }
  }

  return chunks;
}

module.exports = { chunkText };

