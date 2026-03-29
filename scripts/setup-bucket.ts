
import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '.env.local') })

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const setupBucket = async () => {
    console.log("Checking Supabase buckets...")
    const { data: buckets, error } = await supabase.storage.listBuckets()

    if (error) {
        console.error("Error listing buckets:", error)
        process.exit(1)
    }

    const bucketName = 'media'
    const existing = buckets.find(b => b.name === bucketName)

    if (existing) {
        console.log(`Bucket '${bucketName}' already exists.`)
        // Ensure public
        const { error: updateError } = await supabase.storage.updateBucket(bucketName, {
            public: true
        })
        if (updateError) console.error("Error updating bucket:", updateError)
        else console.log("Bucket ensured public.")
    } else {
        console.log(`Creating bucket '${bucketName}'...`)
        const { data, error: createError } = await supabase.storage.createBucket(bucketName, {
            public: true
        })
        if (createError) {
            console.error("Error creating bucket:", createError)
            process.exit(1)
        }
        console.log("Bucket created.")
    }
}

setupBucket()
