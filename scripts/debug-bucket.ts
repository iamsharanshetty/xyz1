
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

const debugBucket = async () => {
    console.log("Checking bucket 'media'...")
    const { data: bucket, error } = await supabase.storage.getBucket('media')

    if (error) {
        console.error("Error getting bucket:", error)
    } else {
        console.log("Bucket details:", JSON.stringify(bucket, null, 2))
    }

    console.log("\nListing files in 'media'...")
    const { data: files, error: listError } = await supabase.storage.from('media').list()

    if (listError) {
        console.error("Error listing files:", listError)
    } else {
        console.log(`Found ${files.length} files.`)
        if (files.length > 0) {
            const first = files[0]
            console.log("First file:", first)
            const { data } = supabase.storage.from('media').getPublicUrl(first.name)
            console.log("Public URL:", data.publicUrl)

            console.log("Testing fetch on Public URL...")
            const res = await fetch(data.publicUrl, { method: 'HEAD' })
            console.log(`Fetch status: ${res.status}`)
        }
    }
}

debugBucket()
