const express = require('express');
const upload = require('../middleware/upload');
const summarizeController = require('../controllers/summarizeController');
const router = express.Router();

router.post('/summarize', upload.single('pdf'), summarizeController.summarizePdf);

router.post('/ask', express.json(), summarizeController.answerQuestion);

module.exports = router;

