import type { Metadata } from 'next'
import configPromise from '@payload-config'
import '@payloadcms/next/css'
import { RootLayout } from '@payloadcms/next/layouts'
import { generatePageMetadata } from '@payloadcms/next/views'
import React from 'react'
import { importMap } from './admin/importMap'
import { serverFunction } from './admin/serverFunction'

export async function generateMetadata({ params, searchParams }: {
    params: Promise<any>
    searchParams: Promise<any>
}): Promise<Metadata> {
    return generatePageMetadata({ config: configPromise, params, searchParams })
}

const Layout = ({ children }: { children: React.ReactNode }) => {
    const RootLayoutAny = RootLayout as any;
    return (
        <RootLayoutAny
            config={configPromise}
            importMap={importMap}
            serverFunction={serverFunction}
            startRoute="/admin"
        >
            <style dangerouslySetInnerHTML={{
                __html: `
                :root {
                    --font-sans: "Helvetica Neue", Helvetica, Arial, sans-serif;
                    --font-heading: "Helvetica Neue", Helvetica, Arial, sans-serif;
                }
                body, .font-sans, .payload-default-font {
                    font-family: var(--font-sans) !important;
                }
                h1, h2, h3, h4, h5, h6 {
                    font-family: var(--font-heading) !important;
                }
            `}} />
            {children}
        </RootLayoutAny>
    )
}

export default Layout
