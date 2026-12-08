import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { companies, users } from '../db/schema.ts';
import { seedInitialTenantData } from '../db/seedTenant.ts';
import { ApiResponse } from '../domain/architecture.ts';

export interface AuthenticatedTenantUser {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  department: string | null;
  companyId: string;
  company: {
    id: string;
    legalName: string;
    companyType: string;
    registrationNumber: string;
    countryCode: string;
    city: string | null;
    addressLine: string | null;
    bgmeaOrBkmeaId: string | null;
    brandWebsite: string | null;
    approved: boolean;
  };
}

export interface AuthRequest extends Request {
  tenantUser?: AuthenticatedTenantUser;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json(ApiResponse.error('Unauthorized: Missing Bearer token'));
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json(ApiResponse.error('Unauthorized: Empty token'));
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (err) {
    console.error('Firebase token verification failed:', err);
    return res.status(401).json(ApiResponse.error('Unauthorized: Invalid or expired session token'));
  }

  const uid = decoded.uid;
  const email = decoded.email || `${uid}@garmentpassport.local`;
  const fullName = decoded.name || email.split('@')[0];

  try {
    // Upsert user safely under concurrent requests
    let [dbUser] = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName,
        role: 'COMPANY_ADMIN',
        department: 'Compliance & Sustainability',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    let companyId = dbUser.companyId;
    if (!companyId) {
      companyId = await seedInitialTenantData(uid, email);
      [dbUser] = await db
        .update(users)
        .set({ companyId, updatedAt: new Date() })
        .where(eq(users.id, dbUser.id))
        .returning();
    }

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);

    if (!company) {
      return res.status(403).json(ApiResponse.error('Tenant company context could not be resolved'));
    }

    req.tenantUser = {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      fullName: dbUser.fullName,
      role: dbUser.role,
      department: dbUser.department,
      companyId: company.id,
      company: {
        id: company.id,
        legalName: company.legalName,
        companyType: company.companyType,
        registrationNumber: company.registrationNumber,
        countryCode: company.countryCode,
        city: company.city,
        addressLine: company.addressLine,
        bgmeaOrBkmeaId: company.bgmeaOrBkmeaId,
        brandWebsite: company.brandWebsite,
        approved: company.approved,
      },
    };

    return next();
  } catch (error) {
    console.error('Database error resolving authenticated tenant context:', error);
    return res.status(500).json(ApiResponse.error('Failed to initialize workspace session. Please retry.'));
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.tenantUser?.role;
    if (!role || (!allowedRoles.includes(role) && role !== 'SUPER_ADMIN' && role !== 'COMPANY_ADMIN')) {
      return res.status(403).json(ApiResponse.error('Insufficient role permissions for this operation'));
    }
    return next();
  };
}
