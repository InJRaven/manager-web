import { z } from 'zod';
import { UserRoleEnum } from './canva.schemas';

export const ShopRefSchema = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
});
export type ShopRef = z.infer<typeof ShopRefSchema>;

// BE UserListItem (GET /api/users -> { users, total }, POST/PATCH /api/users)
export const UserSchema = z.object({
  id: z.number(),
  username: z.string(),
  role: UserRoleEnum,
  // null for the main admin, who sees every shop
  shop: ShopRefSchema.nullable().optional(),
  is_active: z.boolean(),
  totp_enabled: z.boolean(),
  created_at: z.string(),
  last_login_at: z.string().nullable(),
  telegram_linked: z.boolean(),
});
export type User = z.infer<typeof UserSchema>;

export const UserListResponseSchema = z.object({
  users: z.array(UserSchema),
  total: z.number(),
});

// BE UserProfileResponse (GET /api/auth/me)
export const MeSchema = z.object({
  id: z.number(),
  username: z.string(),
  role: z.string(),
  role_name: z.string().nullable().optional(),
  permissions: z.array(z.string()),
  shop: ShopRefSchema.nullable().optional(),
  is_super_admin: z.boolean().optional(),
  totp_enabled: z.boolean(),
  is_active: z.boolean(),
  created_at: z.string(),
  last_login_at: z.string().nullable(),
  telegram_linked: z.boolean(),
  telegram_username: z.string().nullable(),
});
export type Me = z.infer<typeof MeSchema>;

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

// BE RoleItem (GET /api/roles)
export const RoleSchema = z.object({
  code: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  is_system: z.boolean(),
  permissions: z.array(z.string()),
  user_count: z.number().default(0),
});
export type Role = z.infer<typeof RoleSchema>;

// BE ShopItem (GET /api/shops)
export const ShopSchema = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
  is_active: z.boolean(),
  user_count: z.number().default(0),
});
export type Shop = z.infer<typeof ShopSchema>;

// BE AuditLogItem (GET /api/audit -> { items, total, page, page_size })
export const AuditLogSchema = z.object({
  id: z.number(),
  user_id: z.number().nullable(),
  username: z.string().nullable(),
  channel: z.string(),
  action: z.string(),
  target: z.string().nullable(),
  payload_masked: z.string().nullable(),
  result: z.string(),
  ip: z.string().nullable(),
  created_at: z.string(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

export const AuditListResponseSchema = z.object({
  items: z.array(AuditLogSchema),
  total: z.number(),
  page: z.number(),
  page_size: z.number(),
});
export type AuditListResponse = z.infer<typeof AuditListResponseSchema>;

// BE TelegramLinkCodeResponse (POST /api/telegram/link-code)
export const TelegramLinkCodeSchema = z.object({
  code: z.string(),
  expires_at: z.string(),
  expires_in_seconds: z.number(),
});
export type TelegramLinkCode = z.infer<typeof TelegramLinkCodeSchema>;

