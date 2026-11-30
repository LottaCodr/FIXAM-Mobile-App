export type CardBrand = "visa" | "mastercard" | "verve" | "unknown";

export type PaymentMethod = {
    id: string;
    brand: CardBrand;
    last4: string;
    expiry: string;
    isDefault: boolean;
};

export type PaymentBreakdown = {
    serviceFee: number;
    partsAmount: number;
    platformFee?: number;
    total: number;
    paidAt?: string;
};

export type PaymentStatus =
    | "initialized"
    | "pending"
    | "successful"
    | "failed"
    | "cancelled"
    | "refunded";

export type CheckoutSession = {
    paymentId: string;
    /** Our reference, sent to Paystack as `reference`. */
    txRef: string;
    /** Paystack's reference for the transaction. */
    reference: string;
    checkoutUrl: string;
    accessCode?: string;
    amount: number;
    currency: string;
    provider?: "paystack";
};

export type Bank = {
    id: number;
    code: string;
    name: string;
};
