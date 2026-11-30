/**
 * Paystack REST client (api.paystack.co, v1).
 * Docs: https://paystack.com/docs/api
 *
 * Amounts cross the API boundary in KOBO (minor units). FixAm stores NGN in
 * major units, so every call site converts with `nairaToKobo` / `koboToNaira`.
 * The secret key never leaves the server; the app only ever sees a hosted
 * checkout URL.
 */

const PAYSTACK_BASE = "https://api.paystack.co";

export type PaystackEnvelope<T> = {
  status: boolean;
  message: string;
  data?: T;
};

export type PaystackInitData = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

export type PaystackTransaction = {
  id: number;
  status: string;
  reference: string;
  /** Minor units (kobo). */
  amount: number;
  currency: string;
  gateway_response?: string;
  channel?: string;
  fees?: number;
  paid_at?: string;
  customer?: {
    email?: string;
    phone?: string;
    first_name?: string;
    last_name?: string;
  };
};

export type PaystackBank = {
  id: number;
  name: string;
  code: string;
  slug?: string;
  currency?: string;
  type?: string;
};

export type PaystackTransferRecipient = {
  recipient_code: string;
  name?: string;
  account_number?: string;
  bank_code?: string;
  currency?: string;
};

export type PaystackTransfer = {
  transfer_code?: string;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
};

export function nairaToKobo(amount: number | string): number {
  return Math.round(Number(amount) * 100);
}

export function koboToNaira(kobo: number | string): number {
  return Math.round(Number(kobo)) / 100;
}

export function paymentSuccessful(data: { status?: string } | undefined): boolean {
  return (data?.status ?? "").toLowerCase() === "success";
}

function secretKey(): string {
  const key = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  return key;
}

async function paystackFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<PaystackEnvelope<T>> {
  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
  });

  const payload = (await res.json().catch(() => ({}))) as PaystackEnvelope<T> & {
    error?: string;
  };

  if (!res.ok || payload.status === false) {
    const message = payload.message || payload.error || `Paystack ${res.status}`;
    throw Object.assign(new Error(message), { status: res.status, payload });
  }
  return payload;
}

export function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  currency?: string;
  metadata?: Record<string, unknown>;
  channels?: string[];
}) {
  return paystackFetch<PaystackInitData>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      reference: input.reference,
      callback_url: input.callbackUrl,
      currency: input.currency ?? "NGN",
      metadata: input.metadata,
      channels: input.channels ?? ["card", "bank", "bank_transfer", "ussd", "qr"],
    }),
  });
}

export function verifyTransaction(reference: string) {
  return paystackFetch<PaystackTransaction>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

export function listBanks(country = "nigeria", currency = "NGN") {
  return paystackFetch<PaystackBank[]>(
    `/bank?country=${encodeURIComponent(country)}&currency=${encodeURIComponent(currency)}&perPage=200`,
  );
}

export function resolveAccount(accountNumber: string, bankCode: string) {
  return paystackFetch<{ account_number: string; account_name: string }>(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
  );
}

export function createTransferRecipient(input: {
  name: string;
  accountNumber: string;
  bankCode: string;
  currency?: string;
}) {
  return paystackFetch<PaystackTransferRecipient>("/transferrecipient", {
    method: "POST",
    body: JSON.stringify({
      type: "nuban",
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: input.currency ?? "NGN",
    }),
  });
}

export function initiateTransfer(input: {
  recipientCode: string;
  amountKobo: number;
  reason: string;
  reference: string;
}) {
  return paystackFetch<PaystackTransfer>("/transfer", {
    method: "POST",
    body: JSON.stringify({
      source: "balance",
      recipient: input.recipientCode,
      amount: input.amountKobo,
      reason: input.reason,
      reference: input.reference,
      currency: "NGN",
    }),
  });
}

export function refundTransaction(transactionId: string | number) {
  return paystackFetch<{ status: string; transaction?: unknown }>("/refund", {
    method: "POST",
    body: JSON.stringify({ transaction: transactionId }),
  });
}

/**
 * Paystack signs every webhook with HMAC-SHA512 of the raw body, hex encoded,
 * in the `x-paystack-signature` header. Compare in constant time.
 */
export async function verifyWebhookSignature(req: Request, rawBody: string): Promise<boolean> {
  const signature = req.headers.get("x-paystack-signature");
  if (!signature) return false;

  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secretKey()),
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"],
    );
  } catch {
    return false;
  }

  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return diff === 0;
}
