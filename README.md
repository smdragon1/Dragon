# Garment Passport — Digital Product Passport & ESG Traceability SaaS

Full-stack enterprise SaaS platform built with TypeScript, Express, React 19, Tailwind CSS, Drizzle ORM, PostgreSQL, and Firebase Authentication.

## Quick Start in VS Code

### Prerequisites
- Node.js 20+ (includes `npm` and `npx`)
- PostgreSQL 15+ (local or Cloud SQL)
- (Optional) Java 21+ if launching via `Main.java`

### 1. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your PostgreSQL connection variables:
```env
SQL_HOST=localhost
SQL_DB_NAME=garment_passport
SQL_USER=postgres
SQL_PASSWORD=your_password
SQL_ADMIN_USER=postgres
SQL_ADMIN_PASSWORD=your_password
PORT=3000
```

Push the Drizzle schema to PostgreSQL:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 2. Run Directly in VS Code (One-Click)
Choose any of the following:
1. **Press `F5`** in VS Code (uses `.vscode/launch.json` to run `Main.ts` in the integrated terminal).
2. **Open `Main.ts`** and run `npx tsx Main.ts` (or click **Run Code**).
3. **Open `Main.java`** and click the **Run** button above `public static void main(String[] args)`.

Both `Main.ts` and `Main.java` automatically run `npm install` if `node_modules` is missing, then merge and launch the Express REST API + Vite React frontend together on **`http://localhost:3000`**.
