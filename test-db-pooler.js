
import pg from 'pg'

const connectionString = "postgres://postgres:Webrepai123@db.hfxxfuyynbvilscfhqhy.supabase.co:6543/postgres"

console.log("Testing connection to POOLER (port 6543):", connectionString)

const client = new pg.Client({
    connectionString: connectionString,
})

async function test() {
    try {
        await client.connect()
        console.log("Connected successfully to POOLER!")
        const res = await client.query('SELECT NOW()')
        console.log("Time:", res.rows[0])
        await client.end()
    } catch (err) {
        console.error("Connection failed:", err.message)
        console.error("Error Code:", err.code)
    }
}

test()
