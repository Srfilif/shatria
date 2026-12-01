import type { Request } from 'express';

export interface AuthContext {
  userId: string;
  tokenHash: string;
}

export interface AuthenticatedRequest extends Request {
  auth: AuthContext;
}
