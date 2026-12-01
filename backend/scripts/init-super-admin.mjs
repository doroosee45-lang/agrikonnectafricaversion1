#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';

import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { supabaseAdmin } from '../src/config/supabase.js';
import { can } from '../src/shared/permissions.js';

const email = 'oseedoro@gmail.com';
const password = process.env.SUPER_ADMIN_PASSWORD;

if (!password) {
  console.error('SUPER_ADMIN_PASSWORD est requis dans l’environnement.');
  process.exit(1);
}

if (password.length < 8) {
  console.error('Le mot de passe Super Admin doit contenir au moins 8 caractères.');
  process.exit(1);
}

if (!supabaseAdmin) {
  console.error('SUPABASE_SERVICE_ROLE_KEY est requis.');
  process.exit(1);
}

const listAuthUser = async () => {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((user) => (user.email ?? '').toLowerCase() === email);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
  return null;
};

let authUser = await listAuthUser();

if (!authUser) {
  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    phone_confirm: false,
    user_metadata: {
      firstName: 'Osee',
      lastName: 'Doro',
      locale: 'fr',
      countryCode: 'CD',
    },
    app_metadata: {
      accountType: 'SUPER_ADMIN',
      role: 'SUPER_ADMIN',
    },
  });

  if (created.error || !created.data?.user) {
    throw new Error(created.error?.message ?? 'Création Supabase Auth impossible');
  }
  authUser = created.data.user;
} else {
  const updated = await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
    password,
    email_confirm: true,
    user_metadata: {
      ...(authUser.user_metadata ?? {}),
      firstName: 'Osee',
      lastName: 'Doro',
      locale: 'fr',
      countryCode: 'CD',
    },
    app_metadata: {
      ...(authUser.app_metadata ?? {}),
      accountType: 'SUPER_ADMIN',
      role: 'SUPER_ADMIN',
    },
  });
  if (updated.error) throw new Error(updated.error.message);
  authUser = updated.data.user;
}

const organization = await prisma.$transaction(async (tx) => {
  await tx.profile.upsert({
    where: { id: authUser.id },
    create: {
      id: authUser.id,
      email,
      emailVerifiedAt: new Date(),
      firstName: 'Osee',
      lastName: 'Doro',
      locale: 'fr',
      countryCode: 'CD',
      status: 'ACTIVE',
      accountPreferences: {
        province: 'Kinshasa',
        city: 'Kinshasa',
        language: 'fr',
      },
    },
    update: {
      email,
      emailVerifiedAt: new Date(),
      firstName: 'Osee',
      lastName: 'Doro',
      locale: 'fr',
      countryCode: 'CD',
      status: 'ACTIVE',
      accountPreferences: {
        province: 'Kinshasa',
        city: 'Kinshasa',
        language: 'fr',
      },
      deletedAt: null,
    },
  });

  let tenant = await tx.organization.findFirst({
    where: { createdBy: authUser.id, deletedAt: null },
  });

  if (!tenant) {
    tenant = await tx.organization.create({
      data: {
        id: `org-super-admin-${authUser.id}`,
        type: 'INDIVIDUAL',
        name: 'Administration suprême AgriKonnect',
        countryCode: 'CD',
        province: 'Kinshasa',
        currency: 'CDF',
        createdBy: authUser.id,
        profileDetails: {
          city: 'Kinshasa',
          accountType: 'SUPER_ADMIN',
        },
      },
    });
  } else {
    tenant = await tx.organization.update({
      where: { id: tenant.id },
      data: {
        name: 'Administration suprême AgriKonnect',
        countryCode: 'CD',
        province: 'Kinshasa',
        currency: 'CDF',
        deletedAt: null,
      },
    });
  }

  await tx.membership.upsert({
    where: {
      userId_organizationId: {
        userId: authUser.id,
        organizationId: tenant.id,
      },
    },
    create: {
      userId: authUser.id,
      organizationId: tenant.id,
      roles: ['SUPER_ADMIN'],
      status: 'ACTIVE',
      createdBy: authUser.id,
    },
    update: {
      roles: ['SUPER_ADMIN'],
      status: 'ACTIVE',
    },
  });

  return tenant;
});

const profile = await prisma.profile.findUnique({
  where: { id: authUser.id },
  include: {
    memberships: {
      where: { status: 'ACTIVE' },
      include: { organization: true },
    },
  },
});

const activeMembership = profile?.memberships.find(
  (membership) => membership.organizationId === organization.id,
);
const rights = [
  'admin.dashboard',
  'admin.users',
  'admin.roles',
  'admin.settings',
  'admin.audit',
  'admin.security',
];
const missingRights = rights.filter((permission) => !can(['SUPER_ADMIN'], permission));

if (
  !profile ||
  profile.email !== email ||
  profile.status !== 'ACTIVE' ||
  !activeMembership ||
  !activeMembership.roles.includes('SUPER_ADMIN') ||
  activeMembership.status !== 'ACTIVE' ||
  missingRights.length
) {
  throw new Error('La synchronisation du compte SUPER_ADMIN est incohérente.');
}

if (env.SUPABASE_ANON_KEY) {
  const publicClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
  const login = await publicClient.auth.signInWithPassword({ email, password });
  if (login.error || !login.data.session) {
    throw new Error(`Authentification Super Admin impossible: ${login.error?.message ?? 'session absente'}`);
  }
  await publicClient.auth.signOut();
}

console.log('Compte SUPER_ADMIN actif :', email);
console.log('Profil PostgreSQL : synchronisé');
console.log('Membership SUPER_ADMIN : ACTIVE');
console.log('Organisation active :', organization.id);

await prisma.$disconnect();
