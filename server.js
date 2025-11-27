require('dotenv').config();
const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const logger = require('./utils/logger');

// Validate Groq API Key on startup
if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY.trim() === '') {
  logger.error('GROQ_API_KEY is missing or empty!');
  process.exit(1);
}

const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';

// Log environment info (development only)
logger.success(`Environment: ${NODE_ENV}`);
logger.info(`Using Groq AI for summarization`);
logger.info(`Model: ${GROQ_MODEL}`);

const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Routes
const summarizeRoute = require('./routes/summarize');
app.use('/api', summarizeRoute);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'PDF Summarizer AI is running' });
});

// Start server
app.listen(PORT, () => {
  if (isProduction) {
    console.log(`PDF Summarizer AI started on port ${PORT}`);
  } else {
    logger.success(`Server running on port ${PORT}`);
    logger.info(`PDF Summarizer AI is ready!`);
    logger.debug('Using memory storage for file uploads (Render optimized)');
  }
});

