/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const adsService = {
  async showRewardAd(onComplete, onFail) {
    if (window.__adsense_failed) {
      console.warn('AdSense failed or blocked, failing open.');
      onFail();
      return;
    }

    // This is a stub for real AdSense reward ad injection
    // In a real environment, you'd call adsbygoogle.push(...)
    console.log('Showing reward ad...');
    
    // Simulate ad completion for now
    setTimeout(() => {
      onComplete();
    }, 2000);
  }
};
