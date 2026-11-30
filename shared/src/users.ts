import { z } from 'zod';
import { phoneCo, timestamp } from './common';
import { role } from './roles';

/**
 * `users/{uid}`: perfil del usuario. El rol que manda es el custom claim del token;
 * `role` aquí es solo un espejo para listar usuarios en el admin, y lo escribe únicamente la Function `setUserRole`.
 */
export const userProfile = z.object({
  displayName: z.string().trim().min(1).max(120),
  email: z.email(),
  phone: phoneCo.optional(),
  role,
  createdAt: timestamp,
});
export type UserProfile = z.infer<typeof userProfile>;
