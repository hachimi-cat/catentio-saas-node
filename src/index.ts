export { CatentioSaasClient, type CatentioSaasClientOptions } from './client.js';
export { ApiError as CatentioError } from '@forjio/sdk';
export { Session, ApiClient, startDeviceFlow, pollDeviceToken, refreshAccessToken } from '@forjio/sdk';

// The PUBLIC API (https://catent.io/v1) — API-key auth, nine endpoints. This is
// what you want when calling Catentio from your own code; the client above
// speaks the portal's session-cookie protocol and cannot be reached with a key.
export {
  PublicClient,
  CatentioAPIError,
  CatentioTimeoutError,
  DEFAULT_PUBLIC_BASE_URL,
  TERMINAL_RUN_STATES,
  WEBHOOK_EVENT_TYPES,
  type PublicClientOptions,
  type PublicAgent,
  type PublicTemplate,
  type TemplateParam,
  type Run,
  type RunRef,
  type Project,
  type WebhookEndpoint,
  type WebhookEndpointCreated,
  type CreateRunParams,
  type CreateProjectParams,
  type CreateWebhookParams,
  type WaitOptions,
  type TerminalRunState,
  type WebhookEventType,
} from './public.js';
