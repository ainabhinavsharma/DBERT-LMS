/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { apiService } from '../core/apiService.js';
import { ROUTES } from '../core/constants.js';

export const tutorialService = {
  getTutorials(taskId, lessonId) {
    let url = ROUTES.TUTORIALS_GET;
    if (taskId) url += `?task_id=${taskId}`;
    else if (lessonId) url += `?lesson_id=${lessonId}`;
    return apiService.get(url);
  },
  suggest(taskId, lessonId, topic) {
    return apiService.post(ROUTES.TUTORIALS_SUGGEST, { task_id: taskId, lesson_id: lessonId, topic });
  },
  completeAd(videoId) {
    return apiService.post(ROUTES.TUTORIAL_AD_COMPLETE, { video_id: videoId });
  },
  rateSuggestion(suggestionId, rating, feedback) {
    return apiService.post(ROUTES.TUTORIAL_RATE, { suggestion_id: suggestionId, rating, feedback });
  }
};
