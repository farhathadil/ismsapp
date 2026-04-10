import { config } from 'dotenv';
import { z } from 'zod';

config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default('127.0.0.1'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(64),
  ACCESS_TOKEN_TTL: z.string().default('8h'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
  BCRYPT_ROUNDS: z.coerce.number().min(12).default(12),
  APP_START_DATE: z.string().default('2026-05-01'),
  APP_BASE_URL: z.string().default('http://localhost'),
  FRONTEND_URL: z.string().default('http://localhost'),
  CORS_ORIGINS: z.string().default('http://localhost,http://192.168.100.22'),
  UPLOAD_ROOT: z.string().default('/opt/isms-tracker/uploads'),
  SMTP_FROM: z.string().default('isms-tracker@localhost'),
  MAIL_TRANSPORT: z.enum(['sendmail', 'stream']).default('sendmail'),
  TIMEZONE: z.string().default('Indian/Maldives'),
});

export const env = envSchema.parse(process.env);
export const corsOrigins = env.CORS_ORIGINS.split(',').map((value) => value.trim());
