const NODE_ENV = process.env.NODE_ENV || 'development';
const isDevelopment = NODE_ENV === 'development';

const logger = {
  info: (message, ...args) => {
    if (isDevelopment) {
      console.log(`INFO: ${message}`, ...args);
    }
  },

  success: (message, ...args) => {
    if (isDevelopment) {
      console.log(`SUCCESS: ${message}`, ...args);
    }
  },

  error: (message, ...args) => {
    console.error(`ERROR: ${message}`, ...args);
  },

  warn: (message, ...args) => {
    if (isDevelopment) {
      console.warn(`WARNING: ${message}`, ...args);
    }
  },

  debug: (message, ...args) => {
    if (isDevelopment) {
      console.log(`DEBUG: ${message}`, ...args);
    }
  }
};

module.exports = logger;
