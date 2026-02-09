
import type { CollectionConfig } from 'payload'
import { createClient } from '@supabase/supabase-js'
import path from 'path'
import { fileURLToPath } from 'url'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const getSupabase = () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !supabaseKey) {
        return null
    }
    return createClient(supabaseUrl, supabaseKey)
}

export const Media: CollectionConfig = {
    slug: 'media',
    upload: {
        disableLocalStorage: true,
        staticDir: path.resolve(dirname, '../../media'),
        adminThumbnail: ({ doc }) => doc.url as string,
        mimeTypes: ['image/*'],
        handlers: [
            (req, { params }) => {
                const { filename } = params
                const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
                if (supabaseUrl && filename) {
                    const redirectUrl = `${supabaseUrl}/storage/v1/object/public/media/${filename}`
                    return Response.redirect(redirectUrl, 302)
                }
            }
        ]
    },
    access: {
        read: () => true,
        create: () => true,
        update: () => true,
        delete: () => true,
    },
    hooks: {
        beforeChange: [
            async ({ req, data, operation }) => {
                if (operation === 'create' || operation === 'update') {
                    if (req.file) {
                        const file = req.file
                        console.log("Uploading to Supabase:", file.name)

                        const supabase = getSupabase()
                        if (!supabase) {
                            console.error("Supabase credentials missing during upload")
                            throw new Error('Upload failed: Supabase credentials missing')
                        }

                        const { data: uploadData, error } = await supabase.storage
                            .from('media')
                            .upload(`${file.name}`, file.data, {
                                contentType: file.mimetype,
                                upsert: true
                            })

                        if (error) {
                            console.error("Supabase upload error:", error)
                            throw new Error('Upload failed')
                        }

                        // Generate public URL
                        const { data: urlData } = supabase.storage
                            .from('media')
                            .getPublicUrl(`${file.name}`)

                        // Save the absolute URL to the 'url' field
                        data.url = urlData.publicUrl
                        data.alt = data.alt || file.name
                    }
                }
                return data
            }
        ],
        afterRead: [
            ({ doc }) => {
                // Ensure URL is absolute if somehow it wasn't set
                if (doc.filename && !doc.url?.startsWith('http')) {
                    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
                    if (supabaseUrl) {
                        // Manually construct public URL to avoid calling getSupabase() and needing service role key
                        doc.url = `${supabaseUrl}/storage/v1/object/public/media/${doc.filename}`
                    }
                }
                return doc
            }
        ]
    },
    fields: [
        {
            name: 'alt',
            type: 'text',
        },
        {
            name: 'url',
            type: 'text',
            admin: {
                readOnly: true
            }
        }
    ],
}
