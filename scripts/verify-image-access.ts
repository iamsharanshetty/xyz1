
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { getPayload } from 'payload'
import configPromise from './payload.config'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '.env.local') })

const checkImages = async () => {
    try {
        const payload = await getPayload({ config: configPromise })
        const media = await payload.find({ collection: 'media', limit: 3 })

        console.log(`Found ${media.docs.length} media items.`)

        for (const doc of media.docs) {
            if (!doc.url) {
                console.error(`Media ${doc.id} has no URL`)
                continue
            }
            console.log(`Checking ${doc.url}...`)
            const res = await fetch(doc.url, { method: 'HEAD' })
            if (res.ok) {
                console.log(`[OK] ${doc.filename} is accessible (200).`)
            } else {
                console.error(`[FAIL] ${doc.filename} returned ${res.status}.`)
            }
        }
        process.exit(0)
    } catch (e) {
        console.error(e)
        process.exit(1)
    }
}

checkImages()
