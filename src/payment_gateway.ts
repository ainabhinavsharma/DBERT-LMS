/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as config from './config.ts';

export class PaymentGateway {
  private provider: 'upi' | 'easybuzz';

  constructor() {
    this.provider = config.PAYMENT_PROVIDER;
  }

  getProviderName(): string {
    return this.provider;
  }

  createPaymentOrder(amount: number, internId: number, purpose: string) {
    if (this.provider === 'easybuzz') {
      return this._easybuzzCreateOrder(amount, internId, purpose);
    }
    return this._upiCreateOrder(amount, internId, purpose);
  }

  verifyPayment(payload: any) {
    if (this.provider === 'easybuzz') {
      return this._easybuzzVerify(payload);
    }
    return this._upiVerify(payload);
  }

  initiatePayout(destination: string, amount: number, referenceId: string) {
    if (this.provider === 'easybuzz') {
      return this._easybuzzPayout(destination, amount, referenceId);
    }
    return this._upiPayout(destination, amount, referenceId);
  }

  // ── UPI (Current) ─────────────────────────────────────────────────────────
  private _upiCreateOrder(amount: number, internId: number, purpose: string) {
    const ref = `dbert_${internId}_${Date.now()}`;
    const upiLink = `upi://pay?pa=${config.UPI_ID}&pn=DBERT&am=${amount}&tn=${encodeURIComponent(purpose)}&cu=INR&tr=${ref}`;
    return { order_id: ref, redirect_url: upiLink, provider: 'upi' };
  }

  private _upiVerify(payload: any) {
    return {
      success: false,
      pending_manual: true,
      transaction_id: null,
      amount: 0
    };
  }

  private _upiPayout(destination: string, amount: number, referenceId: string) {
    return {
      success: true,
      payout_id: `manual_${referenceId}`,
      manual: true,
      instruction: `Send ${amount} to ${destination} via UPI app. Ref: ${referenceId}`
    };
  }

  // ── EasyBuzz (Upcoming) ──
  private _easybuzzCreateOrder(amount: number, internId: number, purpose: string): any {
    throw new Error(
      "EasyBuzz cutover not yet approved. " +
      "Set PAYMENT_PROVIDER=easybuzz and implement only after human confirms credentials."
    );
  }

  private _easybuzzVerify(payload: any): any {
    throw new Error("EasyBuzz verification stub.");
  }

  private _easybuzzPayout(destination: string, amount: number, referenceId: string): any {
    throw new Error("EasyBuzz payout stub.");
  }
}

// Singleton
export const gateway = new PaymentGateway();
