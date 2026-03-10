// @ts-nocheck
'use server'
import configPromise from '@payload-config'
import { handleServerFunctions } from '@payloadcms/next/layouts'
import { importMap } from './importMap'

export const serverFunction = async (args: any) => {
    return handleServerFunctions({
        ...args,
        config: configPromise,
        importMap,
    })
}
