const pdfService = require('../services/pdfService');
const groqService = require('../services/groqService');
const { chunkText } = require('../utils/chunker');

// Import centralized logger
const logger = require('../utils/logger');

// In-memory storage for PDF texts (session-based)
const pdfTextStorage = new Map();

// Clean up old PDF sessions (older than 1 day)
function cleanupOldSessions() {
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  for (const [key, value] of pdfTextStorage.entries()) {
    if (value.timestamp < oneDayAgo) {
      pdfTextStorage.delete(key);
    }
  }
}

// Store PDF text in session storage
function storePdfSession(sessionId, text, filename) {
  pdfTextStorage.set(sessionId, {
    text: text,
    filename: filename,
    timestamp: Date.now()
  });
  
  // Clean up old sessions
  cleanupOldSessions();
}

// Get PDF data from session storage
function getPdfSession(sessionId) {
  return pdfTextStorage.get(sessionId) || null;
}

// Handle PDF upload and summarization
async function summarizePdf(req, res) {
  try {
    // Validate file upload
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No PDF file uploaded. Please select a PDF file.'
      });
    }

    logger.info(`Processing PDF: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(2)}MB)`);

    // Extract text from PDF buffer (memory storage)
    const extractedText = await pdfService.extractTextFromPDF(req.file.buffer);
    logger.info(`Extracted ${extractedText.length} characters from PDF`);

    // Validate extracted text
    if (!extractedText || extractedText.length < 50) {
      throw new Error('PDF text extraction failed or PDF is too short. Minimum 50 characters required.');
    }

    // Summarize the text with structured output
    logger.info('Starting AI summarization...');
    const summaryResult = await groqService.summarizeTextStructured(extractedText, chunkText);
    logger.success('Summarization completed');

    // Store PDF text in memory for Q&A (use session ID or timestamp as key)
    const sessionId = Date.now().toString();
    storePdfSession(sessionId, extractedText, req.file.originalname);
    logger.info(`Stored PDF session: ${sessionId}`);

    // Return success response with structured format
    res.json({
      success: true,
      answer: summaryResult.answer,
      source: summaryResult.source,
      sessionId: sessionId,
      originalFilename: req.file.originalname
    });

  } catch (error) {
    logger.error('PDF summarization failed:', error.message);
    
    // Return error response
    res.status(500).json({
      success: false,
      error: error.message || 'An error occurred while processing the PDF. Please try again.'
    });
  }
}

// Handle question and answer request
async function answerQuestion(req, res) {
  try {
    const { sessionId, question, language } = req.body;

    // Validate inputs
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required. Please upload a PDF first.'
      });
    }

    if (!question || question.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'Question is required.'
      });
    }

    // Get PDF text from storage
    const pdfData = getPdfSession(sessionId);
    if (!pdfData) {
      return res.status(404).json({
        success: false,
        error: 'PDF session expired or not found. Please upload the PDF again.'
      });
    }

    // Answer the question
    logger.info(`Answering question for session: ${sessionId}`);
    logger.info(`Question: "${question.trim()}"`);
    const answerResult = await groqService.answerQuestion(
      pdfData.text,
      question.trim(),
      language || null
    );
    logger.success('Question answered successfully');

    // Return structured response
    res.json({
      success: true,
      answer: answerResult.answer,
      source: answerResult.source,
      question: question.trim()
    });

  } catch (error) {
    logger.error('Q&A failed:', error.message);
    res.status(500).json({
      success: false,
      error: error.message || 'An error occurred while processing your question. Please try again.'
    });
  }
}

module.exports = {
  summarizePdf,
  answerQuestion
};

