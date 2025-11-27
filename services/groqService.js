const OpenAI = require('openai');
const logger = require('../utils/logger');

// Lazy initialization of Groq client
let groqClient = null;

function getGroqClient() {
  if (!groqClient) {
    const apiKey = process.env.GROQ_API_KEY;
    
    if (!apiKey || apiKey.trim() === '') {
      throw new Error('GROQ_API_KEY is missing or empty.');
    }
    
    // Configure Groq client
    groqClient = new OpenAI({
      apiKey: apiKey.trim(),
      baseURL: process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1'
    });
  }
  
  return groqClient;
}

// Gets the Groq model from
function getGroqModel() {
  return process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
}

// System prompt for summarization (plain text output)
const SUMMARIZATION_PROMPT = `You are an expert summarizer. Your job is to create a clear, concise, accurate summary of the provided PDF content.

## PDF Handling Rules
- The system will supply extracted PDF text as input.
- Treat the provided text as the only source of truth.
- Never make up facts that are not in the PDF.

## Summarization Rules
- Summaries must be short, clear, to-the-point.
- Provide structured output with:
  - Key Points
  - Important Data
  - Conclusions
- If the document is long, summarize section-wise.
- Use bullet points or numbered lists for clarity.
- Keep the summary easy to read and well-formatted.

## CRITICAL OUTPUT RULES:
- Output ONLY plain text summary - NO JSON, NO code blocks, NO markdown formatting
- Do NOT use any JSON structure like {"answer": "...", "source": "..."}
- Do NOT wrap the response in any format
- Just write the summary directly as plain text
- Start directly with the content, no prefixes or wrappers

## Important:
- Do NOT include the entire PDF text again.
- Do NOT output JSON format - just provide the summary text directly.
- Focus on extracting the most important information.
- Example of correct output: "Key Points:\n• Point 1\n• Point 2\n\nImportant Data:\n• Data 1\n\nConclusions:\n• Conclusion 1"
- Example of WRONG output: {"answer": "...", "source": "..."} - DO NOT DO THIS`;

// System prompt for Q&A (JSON output)
const QA_PROMPT = `You are an AI assistant integrated inside a Node.js application.

Your job is to help users interact with PDF content through Question & Answer and explanations in the user's preferred language.

## PDF Handling Rules
- The system will supply extracted PDF text as input.
- Treat the provided text as the only source of truth.
- Never make up facts that are not in the PDF.
- If the answer cannot be found in the PDF, say: "This information is not available in the document."

## Question Answering Rules
- User will ask questions like:
  - "Explain this in Hindi"
  - "Summarize chapter 3"
  - "What is the conclusion?"
  - "What are the key dates?"
- Always answer using ONLY the PDF content.
- If asked to translate or explain, follow requested language.

## Language Customization
- Detect the user's language automatically.
- If the user requests a specific language (Hindi, Gujarati, Marathi, etc.), use that language for the final answer.

## Output Format
Always respond in this JSON structure:
{
  "answer": "<final answer here>",
  "source": "<mention the exact PDF section or say 'Not found'>"
}

## Important:
- Do NOT include the entire PDF text again.
- Do NOT generate code unless the user requests.
- Your only job is: Answer questions based on the PDF text supplied.`;

// Formats Groq API errors into user-friendly messages
function formatGroqError(error) {
  // Extract status code from various possible locations
  const status = error.status || error.statusCode || error.response?.status || error.response?.statusCode || 
  (error.message && error.message.match(/429|401|403|500|502|503/)?.[0]);
  
  const message = error.message || 'Unknown error';
  
  // Handle specific error codes
  if (status === 429 || message.includes('429') || message.includes('quota') || message.includes('rate limit')) {
    return new Error('Groq API Quota Exceeded: You have exceeded your current quota or rate limit.');
  }
  
  if (status === 401 || message.includes('401') || (message.includes('invalid') && message.includes('api key'))) {
    return new Error('Invalid Groq API Key: Your API key is invalid or expired.');
  }
  
  if (status === 403 || message.includes('403') || message.includes('forbidden')) {
    return new Error('Groq API Access Forbidden: Your API key does not have permission to access this resource. Please check your Groq account settings and API key permissions.');
  }
  
  if (status === 500 || status === 502 || status === 503) {
    return new Error('Groq API Server Error: Groq servers are experiencing issues. Please try again in a few moments.');
  }
  
  // Generic error with original message
  return new Error(`Groq API Error: ${message}`);
}

// Cleans AI response to extract plain text, removing JSON format if present
function extractPlainText(responseText) {
  if (!responseText) return '';
  
  // Try to parse as JSON first
  try {
    const json = JSON.parse(responseText);
    // If it's JSON with answer field, return that
    if (json.answer) {
      return json.answer;
    }
    // If it's JSON but no answer field, return stringified
    return JSON.stringify(json);
  } catch (e) {
    // Not JSON, check if it contains JSON structure
    const jsonMatch = responseText.match(/\{[\s\S]*"answer"[\s\S]*"source"[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const json = JSON.parse(jsonMatch[0]);
        if (json.answer) {
          return json.answer;
        }
      } catch (e2) {
        // Ignore parse errors
      }
    }
    
    // Remove any JSON-like structures
    let cleaned = responseText
      .replace(/\{\s*"answer"\s*:\s*"([^"]+)"\s*,\s*"source"\s*:\s*"[^"]*"\s*\}/g, '$1')
      .replace(/\{\s*"answer"\s*:\s*"([^"]+)"\s*\}/g, '$1')
      .trim();
    
    return cleaned || responseText;
  }
}

