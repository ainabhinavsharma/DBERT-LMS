/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { apiService } from '../core/apiService.js';
import { ROUTES } from '../core/constants.js';

export const walletService = {
  getWalletData() {
    return apiService.get(ROUTES.INTERN_WALLET);
  },
  withdraw(amount, destination) {
    return apiService.post(ROUTES.INTERN_WITHDRAW, { amount, destination });
  }
};
