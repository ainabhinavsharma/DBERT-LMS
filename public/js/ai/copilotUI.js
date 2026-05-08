/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { apiService } from '../core/apiService.js';
import { ratingWidget } from '../components/ratingWidget.js';

export const copilotUI = {
  async explainTask(taskId, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    container.innerHTML = '<p class="text-xs text-gold animate-pulse">Consulting DBERT AI...</p>';
    
    try {
      const res = await apiService.post('/internship/intern/task-explain', { task_id: taskId });
      this.renderResponse(container, res);
    } catch (e) {
      container.innerHTML = `<p class="text-xs text-red-400">${e.message}</p>`;
    }
  },

  async getHint(taskId, stuckNote, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-gold animate-pulse">Thinking of a hint...</p>';

    try {
      const res = await apiService.post('/internship/intern/task-hint', { task_id: taskId, stuck_note: stuckNote });
      this.renderResponse(container, res);
    } catch (e) {
      container.innerHTML = `<p class="text-xs text-red-400">${e.message}</p>`;
    }
  },

  renderResponse(container, res) {
    container.innerHTML = `
      <div class="space-y-4">
        <div class="prose prose-invert prose-sm text-text-muted text-xs leading-relaxed">
          ${res.text.replace(/\n/g, '<br>')}
        </div>
        <div id="ai_rating_${res.log_id}"></div>
      </div>
    `;

    ratingWidget.render(`ai_rating_${res.log_id}`, (rating, feedback) => {
      apiService.post('/internship/ai/rate', { log_id: res.log_id, rating, feedback });
    });
  }
};
