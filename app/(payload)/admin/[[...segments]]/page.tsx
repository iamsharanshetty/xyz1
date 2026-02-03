/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
import { RootPage, generatePageMetadata } from '@payloadcms/next/views'
import config from '@/payload.config'

const PAGE_USER = {
    config,
    searchParams: {},
    params: {},
}

export const generateMetadata = ({ params, searchParams }) =>
    generatePageMetadata({ config, params, searchParams })

const Page = ({ params, searchParams }) =>
    RootPage({ config, params, searchParams })

export default Page
