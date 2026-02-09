
import { buildConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { fileURLToPath } from 'url'
import sharp from 'sharp'
import { Users } from './payload/collections/Users'
import { Media } from './payload/collections/Media'
import { Posts } from './payload/collections/Posts'
import dotenv from 'dotenv'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

if (!process.env.DATABASE_URL) {
    dotenv.config({ path: path.resolve(dirname, '.env.local') })
}

export default buildConfig({
    admin: {
        user: Users.slug,
        importMap: {
            baseDir: path.resolve(dirname),
        },
    },
    collections: [Users, Media, Posts],
    editor: lexicalEditor(),
    secret: process.env.PAYLOAD_SECRET || 'ec8db7678c23bea753604aec8d75b2d11ddcf166b5b82f7a0f29c0c05c732256',
    typescript: {
        outputFile: path.resolve(dirname, 'payload-types.ts'),
    },
    db: postgresAdapter({
        pool: {
            connectionString: process.env.DATABASE_URL || '',
            ssl: { rejectUnauthorized: false },
        },
        schemaName: 'payload_cms',
    }),
    sharp,
    endpoints: [
        // Add custom endpoints here
    ],
    plugins: [
        // Add plugins here
    ],
})
