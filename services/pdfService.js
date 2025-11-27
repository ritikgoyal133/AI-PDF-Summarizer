const pdfParse = require('pdf-parse');
const fs = require('fs').promises;

// Extracts text content from a PDF file or buffer
async function extractTextFromPDF(input) {
  try {
    // Handle both file path and buffer input (buffer for Render hosting)
    let dataBuffer;
    if (Buffer.isBuffer(input)) {
      dataBuffer = input;
    } else {
      // Fallback: Read PDF file as buffer (for local development)
      dataBuffer = await fs.readFile(input);
    }
    
    // Parse PDF and extract text
    const data = await pdfParse(dataBuffer);
    
    // Clean the extracted text
    let text = data.text || '';
    
    // Remove excessive blank lines and whitespace
    text = text
      .replace(/\n{3,}/g, '\n\n')  // Replace 3+ newlines with 2
      .replace(/[ \t]+/g, ' ')      // Replace multiple spaces/tabs with single space
      .trim();
    
    // Validate that text was extracted
    if (!text || text.length < 10) {
      throw new Error('PDF appears to be empty or could not extract text. The PDF might be image-based or corrupted.');
    }
    
    return text;
  } catch (error) {
    throw new Error(`Failed to extract text from PDF: ${error.message}`);
  }
}

module.exports = {
  extractTextFromPDF
};

