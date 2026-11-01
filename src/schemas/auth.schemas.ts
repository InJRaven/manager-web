import { z } from 'zod';
import { UserRoleEnum } from './canva.schemas';

export const UserSchema = z.object({
  id: z.number(),
  username: z.string(),
  role: UserRoleEnum,
  is_active: z.boolean(),
  telegram_user_id: z.number().nullable().optional(),
  has_totp: z.boolean().default(false),
  created_at: z.string(),
  last_login_at: z.string().nullable().optional(),
});
export type User = z.infer<typeof UserSchema>;

export const LoginSchema = z.object({
  username: z.string().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  totp_code: z.string().length(6, 'Mã 2FA gồm đúng 6 chữ số').optional().or(z.literal('')),
});
export type LoginFormValues = z.infer<typeof LoginSchema>;

export const ChangePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    new_password: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự'),
    confirm_password: z.string().min(1, 'Vui lòng xác nhận lại mật khẩu'),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirm_password'],
  });
export type ChangePasswordFormValues = z.infer<typeof ChangePasswordSchema>;

export const CreateUserFormSchema = z.object({
  username: z.string().min(3, 'Tên đăng nhập từ 3 ký tự trở lên'),
  password: z.string().min(8, 'Mật khẩu từ 8 ký tự trở lên'),
  role: UserRoleEnum.default('viewer'),
});
export type CreateUserFormValues = z.infer<typeof CreateUserFormSchema>;

export const AuditLogSchema = z.object({
  id: z.number(),
  user_id: z.number().nullable().optional(),
  username: z.string().nullable().optional(),
  channel: z.string(),
  action: z.string(),
  target: z.string().nullable().optional(),
  payload: z.string(),
  result: z.string(),
  error_detail: z.string().nullable().optional(),
  ip_address: z.string().nullable().optional(),
  created_at: z.string(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

