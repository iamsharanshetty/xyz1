
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import configPromise from './payload.config'
import { getPayload } from 'payload'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '.env.local') })

const debug = async () => {
    try {
        const payload = await getPayload({ config: configPromise })
        const media = await payload.find({
            collection: 'media',
            limit: 5,
        })
        console.log("Media Items:", JSON.stringify(media.docs, null, 2))
        process.exit(0)
    } catch (e) {
        console.error(e)
        process.exit(1)
    }
}

debug()
