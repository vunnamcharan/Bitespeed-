// src/routes/identify.js
// POST /identify — The single public endpoint of this service

const express = require('express');
const { identifyContact } = require('../services/identifyServices');

const router = express.Router();

/**
 * POST /identify
 *
 * Request body (at least one field required):
 * {
 *   "email":       "string | null",
 *   "phoneNumber": "string | null"
 * }
 *
 * Response (200):
 * {
 *   "contact": {
 *     "primaryContactId":    number,
 *     "emails":              string[],
 *     "phoneNumbers":        string[],
 *     "secondaryContactIds": number[]
 *   }
 * }
 */
router.post('/identify', async (req, res, next) => {
    try {
        const { email, phoneNumber } = req.body;

        // ── Validation ───────────────────────────────────────────────────────────
        const hasEmail = email !== undefined && email !== null && email !== '';
        const hasPhoneNumber = phoneNumber !== undefined && phoneNumber !== null && phoneNumber !== '';

        if (!hasEmail && !hasPhoneNumber) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'At least one of "email" or "phoneNumber" must be provided.',
            });
        }

        // Optional: basic email format check
        if (hasEmail && typeof email !== 'string') {
            return res.status(400).json({
                error: 'Bad Request',
                message: '"email" must be a string.',
            });
        }

        if (hasPhoneNumber && typeof phoneNumber !== 'string') {
            return res.status(400).json({
                error: 'Bad Request',
                message: '"phoneNumber" must be a string.',
            });
        }

        // ── Core Logic ───────────────────────────────────────────────────────────
        const result = await identifyContact(
            hasEmail ? email.trim() : null,
            hasPhoneNumber ? phoneNumber.trim() : null,
        );

        return res.status(200).json(result);

    } catch (err) {
        // Delegate to global error handler
        next(err);
    }
});

module.exports = router;