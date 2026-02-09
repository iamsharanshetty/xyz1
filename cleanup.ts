
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { getPayload } from 'payload'
import configPromise from './payload.config'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '.env.local') })

const cleanup = async () => {
    try {
        const payload = await getPayload({ config: configPromise })

        console.log("Deleting Posts...")
        await payload.delete({ collection: 'posts', where: { id: { exists: true } } })

        console.log("Deleting Media...")
        await payload.delete({ collection: 'media', where: { id: { exists: true } } })

        console.log("Cleanup complete.")
        process.exit(0)
    } catch (e) {
        console.error(e)
        process.exit(1)
    }
}

cleanup()
