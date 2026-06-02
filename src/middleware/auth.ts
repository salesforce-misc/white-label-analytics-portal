import { Request, Response, NextFunction } from 'express';
import { SessionUser } from '../types';

// Extend Express Request to include user
declare global {
  namespace Express {
    interface User extends SessionUser {}
  }
}

// Middleware to require authentication
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

// Middleware to require admin privileges
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const user = req.user as SessionUser;
  if (!user.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  next();
}

// Middleware to attach user info to response locals
export function attachUser(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated && req.isAuthenticated()) {
    res.locals.user = req.user;
  }
  next();
}
