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

        console.log("Users in payload_cms.users:")
        const res = await client.query(`
            SELECT id, email FROM "payload_cms"."users";
        `)
        console.table(res.rows)

    } catch (err) {
        console.error(err)
    } finally {
        await client.end()
    }
}

run()