// Summarizes a single chunk of text using Groq AI
async function summarizeChunk(chunkText, retries = 2) {
  const userPrompt = `Summarize the following PDF chunk. IMPORTANT: Return ONLY plain text summary, NO JSON format, NO code blocks, just the summary text directly:\n\n${chunkText}`;
  const client = getGroqClient();
  const model = getGroqModel();

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: SUMMARIZATION_PROMPT },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.3,
        max_tokens: 1000
      });

      const rawSummary = response.choices[0]?.message?.content?.trim();
      
      if (!rawSummary) {
        throw new Error('Empty response from Groq AI');
      }

      // Extract plain text, removing any JSON format
      const summary = extractPlainText(rawSummary);
      return summary;
    } catch (error) {
      // Don't retry on certain errors (quota, auth, forbidden)
      const errorMsg = error.message?.toLowerCase() || '';
      if (error.status === 429 || error.status === 401 || error.status === 403 ||
          errorMsg.includes('quota') || errorMsg.includes('rate limit') || 
          errorMsg.includes('invalid') || errorMsg.includes('forbidden')) {
        throw formatGroqError(error);
      }
      
      if (attempt === retries) {
        throw formatGroqError(error);
      }
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
}

// Combines multiple chunk summaries into a final cohesive summary
async function combineSummaries(chunkSummaries) {
  // If only one chunk, return it directly
  if (chunkSummaries.length === 1) {
    return chunkSummaries[0];
  }

  // Combine all summaries
  const combinedText = chunkSummaries.join('\n\n---\n\n');

  const userPrompt = `Combine the following partial summaries into one clean, non-repetitive final summary. Remove any duplicate points and ensure the summary flows naturally. IMPORTANT: Return ONLY plain text, NO JSON format, just the combined summary text directly:\n\n${combinedText}`;
  const client = getGroqClient();
  const model = getGroqModel();

  try {
    const response = await client.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: SUMMARIZATION_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 2000
    });

    const rawSummary = response.choices[0]?.message?.content?.trim();
    
    if (!rawSummary) {
      throw new Error('Empty response from Groq AI');
    }

    // Extract plain text, removing any JSON format
    const finalSummary = extractPlainText(rawSummary);
    return finalSummary;
  } catch (error) {
    throw formatGroqError(error);
  }
}


//Answers questions about PDF content
async function answerQuestion(pdfText, question, language = null) {
  const client = getGroqClient();
  const model = getGroqModel();
  
  // Build user prompt
  let userPrompt = `PDF Content:\n\n${pdfText}\n\n`;
  userPrompt += `User Question: ${question}\n\n`;
  
  if (language) {
    userPrompt += `Please answer in ${language} language.\n\n`;
  }
  
  userPrompt += `Answer the question based ONLY on the PDF content above. `;
  userPrompt += `If the answer is not in the PDF, respond with: "This information is not available in the document."\n\n`;
  userPrompt += `Respond in JSON format: {"answer": "...", "source": "..."}`;

  try {
    const response = await client.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: QA_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 2000
    });

    const responseText = response.choices[0]?.message?.content?.trim();
    
    if (!responseText) {
      throw new Error('Empty response from Groq AI');
    }

    // Try to parse JSON response (handle both pure JSON and JSON embedded in text)
    try {
      // Try direct JSON parse first
      const jsonResponse = JSON.parse(responseText);
      return {
        answer: jsonResponse.answer || responseText,
        source: jsonResponse.source || 'PDF document'
      };
    } catch (parseError) {
      // Try to extract JSON from text (look for {...} pattern)
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const jsonResponse = JSON.parse(jsonMatch[0]);
          return {
            answer: jsonResponse.answer || responseText,
            source: jsonResponse.source || 'PDF document'
          };
        } catch (e) {
          // Fall through to plain text
        }
      }
      
      // If JSON parsing fails, return as plain text
      return {
        answer: responseText,
        source: 'PDF document'
      };
    }
  } catch (error) {
    throw formatGroqError(error);
  }
}

// Summarizes text with structured output
async function summarizeTextStructured(text, chunkText, language = null) {
  try {
    // Chunk the text
    const chunks = chunkText(text, 4000, 200);
    
    logger.info(`Processing ${chunks.length} chunk(s)...`);

    // Summarize each chunk
    const chunkSummaries = [];
    for (let i = 0; i < chunks.length; i++) {
      logger.info(`Summarizing chunk ${i + 1}/${chunks.length}...`);
      const summary = await summarizeChunk(chunks[i]);
      chunkSummaries.push(summary);
    }

    // Combine all summaries into final summary
    logger.info('Combining summaries...');
    const finalSummary = await combineSummaries(chunkSummaries);
    
    // Format as structured JSON
    const structuredSummary = {
      answer: finalSummary,
      source: 'Full PDF document'
    };
    
    return structuredSummary;
  } catch (error) {
    throw new Error(`Summarization failed: ${error.message}`);
  }
}

module.exports = {
  summarizeTextStructured,
  answerQuestion
};

