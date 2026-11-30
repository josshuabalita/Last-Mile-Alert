export interface DeliveryOptions {
  attempts: number;
  retryDelayMs: number;
  sendTimeoutMs: number;
  failuresToOpen: number;
  resetAfterMs: number;
}

export const DELIVERY_OPTIONS = Symbol('DELIVERY_OPTIONS');

export const DEFAULT_DELIVERY_OPTIONS: DeliveryOptions = {
  attempts: 3,
  retryDelayMs: 1_000,
  sendTimeoutMs: 10_000,
  failuresToOpen: 5,
  resetAfterMs: 60_000,
};
