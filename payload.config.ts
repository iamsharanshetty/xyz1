import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
    editor: lexicalEditor(),
    collections: [
        {
            slug: 'media',
            upload: true,
            fields: [
                {
                    name: 'alt',
                    type: 'text',
                },
            ],
        },
        {
            slug: 'posts',
            admin: {
                useAsTitle: 'title',
            },
            fields: [
                {
                    name: 'title',
                    type: 'text',
                    required: true,
                },
                {
                    name: 'slug',
                    type: 'text',
                    required: true,
                    unique: true,
                    admin: {
                        position: 'sidebar',
                    },
                    hooks: {
                        beforeValidate: [
                            ({ value, data }) => {
                                if (!value && data?.title) {
                                    return data.title
                                        .toLowerCase()
                                        .replace(/ /g, '-')
                                        .replace(/[^\w-]+/g, '')
                                }
                                return value
                            }
                        ]
                    }
                },
                {
                    name: 'content',
                    type: 'richText',
                },
                {
                    name: 'excerpt',
                    type: 'textarea',
                    label: 'Excerpt / Meta Description',
                    admin: {
                        position: 'sidebar',
                    },
                },
                {
                    name: 'category',
                    type: 'select',
                    options: [
                        'Website Conversion Optimization',
                        'Consulting Marketing',
                        'Digital Experience',
                        'Website Optimization',
                        'Conversion Psychology',
                        'Customer Journey',
                    ],
                    admin: {
                        position: 'sidebar',
                    },
                },
                {
                    name: 'coverImage',
                    type: 'upload',
                    relationTo: 'media',
                },
                // SEO Fields
                {
                    name: 'seoTitle',
                    type: 'text',
                    label: 'SEO Title'
                },
                {
                    name: 'seoDescription',
                    label: 'SEO Description',
                    type: 'textarea'
                },
                {
                    name: 'keywords',
                    label: 'Keywords',
                    type: 'text'
                }
            ],
        },
    ],
    secret: process.env.PAYLOAD_SECRET || 'YOUR_SECRET_HERE_CHANGE_ME_IN_ENV',
    db: postgresAdapter({
        pool: {
            connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
            // Serverless-friendly connection pool settings
            max: 1, // Limit connections in serverless
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 10000,
        },
        schemaName: 'payload',
    }),
    sharp,
})
