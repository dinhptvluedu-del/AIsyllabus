import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import type { UserRoleCode } from '../types/syllabus.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    fullName: string;
    roleCode: UserRoleCode;
    facultyId: number | null;
    departmentId: number | null;
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Thiếu token xác thực.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Token trống.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;

    // Atomic user sync into PostgreSQL users table
    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existing.length > 0) {
      const u = existing[0];
      req.dbUser = {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName || decoded.name || decoded.email || 'Giảng viên',
        roleCode: (u.roleCode as UserRoleCode) || 'lecturer',
        facultyId: u.facultyId,
        departmentId: u.departmentId,
      };
    } else {
      const allUsers = await db.select({ id: users.id }).from(users).limit(2);
      const isInitialAdmin =
        decoded.email === 'dinh.pt.vlu.edu@gmail.com' || allUsers.length === 0;
      const roleCode: UserRoleCode = isInitialAdmin ? 'system_admin' : 'lecturer';
      const upserted = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email: decoded.email ?? '',
          fullName: decoded.name || decoded.email?.split('@')[0] || 'Giảng viên',
          roleCode,
          academicRank: isInitialAdmin ? 'ThS. / Quản trị hệ thống' : 'ThS.',
          status: 'active',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: decoded.email ?? '',
            updatedAt: new Date(),
          },
        })
        .returning();

      const u = upserted[0];
      req.dbUser = {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        roleCode: (u.roleCode as UserRoleCode) || 'lecturer',
        facultyId: u.facultyId,
        departmentId: u.departmentId,
      };
    }

    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
};

export function requireRole(allowedRoles: UserRoleCode[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.dbUser?.roleCode;
    if (!role || !allowedRoles.includes(role)) {
      res.status(403).json({
        error: `Forbidden: Vai trò '${role ?? 'unknown'}' không có quyền thực hiện thao tác này.`,
      });
      return;
    }
    next();
  };
}
