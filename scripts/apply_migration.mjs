import postgres from 'postgres';
import fs from 'fs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env vars from .env.local
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    console.error("DATABASE_URL not found in .env.local");
    process.exit(1);
}

const sql = postgres(connectionString);

async function applyMigration() {
    try {
        // Read the specific migration file
        const migrationPath = path.join(__dirname, '../supabase/migrations/20260211153000_create_new_org.sql');
        const migrationSql = fs.readFileSync(migrationPath, 'utf8');

        console.log("Applying migration...");
        await sql.unsafe(migrationSql);
        console.log("Migration applied successfully!");

    } catch (error) {
        console.error("Migration failed:", error);
    } finally {
        await sql.end();
    }
}

applyMigration();
