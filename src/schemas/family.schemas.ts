import { z } from 'zod';

// Mirrors family-hub-api `GET /api/family/state` (publicState in src/core/domain.mjs).

export const FAMILY_SERVICES = ['YouTube', 'Gemini'] as const;
export type FamilyService = (typeof FAMILY_SERVICES)[number];

export const SALES_CHANNELS = ['Zalo', 'Telegram', 'Facebook'] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];

export const PLAN_MONTHS = [1, 2, 3, 6, 12] as const;

export const FamilyBillingSchema = z.object({
  renewalDate: z.string(),
  method: z.enum(['MoMo', 'Visa']),
  last4: z.string(),
});

export const FamilyGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  owner: z.string(),
  capacity: z.number(),
  service: z.string().default('YouTube'),
  hasCredentials: z.boolean().default(false),
  billing: FamilyBillingSchema.nullish(),
});
export type FamilyGroup = z.infer<typeof FamilyGroupSchema>;

export const FamilyCustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  channel: z.string(),
  contact: z.string(),
});
export type FamilyCustomer = z.infer<typeof FamilyCustomerSchema>;

export const FamilyMemberSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  familyId: z.string(),
  email: z.string(),
  start: z.string(),
  expires: z.string(),
  status: z.enum(['active', 'ended']),
  promise: z.string().nullish(),
  snooze: z.string().nullish(),
  lastReminded: z.string().nullish(),
  endedAt: z.string().nullish(),
});
export type FamilyMember = z.infer<typeof FamilyMemberSchema>;

const MoneyEntrySchema = z.object({
  id: z.string(),
  memberId: z.string(),
  amount: z.number(),
  at: z.string(),
});
export type MoneyEntry = z.infer<typeof MoneyEntrySchema>;

export const FamilyEventSchema = z.object({
  id: z.string(),
  at: z.string(),
  message: z.string(),
  memberId: z.string().nullish(),
  familyId: z.string().nullish(),
  by: z.string().nullish(),
});
export type FamilyEvent = z.infer<typeof FamilyEventSchema>;

export const FamilyStateSchema = z.object({
  families: z.array(FamilyGroupSchema),
  customers: z.array(FamilyCustomerSchema),
  members: z.array(FamilyMemberSchema),
  invoices: z.array(MoneyEntrySchema),
  payments: z.array(MoneyEntrySchema),
  events: z.array(FamilyEventSchema),
  bot: z
    .object({ lastSeen: z.string().nullish(), username: z.string().nullish() })
    .default({}),
});
export type FamilyState = z.infer<typeof FamilyStateSchema>;

export const FamilySecretSchema = z.object({
  id: z.string(),
  owner: z.string(),
  password: z.string(),
  twofa: z.string(),
});
export type FamilySecret = z.infer<typeof FamilySecretSchema>;

export interface BotButton {
  text: string;
  callback_data?: string;
  url?: string;
}
export interface BotMessage {
  text: string;
  buttons: BotButton[][];
}

/** Body of POST /api/family/actions (requestId is added by the mutation hook). */
export type FamilyAction =
  | { type: 'family' | 'familyQuick'; owner?: string; account?: string; name?: string; capacity?: number; service?: FamilyService; password?: string; twofa?: string }
  | { type: 'familyAccount'; id: string; owner: string; password: string; twofa: string }
  | { type: 'familyBilling'; id: string; renewalDate: string; method: 'MoMo' | 'Visa'; last4: string }
  | { type: 'familyRenewed'; id: string; renewalDate: string }
  | { type: 'customer'; name: string; channel: SalesChannel; contact: string }
  | { type: 'member'; customerId: string; familyId: string; email: string; start: string; months: number; amount: number; paid: number }
  | { type: 'renew'; id: string; months: number; base?: string; amount: number; paid: number }
  | { type: 'payment'; id: string; amount: number }
  | { type: 'promise'; id: string; date: string }
  | { type: 'reminded'; id: string }
  | { type: 'snooze'; id: string; date: string }
  | { type: 'move'; id: string; familyId: string }
  | { type: 'end'; id: string; removed: true };
