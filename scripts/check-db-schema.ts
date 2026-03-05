// @ts-nocheck
import { Client } from 'pg'
import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

async function run() {
    const client = new Client({
        connectionString: process.env.DATABASE_URL?.replace(':5432', ':6543'), // Use pooler
    })

    try {
        await client.connect()
        console.log("Connected to database")

        const res = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_schema = 'payload_cms' AND table_name = 'users';
        `)
        console.log("Columns in payload_cms.users:")
        console.table(res.rows)

        const resTables = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'payload_cms';
        `)
        console.log("Tables in payload_cms:")
        console.table(resTables.rows)

    } catch (err) {
        console.error("Database error:")
        console.error(err)
    } finally {
        await client.end()
    }
}

run()
