// src/middleware/requestLogger.js
// Simple request logger — logs method, path, status, and duration

function requestLogger(req, res, next) {
    const start = Date.now();

    res.on('finish', () => {
        const duration = Date.now() - start;
        const timestamp = new Date().toISOString();
        console.log(`[${timestamp}] ${req.method} ${req.path} → ${res.statusCode} (${duration}ms)`);
    });

    next();
}

module.exports = { requestLogger };