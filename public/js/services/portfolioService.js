/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { apiService } from '../core/apiService.js';

export const portfolioService = {
  async getMyPortfolio() {
    return apiService.get('/internship/portfolio/my');
  },
  
  async update(headline, summary) {
    return apiService.post('/internship/portfolio/update', { headline, summary });
  },

  async analyzeSkills() {
    return apiService.post('/internship/intern/analyze-skills', {});
  }
};
