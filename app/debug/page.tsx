'use client'

import { createClient } from '@/lib/supabase/client'
import { useEffect, useState } from 'react'

export default function DebugPage() {
    const [logs, setLogs] = useState<string[]>([])
    const supabase = createClient()

    const log = (msg: string, data?: any) => {
        const text = `${msg} ${data ? JSON.stringify(data, null, 2) : ''}`
        console.log(msg, text)
        setLogs(prev => [...prev, text])
    }

    useEffect(() => {
        async function check() {
            log('Starting Debug Check...')

            const { data: { user }, error: authError } = await supabase.auth.getUser()
            log('Auth User:', user)
            if (authError) log('Auth Error:', authError)

            if (user) {
                // 1. Check Profile
                const { data: profile, error: profileError } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .single()

                log('Profile Data (Before Update):', profile)
                if (profileError) log('Profile Error:', profileError)

                if (profile) {
                    log('Checking domain_occupation:', profile.domain_occupation)
                    if (!profile.domain_occupation) {
                        log('FAIL: domain_occupation is missing!')
                    } else {
                        log('PASS: domain_occupation is present.')
                    }
                }

                // 2. Try Update
                log('Attempting Client-Side Update...')
                const updatePayload = { domain_occupation: 'Developer (Auto Debug)' }
                const { data: updateData, error: updateError } = await supabase
                    .from('profiles')
                    .update(updatePayload)
                    .eq('id', user.id)
                    .select()

                if (updateError) {
                    log('UPDATE ERROR:', updateError)
                    log('Likely Cause: RLS Policy does not allow UPDATE.')
                } else {
                    log('UPDATE SUCCESS:', updateData)
                    log('Refresh dashboard to see if redirect is gone.')
                }

            } else {
                log('No user logged in.')
            }
        }
        check()
    }, [])

    return (
        <div className="p-8 font-mono text-sm bg-black text-green-400 min-h-screen whitespace-pre-wrap">
            <h1 className="text-xl font-bold mb-4">Debug Console (Auto-Run v2)</h1>
            <p className="mb-4 text-gray-500">Auto-running diagnostics...</p>
            {logs.map((L, i) => (
                <div key={i} className="mb-2 border-b border-green-900/30 pb-1">{L}</div>
            ))}
        </div>
    )
}
