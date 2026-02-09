import type { Metadata } from 'next'
import configPromise from '@payload-config'
import '@payloadcms/next/css'
import { RootLayout } from '@payloadcms/next/layouts'
import { generatePageMetadata } from '@payloadcms/next/views'
import React from 'react'
// @ts-ignore
import { importMap } from './admin/importMap'
import { serverFunction } from './admin/serverFunction'

type Args = {
    params: Promise<any>
    searchParams: Promise<any>
}

export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
    return generatePageMetadata({ config: configPromise, params, searchParams })
}

const Layout = ({ children }: { children: React.ReactNode }) => {
    return (
        <RootLayout
            config={configPromise}
            importMap={importMap}
            serverFunction={serverFunction}
            startRoute="/admin"
        >
            {children}
        </RootLayout>
    )
}

export default Layout
