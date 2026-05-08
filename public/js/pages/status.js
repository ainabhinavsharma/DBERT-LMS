/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const checkBtn = document.getElementById('check_btn');
const emailInput = document.getElementById('email_input');
const resultArea = document.getElementById('status_result');

checkBtn.onclick = async () => {
  const email = emailInput.value.trim();
  if (!email) return;

  checkBtn.disabled = true;
  checkBtn.textContent = 'Checking...';

  try {
    const res = await fetch(`/internship/status?email=${encodeURIComponent(email)}`).then(r => r.json());
    resultArea.classList.remove('hidden');
    
    if (!res.found) {
      resultArea.innerHTML = '<p class="text-center text-red-400 py-4">No application found for this email.</p>';
    } else {
      let html = '<h3 class="font-bold border-b border-white/5 pb-2">Your Applications</h3>';
      html += res.applications.map(app => `
        <div class="p-4 bg-white/5 rounded border border-white/5">
          <div class="flex justify-between items-start">
            <div>
              <p class="font-medium">${app.domain}</p>
              <p class="text-[10px] text-text-dim">Applied ${app.relative_time}</p>
            </div>
            <span class="px-2 py-1 bg-gold/10 text-gold text-[10px] rounded uppercase font-bold">${app.app_status}</span>
          </div>
          ${app.mentor_note ? `<p class="mt-2 text-xs text-amber-500 italic">Note: ${app.mentor_note}</p>` : ''}
        </div>
      `).join('');

      if (res.enrollment) {
        html += `
          <div class="mt-6 p-6 bg-gold/5 border border-gold/20 rounded-md">
            <h4 class="text-gold font-bold mb-2">Enrollment Confirmed</h4>
            <p class="text-sm">Batch: ${res.enrollment.batch_label}</p>
            <p class="text-sm">Joining: ${res.enrollment.joining_date}</p>
            <div class="mt-4">
              <a href="/internship/intern/login" class="text-xs bg-gold text-black px-4 py-2 rounded font-bold">Go to Dashboard</a>
            </div>
          </div>
        `;
      }

      resultArea.innerHTML = html;
    }
  } catch (error) {
    resultArea.innerHTML = '<p class="text-red-400">Error fetching status.</p>';
  } finally {
    checkBtn.disabled = false;
    checkBtn.textContent = 'Track';
  }
};
