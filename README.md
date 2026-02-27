# Bitespeed Identity Reconciliation Service

This is the backend service for the Bitespeed Identity Reconciliation task, built to consolidate and manage contact information across multiple touchpoints (emails and phone numbers) into unified "primary" profiles.

## Technologies Used

- **Runtime Environment:** Node.js
- **Web Framework:** Express.js
- **Database:** PostgreSQL (Hosted on Neon)
- **ORM:** Prisma
- **Other:** `dotenv` for environment variables, `nodemon` for local development.

## The Architecture & Core Logic

The single API endpoint `POST /identify` acts as a graph-based identity linker. The algorithm operates in 5 steps:
1. **Search**: Find all contacts that share the incoming `email` OR `phoneNumber`.
2. **Cluster Identification**: Trace each matched record back to its root "Primary" profile ID.
3. **Conflict Resolution ("The Stitch")**: If the query touches two historically separate Primary profiles, the oldest profile stays Primary. The newer Primary is demoted to "Secondary", and all its children are re-linked to the oldest.
4. **New Information Evaluation**: If the incoming `email` or `phoneNumber` is entirely novel to the cluster, a new Secondary record is created and attached to the Primary.
5. **Response Assembly**: The entire final cluster is fetched, and the payload is structured returning unique arrays of emails/phones and a list of secondary IDs.

## Running the Application Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment variables
Create a `.env` file in the root of the project with the following (A Neon DB is recommended):
```ini
PORT=3000
DATABASE_URL="postgresql://user:password@host/db?sslmode=require"
```

### 3. Setup the Database Schema
Push the defined Prisma schema to your remote Postgres Database:
```bash
npx prisma db push
```

### 4. Start the Server
To run the server in development mode (with hot-reloading via `nodemon`):
```bash
npm run dev
```

Or just run the script directly:
```bash
node src/index.js
```

## API Specification

**Endpoint:** `POST /identify`

**Request Body Example:**
```json
{
  "email": "lorraine@hillvalley.edu",
  "phoneNumber": "123456"
}
```

**Response Payload Example:**
```json
{
  "contact": {
    "primaryContactId": 1,
    "emails": ["lorraine@hillvalley.edu", "mcfly@bttf.com"],
    "phoneNumbers": ["123456", "888888"],
    "secondaryContactIds": [2, 3]
  }
}
```

## Folder Structure

```
├── prisma/
│   └── schema.prisma           # Prisma Data Model (Contact)
├── src/
│   ├── index.js                # Express Server Setup
│   ├── routes/
│   │   └── identify.js         # The /identify POST Route definition
│   ├── services/
│   │   └── identifyServices.js # The core Reconciliation Algorithm
│   └── middleware/
│       ├── errorHandler.js     # Global Error Handling
│       └── requestLogger.js    # Express Request Logger
├── test.js                     # Script to test local server behavior
├── test_requests.js            # Alternate local behavior script
├── package.json
└── README.md
```
