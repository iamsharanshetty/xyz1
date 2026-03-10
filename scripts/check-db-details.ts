// @ts-nocheck
import { Client } from 'pg'
import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

async function run() {
    const client = new Client({
        connectionString: process.env.DATABASE_URL?.replace(':5432', ':6543'),
    })

    try {
        await client.connect()

        console.log("Columns in payload_cms.users:")
        const resCols = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_schema = 'payload_cms' AND table_name = 'users';
        `)
        console.table(resCols.rows)

        console.log("Checking payload_cms.payload_preferences:")
        const resPrefs = await client.query(`
            SELECT * FROM "payload_cms"."payload_preferences" LIMIT 5;
        `)
        console.table(resPrefs.rows)

    } catch (err) {
        console.error(err)
    } finally {
        await client.end()
    }
}

run()
