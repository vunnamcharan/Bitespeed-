// src/middleware/errorHandler.js
// Centralized error handling for Express

/**
 * Global error handler — must have 4 parameters to be recognized by Express.
 * Place this LAST in app.use() chain.
 */
function errorHandler(err, req, res, next) {
    // Log the full error server-side
    console.error('[Error]', {
        message: err.message,
        stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
        path: req.path,
        method: req.method,
        body: req.body,
    });

    // Prisma-specific errors
    if (err.code === 'P2002') {
        return res.status(409).json({
            error: 'Conflict',
            message: 'A contact with this data already exists.',
        });
    }

    if (err.code === 'P2025') {
        return res.status(404).json({
            error: 'Not Found',
            message: 'Record not found.',
        });
    }

    // Validation errors passed with a status
    if (err.status) {
        return res.status(err.status).json({
            error: err.name || 'Error',
            message: err.message,
        });
    }

    // Default: Internal Server Error
    return res.status(500).json({
        error: 'Internal Server Error',
        message: process.env.NODE_ENV === 'development'
            ? err.message
            : 'Something went wrong. Please try again.',
    });
}

module.exports = { errorHandler };