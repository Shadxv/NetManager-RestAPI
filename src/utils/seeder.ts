'use strict';

import { randomBytes } from 'crypto';
import { newUser, Role } from '@/models';
import { Roles, Users } from '@db/entities';
import { PermissionFlags } from '@/constants';

const DEFAULT_EMAIL = 'admin';

// Never fall back to a hardcoded password: if none is configured, generate a
// random one and print it once, so every installation gets a different secret.
function resolveInitialPassword(): { password: string; generated: boolean } {
    const configured = process.env.ADMIN_DEFAULT_PASSWORD;
    if (configured) return { password: configured, generated: false };
    return { password: randomBytes(18).toString('base64url'), generated: true };
}

async function createSystemRole(): Promise<Role> {
    const systemRole = {
        name: 'System Administrator',
        permissions: PermissionFlags.ADMIN,
        index: 0,
    };

    const role = await Roles.insertOne(systemRole);
    console.log(`[SEEDER] Role ${systemRole.name} has been created.`);
    return role;
}

async function createSystemUser(role: Role) {
    const { password, generated } = resolveInitialPassword();
    const createdUser: {
        user: {
            email: string;
            roleId?: string;
            password: string;
            tempPasswordExpires: Date;
            createdBy: string;
        };
    } = await newUser(DEFAULT_EMAIL, role.id, undefined, undefined, password);

    await Users.insertOne(createdUser.user);
    console.log('[SEEDER] Created default user.');
    if (generated) {
        console.log(`[SEEDER] Temporary password for '${DEFAULT_EMAIL}': ${password}`);
        console.log('[SEEDER] It is shown only once. Log in and change it right away.');
    }
}

export async function initializeSystemUserAndRole(): Promise<void> {
    try {
        const existingRole = await Roles.countDocuments();
        let role: Role | null;

        if (!existingRole) {
            role = await createSystemRole();
        } else {
            role = await Roles.findOne({ index: 0 });
        }

        if (!role) throw new Error('system role not created nor found');

        const existingAdmin = await Users.findOne({ email: DEFAULT_EMAIL });

        if (!existingAdmin) {
            await createSystemUser(role);
        }
    } catch (error) {
        console.error('[SEEDER] Init error:', error);
    }
}
