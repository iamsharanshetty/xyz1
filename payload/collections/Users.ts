
import type { CollectionConfig } from 'payload'

export const Users: CollectionConfig = {
    slug: 'users',
    admin: {
        useAsTitle: 'email',
    },
    auth: true,
    access: {
        read: () => true,
        create: () => true,
        update: () => true,
        delete: () => true,
    },
    hooks: {
        beforeLogin: [
            ({ req }) => {
                // Safely log login attempt without crashing or causing lint errors
                const email = (req as any).body?.email || 'unknown';
                console.log("[Users.hooks.beforeLogin] Starting login for:", email);
            }
        ],
        afterLogin: [
            ({ user }) => {
                console.log("[Users.hooks.afterLogin] Login success for:", user?.email);
            }
        ],
        afterError: [
            (err) => {
                console.error("[Users.hooks.afterError] Caught error:", err);
                return err;
            }
        ]
    },
    fields: [
        {
            name: 'roles',
            type: 'select',
            hasMany: true,
            defaultValue: ['user'],
            options: [
                { label: 'Admin', value: 'admin' },
                { label: 'User', value: 'user' },
            ],
            access: {
                read: () => true,
                update: () => true,
            },
        },
    ],
}
