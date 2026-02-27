// src/index.js — Entry point for the Bitespeed Identity Reconciliation Service
const express = require('express');
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

const identifyRouter = require('./routes/identify');
const { errorHandler } = require('./middleware/errorHandler');
const { requestLogger } = require('./middleware/requestLogger');

// ─── App & Prisma Setup ────────────────────────────────────────────────────────
const app = express();
const prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
});

const PORT = process.env.PORT || 3000;

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// Make prisma available to route handlers via app locals
app.locals.prisma = prisma;

// ─── Routes ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/', identifyRouter);

// ─── Error Handler (must be last) ─────────────────────────────────────────────
app.use(errorHandler);

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
async function gracefulShutdown(signal) {
    console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
    await prisma.$disconnect();
    console.log('[Server] Prisma disconnected. Exiting.');
    process.exit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`[Server] Bitespeed Identity Reconciliation running on port ${PORT}`);
    console.log(`[Server] POST http://localhost:${PORT}/identify`);
    console.log(`[Server] GET  http://localhost:${PORT}/health`);
});

module.exports = { app, prisma };