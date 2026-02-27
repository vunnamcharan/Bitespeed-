// src/services/identityService.js
// ─────────────────────────────────────────────────────────────────────────────
// Core Identity Reconciliation Algorithm
//
// The algorithm follows these steps:
//   1. SEARCH   — Find all contacts matching the given email or phone
//   2. CLUSTER  — Identify all unique primary contacts in those matches
//   3. STITCH   — If 2+ primaries found, merge them (older wins)
//   4. CREATE   — If new info exists not yet linked to the cluster, add a secondary
//   5. RESPOND  — Build and return the consolidated contact payload
// ─────────────────────────────────────────────────────────────────────────────

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ─── Main Export ─────────────────────────────────────────────────────────────

/**
 * Identifies and reconciles a contact based on email and/or phoneNumber.
 * @param {string|null} email
 * @param {string|null} phoneNumber
 * @returns {Promise<object>} The consolidated contact response payload
 */
async function identifyContact(email, phoneNumber) {

    // ── STEP 1: SEARCH ──────────────────────────────────────────────────────────
    // Find all contacts where email OR phoneNumber matches (including soft-deleted: no)
    const matchedContacts = await findMatchingContacts(email, phoneNumber);

    // ── CASE A: No matches at all → Brand new user, create a primary ───────────
    if (matchedContacts.length === 0) {
        const newPrimary = await prisma.contact.create({
            data: {
                email: email ?? null,
                phoneNumber: phoneNumber ?? null,
                linkPrecedence: 'primary',
            },
        });

        return buildResponse(newPrimary, []);
    }

    // ── STEP 2: CLUSTER — Find all unique primary IDs in the matches ────────────
    // Each matched contact is either a primary itself, or points to one via linkedId.
    const primaryIds = new Set();
    for (const contact of matchedContacts) {
        if (contact.linkPrecedence === 'primary') {
            primaryIds.add(contact.id);
        } else {
            primaryIds.add(contact.linkedId); // Secondary → its parent primary
        }
    }

    // ── STEP 3: STITCH — Merge two primaries if needed ─────────────────────────
    // If we found contacts from two separate clusters, the request is linking them.
    // The oldest primary absorbs the newer one.
    let winningPrimaryId = await stitchPrimariesIfNeeded([...primaryIds]);

    // ── STEP 4: NEW INFO CHECK — Create a secondary if needed ──────────────────
    // Fetch the current full cluster to check if this request adds new info
    const clusterContacts = await fetchCluster(winningPrimaryId);

    const emailsInCluster = new Set(clusterContacts.map(c => c.email).filter(Boolean));
    const phonesInCluster = new Set(clusterContacts.map(c => c.phoneNumber).filter(Boolean));

    const hasNewEmail = email && !emailsInCluster.has(email);
    const hasNewPhone = phoneNumber && !phonesInCluster.has(phoneNumber);

    if (hasNewEmail || hasNewPhone) {
        await prisma.contact.create({
            data: {
                email: email ?? null,
                phoneNumber: phoneNumber ?? null,
                linkedId: winningPrimaryId,
                linkPrecedence: 'secondary',
            },
        });
    }

    // ── STEP 5: RESPOND — Fetch final cluster and build response ────────────────
    const finalCluster = await fetchCluster(winningPrimaryId);
    const primary = finalCluster.find(c => c.id === winningPrimaryId);
    const secondaries = finalCluster.filter(c => c.id !== winningPrimaryId);

    return buildResponse(primary, secondaries);
}

// ─── Helper: Find all contacts matching email OR phone ────────────────────────
async function findMatchingContacts(email, phoneNumber) {
    const conditions = [];
    if (email) conditions.push({ email });
    if (phoneNumber) conditions.push({ phoneNumber });

    if (conditions.length === 0) return [];

    return prisma.contact.findMany({
        where: {
            OR: conditions,
            deletedAt: null, // Exclude soft-deleted records
        },
        orderBy: { createdAt: 'asc' },
    });
}

// ─── Helper: Fetch all contacts in a cluster (primary + all its secondaries) ──
async function fetchCluster(primaryId) {
    return prisma.contact.findMany({
        where: {
            OR: [
                { id: primaryId },
                { linkedId: primaryId },
            ],
            deletedAt: null,
        },
        orderBy: { createdAt: 'asc' },
    });
}

// ─── Helper: Stitch multiple primaries — older one wins ───────────────────────
/**
 * Given a list of primary IDs, if there are 2+, demote all newer ones to
 * secondary and re-link their children to the oldest primary.
 * Uses a transaction for atomicity.
 *
 * @param {number[]} primaryIds
 * @returns {Promise<number>} The winning (oldest) primary ID
 */
async function stitchPrimariesIfNeeded(primaryIds) {
    if (primaryIds.length <= 1) return primaryIds[0];

    // Fetch all primaries to determine which is oldest
    const primaries = await prisma.contact.findMany({
        where: { id: { in: primaryIds }, deletedAt: null },
        orderBy: { createdAt: 'asc' },
    });

    if (primaries.length === 0) throw new Error('No primary contacts found during stitch');

    // The oldest (first by createdAt) wins
    const winner = primaries[0];
    const losers = primaries.slice(1); // All newer primaries to be demoted
    const loserIds = losers.map(p => p.id);

    if (loserIds.length === 0) return winner.id;

    // Atomically:
    //   a) Demote loser primaries to secondary, pointing to winner
    //   b) Re-link all children of loser primaries to winner
    await prisma.$transaction([
        // Demote the loser primaries themselves
        prisma.contact.updateMany({
            where: { id: { in: loserIds } },
            data: {
                linkPrecedence: 'secondary',
                linkedId: winner.id,
                updatedAt: new Date(),
            },
        }),
        // Re-parent all contacts that were pointing to any loser
        prisma.contact.updateMany({
            where: { linkedId: { in: loserIds } },
            data: {
                linkedId: winner.id,
                updatedAt: new Date(),
            },
        }),
    ]);

    return winner.id;
}

// ─── Helper: Build the response payload ───────────────────────────────────────
/**
 * Assembles the final JSON response.
 * Primary's email/phone always appears first in their respective arrays.
 */
function buildResponse(primary, secondaries) {
    // Collect unique emails: primary first, then secondaries (preserving insertion order)
    const emails = [];
    if (primary.email) emails.push(primary.email);
    for (const s of secondaries) {
        if (s.email && !emails.includes(s.email)) emails.push(s.email);
    }

    // Collect unique phones: primary first
    const phoneNumbers = [];
    if (primary.phoneNumber) phoneNumbers.push(primary.phoneNumber);
    for (const s of secondaries) {
        if (s.phoneNumber && !phoneNumbers.includes(s.phoneNumber)) phoneNumbers.push(s.phoneNumber);
    }

    // Collect secondary IDs
    const secondaryContactIds = secondaries.map(s => s.id);

    return {
        contact: {
            primaryContactId: primary.id,
            emails,
            phoneNumbers,
            secondaryContactIds,
        },
    };
}

module.exports = { identifyContact };