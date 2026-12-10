import type { UserRole } from '../models/User';

declare global {
  namespace Express {
    interface Request {
      /** Set by the `authenticate` middleware. */
      user?: { id: number; role: UserRole };
    }
  }
}

export {};
