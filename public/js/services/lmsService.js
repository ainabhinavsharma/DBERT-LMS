/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { apiService } from '../core/apiService.js';
import { ROUTES } from '../core/constants.js';

export const lmsService = {
  getDashboardData() {
    return apiService.get(ROUTES.INTERN_DASHBOARD_DATA);
  },
  getCourses() {
    return apiService.get(ROUTES.INTERN_COURSES);
  },
  getCourseDetails(slug) {
    return apiService.get(`${ROUTES.INTERN_COURSE}${slug}`);
  },
  completeLesson(lessonId) {
    return apiService.post(ROUTES.LESSON_COMPLETE, { lesson_id: lessonId });
  },
  ping(seconds) {
    return apiService.post(ROUTES.INTERN_PING, { seconds });
  }
};
