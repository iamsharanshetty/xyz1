
import pg from 'pg'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '.env.local') })

console.log("Testing connection to:", process.env.DATABASE_URL)

const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
})

async function test() {
    try {
        await client.connect()
        console.log("Connected successfully!")
        const res = await client.query('SELECT NOW()')
        console.log("Time:", res.rows[0])
        await client.end()
    } catch (err) {
        console.error("Connection failed:", err)
    }
}

test()
