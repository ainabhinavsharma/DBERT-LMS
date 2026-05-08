/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const apiService = {
  async request(url, options = {}) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      if (response.status === 401) {
        window.location.href = '/internship/intern/login';
        return;
      }

      const data = await response.json();
      if (data.status === 'error') {
        throw new Error(data.message || 'Something went wrong');
      }
      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  },

  get(url) {
    return this.request(url, { method: 'GET' });
  },

  post(url, body) {
    return this.request(url, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};
