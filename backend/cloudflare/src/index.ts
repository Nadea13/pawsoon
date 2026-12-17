import { Container } from '@cloudflare/containers'

export interface Env {
  GO_CONTAINER: DurableObjectNamespace<GoServerContainer>
  DATABASE_URL: string
  DATABASE_DIRECT_URL: string
  FRONTEND_URL: string
  SITE_URL: string
  JWT_SECRET: string
  COOKIE_DOMAIN?: string
  COOKIE_SAMESITE?: string
  CLOUDFLARE_R2_ACCOUNT_ID?: string
  CLOUDFLARE_R2_ACCESS_KEY_ID?: string
  CLOUDFLARE_R2_SECRET_ACCESS_KEY?: string
  CLOUDFLARE_R2_BUCKET_NAME?: string
  CLOUDFLARE_R2_PUBLIC_URL?: string
  CLOUDFLARE_TURNSTILE_SECRET_KEY?: string
  SLIPOK_API_KEY?: string
  SLIPOK_BRANCH_ID?: string
  LINE_CHANNEL_ACCESS_TOKEN?: string
  LINE_CHANNEL_SECRET?: string
  LINE_LIFF_ID?: string
  STRIPE_SECRET_KEY?: string
  STRIPE_WEBHOOK_SECRET?: string
}

export class GoServerContainer extends Container<Env> {
  defaultPort = 8080
  sleepAfter = '5m'

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.envVars = {
      PORT: '8080',
      ENV: 'production',
      DATABASE_URL: env.DATABASE_URL,
      DATABASE_DIRECT_URL: env.DATABASE_DIRECT_URL,
      FRONTEND_URL: env.FRONTEND_URL,
      SITE_URL: env.SITE_URL,
      JWT_SECRET: env.JWT_SECRET,
      COOKIE_DOMAIN: env.COOKIE_DOMAIN ?? '',
      COOKIE_SAMESITE: env.COOKIE_SAMESITE ?? 'none',
      COOKIE_SECURE: 'true',
      CLOUDFLARE_R2_ACCOUNT_ID: env.CLOUDFLARE_R2_ACCOUNT_ID ?? '',
      CLOUDFLARE_R2_ACCESS_KEY_ID: env.CLOUDFLARE_R2_ACCESS_KEY_ID ?? '',
      CLOUDFLARE_R2_SECRET_ACCESS_KEY: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY ?? '',
      CLOUDFLARE_R2_BUCKET_NAME: env.CLOUDFLARE_R2_BUCKET_NAME ?? 'qflow-slips',
      CLOUDFLARE_R2_PUBLIC_URL: env.CLOUDFLARE_R2_PUBLIC_URL ?? '',
      CLOUDFLARE_TURNSTILE_SECRET_KEY: env.CLOUDFLARE_TURNSTILE_SECRET_KEY ?? '',
      SLIPOK_API_KEY: env.SLIPOK_API_KEY ?? '',
      SLIPOK_BRANCH_ID: env.SLIPOK_BRANCH_ID ?? '',
      LINE_CHANNEL_ACCESS_TOKEN: env.LINE_CHANNEL_ACCESS_TOKEN ?? '',
      LINE_CHANNEL_SECRET: env.LINE_CHANNEL_SECRET ?? '',
      LINE_LIFF_ID: env.LINE_LIFF_ID ?? '',
      STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY ?? '',
      STRIPE_WEBHOOK_SECRET: env.STRIPE_WEBHOOK_SECRET ?? '',
    }
  }
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Route requests to a shared primary container instance so the in-memory SSE hub stays coherent
    const id = env.GO_CONTAINER.idFromName('primary')
    const stub = env.GO_CONTAINER.get(id)
    return stub.fetch(request)
  },
}

export default worker
