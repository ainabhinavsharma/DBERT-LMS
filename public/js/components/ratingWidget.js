/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const ratingWidget = {
  render(containerId, onRate) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `
      <div class="flex flex-col items-center gap-4 p-6 bg-white/5 rounded-lg border border-white/5">
        <p class="text-sm font-medium">How helpful was this AI suggestion?</p>
        <div class="flex gap-2">
          ${[1, 2, 3, 4, 5].map(i => `
            <button class="w-10 h-10 rounded-full border border-gold/40 hover:bg-gold hover:text-black transition-all flex items-center justify-center font-bold" data-val="${i}">
              ${i}
            </button>
          `).join('')}
        </div>
        <textarea id="rating_feedback" class="w-full bg-black/40 border border-white/10 rounded p-2 text-sm outline-none focus:border-gold hidden" placeholder="Any optional feedback?"></textarea>
        <button id="submit_rating" class="px-4 py-2 bg-gold text-black rounded text-sm font-bold hidden">Submit Rating</button>
      </div>
    `;

    let selectedRating = null;
    const buttons = container.querySelectorAll('[data-val]');
    const feedback = container.querySelector('#rating_feedback');
    const submit = container.querySelector('#submit_rating');

    buttons.forEach(btn => {
      btn.onclick = () => {
        selectedRating = parseInt(btn.dataset.val);
        buttons.forEach(b => b.classList.remove('bg-gold', 'text-black'));
        btn.classList.add('bg-gold', 'text-black');
        feedback.classList.remove('hidden');
        submit.classList.remove('hidden');
      };
    });

    submit.onclick = () => {
      onRate(selectedRating, feedback.value);
      container.innerHTML = `<p class="text-center text-sm text-gold py-4">Thank you for your feedback! It helps us train DBERT.</p>`;
    };
  }
};
