/** Retained Feishu OpenAPI declarations from satori@662c3daff128b4b610ebbc393bac388679e60010. */
import { type BaseResponse, Internal } from '../internal.ts'
declare module '../internal.ts' {
  interface Internal {
    auth: Auth.Methods
  }
}
export namespace Auth {
  export interface Methods {
    tenantAccessTokenInternal(body: TenantAccessTokenInternalRequest): Promise<Auth.TenantAccessTokenInternalResponse>
    appAccessTokenInternal(body: AppAccessTokenInternalRequest): Promise<Auth.AppAccessTokenInternalResponse>
    appTicketResend(body: AppTicketResendRequest): Promise<void>
    appAccessToken(body: AppAccessTokenRequest): Promise<Auth.AppAccessTokenResponse>
    tenantAccessToken(body: TenantAccessTokenRequest): Promise<Auth.TenantAccessTokenResponse>
  }
  export interface TenantAccessTokenInternalRequest {
    app_id: string
    app_secret: string
  }
  export interface TenantAccessTokenInternalResponse extends BaseResponse {
    tenant_access_token?: string
    expire?: number
  }
  export interface AppAccessTokenInternalRequest {
    app_id: string
    app_secret: string
  }
  export interface AppAccessTokenInternalResponse extends BaseResponse {
    app_access_token?: string
    expire?: number
  }
  export interface AppTicketResendRequest {
    app_id: string
    app_secret: string
  }
  export interface AppAccessTokenRequest {
    app_id: string
    app_secret: string
    app_ticket: string
  }
  export interface AppAccessTokenResponse extends BaseResponse {
    app_access_token?: string
    expire?: number
  }
  export interface TenantAccessTokenRequest {
    app_access_token: string
    tenant_key: string
  }
  export interface TenantAccessTokenResponse extends BaseResponse {
    tenant_access_token?: string
    expire?: number
  }
}
Internal.define({
  '/auth/v3/tenant_access_token/internal': {
    POST: { name: 'auth.tenantAccessTokenInternal', type: 'raw-json' },
  },
  '/auth/v3/app_access_token/internal': {
    POST: { name: 'auth.appAccessTokenInternal', type: 'raw-json' },
  },
  '/auth/v3/app_ticket/resend': {
    POST: 'auth.appTicketResend',
  },
  '/auth/v3/app_access_token': {
    POST: { name: 'auth.appAccessToken', type: 'raw-json' },
  },
  '/auth/v3/tenant_access_token': {
    POST: { name: 'auth.tenantAccessToken', type: 'raw-json' },
  },
})
