/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lmsService } from '../services/lmsService.js';
import { walletService } from '../services/walletService.js';
import { adsService } from '../services/adsService.js';
import { tutorialService } from '../services/tutorialService.js';
import { portfolioService } from '../services/portfolioService.js';
import { ratingWidget } from '../components/ratingWidget.js';
import { copilotUI } from '../ai/copilotUI.js';

const els = {
  platform_balance: document.getElementById('platform_balance'),
  cash_balance: document.getElementById('cash_balance'),
  user_name: document.getElementById('user_name'),
  user_domain: document.getElementById('user_domain'),
  engagement_level: document.getElementById('engagement_level'),
  attendance_status: document.getElementById('attendance_status'),
  course_list: document.getElementById('course_list'),
  content_view: document.getElementById('content_view'),
  modal_overlay: document.getElementById('modal_overlay'),
  modal_content: document.getElementById('modal_content'),
  close_modal: document.getElementById('close_modal'),
  logout_btn: document.getElementById('logout_btn'),
  withdraw_btn: document.getElementById('withdraw_btn'),
  task_queue_list: document.getElementById('task_queue_list'),
  tutorial_section: document.getElementById('tutorial_section'),
  tutorial_grid: document.getElementById('tutorial_grid'),
  tutorial_status: document.getElementById('tutorial_status'),
  rating_container: document.getElementById('rating_container'),
  portfolio_headline: document.getElementById('portfolio_headline'),
  portfolio_text: document.getElementById('portfolio_text'),
  edit_portfolio_btn: document.getElementById('edit_portfolio_btn'),
  view_portfolio_link: document.getElementById('view_portfolio_link'),
};

let currentData = null;

async function init() {
  try {
    const data = await lmsService.getDashboardData();
    currentData = data.data;
    renderHeader();
    renderCourses();
    renderTaskQueue();
    renderPortfolio();
    startPing();
  } catch (error) {
    console.error('Failed to load dashboard:', error);
  }
}

function renderHeader() {
  els.user_name.textContent = currentData.intern_name;
  els.user_domain.textContent = currentData.domain;
  els.platform_balance.textContent = currentData.wallet.platform_balance;
  els.cash_balance.textContent = `💵 ${currentData.wallet.cash_balance}`;
  els.engagement_level.textContent = currentData.analytics.engagement_level;
  els.attendance_status.textContent = currentData.analytics.today_status;
  
  const statusColors = {
    'Present': 'text-green-500',
    'Partial': 'text-amber-500',
    'Absent': 'text-red-500'
  };
  els.attendance_status.className = `font-bold ${statusColors[currentData.analytics.today_status] || 'text-text-dim'}`;
}

async function renderPortfolio() {
  try {
    const { portfolio } = await portfolioService.getMyPortfolio();
    els.portfolio_headline.textContent = portfolio.headline || 'Add a headline';
    els.portfolio_text.textContent = portfolio.summary || 'Describe your expertise and what you are learning at DBERT.';
    els.view_portfolio_link.href = `/internship/portfolio/${portfolio.slug}`;
    
    // Add Skill Analysis Button if not already there
    if (!document.getElementById('analyze_btn')) {
      const btn = document.createElement('button');
      btn.id = 'analyze_btn';
      btn.className = 'w-full mt-4 py-2 bg-gold/5 border border-gold/20 text-gold text-[10px] font-bold rounded uppercase hover:bg-gold/10';
      btn.textContent = 'AI Skill Analysis 💎';
      btn.onclick = runSkillAnalysis;
      els.portfolio_text.parentNode.appendChild(btn);
    }
  } catch (e) {
    console.error('Portfolio error:', e);
  }
}

async function runSkillAnalysis() {
  const btn = document.getElementById('analyze_btn');
  btn.textContent = 'Analyzing...';
  btn.disabled = true;

  try {
    const res = await portfolioService.analyzeSkills();
    els.modal_overlay.classList.remove('hidden');
    els.modal_content.innerHTML = `
      <div class="space-y-6">
        <div class="flex items-center gap-4">
          <span class="text-4xl">💎</span>
          <h3 class="text-xl font-bold">Skill Gap Analysis</h3>
        </div>
        <div class="prose prose-invert prose-sm text-text-muted text-xs leading-relaxed">
          ${res.text.replace(/\n/g, '<br>')}
        </div>
        <div id="analysis_rating"></div>
      </div>
    `;

    ratingWidget.render('analysis_rating', (rating, feedback) => {
      fetch('/internship/ai/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ log_id: res.log_id, rating, feedback })
      });
    });
  } catch (e) {
    alert(e.message);
  } finally {
    btn.textContent = 'AI Skill Analysis 💎';
    btn.disabled = false;
  }
}

els.edit_portfolio_btn.onclick = async () => {
  const { portfolio } = await portfolioService.getMyPortfolio();
  els.modal_overlay.classList.remove('hidden');
  els.modal_content.innerHTML = `
    <h3 class="text-xl font-bold mb-4">Edit Portfolio</h3>
    <form id="portfolio_form" class="space-y-4">
      <div>
        <label class="block text-xs text-text-muted mb-1 uppercase tracking-widest">Headline</label>
        <input type="text" id="p_headline" value="${portfolio.headline || ''}" class="w-full bg-white/5 border border-white/10 p-2 rounded focus:border-gold outline-none text-sm" placeholder="e.g. Aspiring Full Stack Developer">
      </div>
      <div>
        <label class="block text-xs text-text-muted mb-1 uppercase tracking-widest">Summary</label>
        <textarea id="p_summary" rows="5" class="w-full bg-white/5 border border-white/10 p-2 rounded focus:border-gold outline-none text-sm">${portfolio.summary || ''}</textarea>
      </div>
      <button type="submit" class="w-full py-3 bg-gold text-black font-bold rounded-radius-md hover:bg-gold-hover uppercase text-xs tracking-widest">Save Changes</button>
    </form>
  `;

  document.getElementById('portfolio_form').onsubmit = async (e) => {
    e.preventDefault();
    const headline = document.getElementById('p_headline').value;
    const summary = document.getElementById('p_summary').value;
    try {
      await portfolioService.update(headline, summary);
      els.modal_overlay.classList.add('hidden');
      renderPortfolio();
    } catch (error) {
      alert(error.message);
    }
  };
};

async function renderCourses() {
  try {
    const { courses } = await lmsService.getCourses();
    if (courses.length === 0) {
      els.course_list.innerHTML = '<p class="text-text-dim">No active courses for your domain yet.</p>';
      return;
    }

    els.course_list.innerHTML = courses.map(c => `
      <div class="p-4 bg-white/5 border border-white/5 hover:border-gold/30 rounded-md cursor-pointer transition-all flex justify-between items-center group" data-slug="${c.slug}">
        <div>
          <h4 class="font-medium group-hover:text-gold">${c.title}</h4>
          <p class="text-xs text-text-dim">${c.level} • ${c.domain}</p>
        </div>
        <span class="text-gold opacity-0 group-hover:opacity-100 transition-opacity">→</span>
      </div>
    `).join('');

    els.course_list.querySelectorAll('[data-slug]').forEach(el => {
      el.onclick = () => loadCourse(el.dataset.slug);
    });
  } catch (error) {
    els.course_list.innerHTML = '<p class="text-red-400">Error loading courses.</p>';
  }
}

async function loadCourse(slug) {
  try {
    const { course, modules } = await lmsService.getCourseDetails(slug);
    els.content_view.classList.remove('hidden');
    els.tutorial_section.classList.add('hidden');
    els.content_view.innerHTML = `
      <div class="flex justify-between items-start mb-6">
        <h3 class="text-xl font-bold">${course.title}</h3>
        <button id="close_content" class="text-text-dim hover:text-white">Close</button>
      </div>
      <div class="space-y-6">
        ${modules.map(mod => `
          <div class="space-y-2">
            <h4 class="text-gold font-medium border-l-2 border-gold/40 pl-3">${mod.title}</h4>
            <div class="space-y-2">
              ${mod.lessons.map(les => `
                <div class="flex items-center justify-between p-3 bg-white/5 rounded-md text-sm border border-transparent hover:border-white/10 transition-all">
                  <div class="flex items-center gap-3">
                    <span class="${les.is_completed ? 'text-green-500' : 'text-text-dim'}">${les.is_completed ? '✓' : '○'}</span>
                    <span>${les.title}</span>
                    ${les.requires_ad && !les.is_completed ? '<span class="text-[10px] bg-gold/10 text-gold px-1.5 py-0.5 rounded">AD</span>' : ''}
                  </div>
                  <button class="text-gold hover:underline text-xs" onclick="window.__handleLessonClick(${les.id}, ${les.requires_ad}, ${!!les.is_completed})">
                    ${les.is_completed ? 'Review' : 'Unlock'}
                  </button>
                  ${!les.is_completed ? `<button class="text-white/40 hover:text-gold text-[10px] ml-2" onclick="window.__suggestTutorial(null, ${les.id}, '${les.title}')">Help 🤖</button>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('close_content').onclick = () => els.content_view.classList.add('hidden');
  } catch (error) {
    console.error(error);
  }
}

window.__handleLessonClick = async (lessonId, requiresAd, isCompleted) => {
  if (isCompleted) {
    alert('Lesson already completed. Review mode coming soon.');
    return;
  }

  if (requiresAd) {
    adsService.showRewardAd(
      async () => {
        // On Success
        await lmsService.completeLesson(lessonId);
        init(); // Refresh balances
        alert('Lesson unlocked! Content view coming in Phase 4.');
      },
      async () => {
        // On Fail (Open anyway but no coins)
        await lmsService.completeLesson(lessonId);
        init();
        alert('AdSense blocked. Lesson unlocked anyway (No coins rewarded).');
      }
    );
  } else {
    await lmsService.completeLesson(lessonId);
    init();
    alert('Lesson completed!');
  }
};

async function renderTaskQueue() {
  try {
    const res = await fetch('/internship/intern/task-queue').then(r => r.json());
    if (res.queue.length === 0) {
      els.task_queue_list.innerHTML = '<p class="text-text-dim text-xs">No pending tasks. Keep learning!</p>';
      return;
    }
    
    els.task_queue_list.innerHTML = res.queue.map(t => `
      <div class="p-3 bg-white/5 rounded border border-white/5 hover:border-gold/20 flex justify-between items-center group">
        <div>
          <p class="text-sm font-medium">${t.title}</p>
          <p class="text-[10px] text-text-dim">${t.task_type} • 🪙 ${t.platform_coin_reward}</p>
        </div>
        <button class="text-gold text-xs opacity-0 group-hover:opacity-100 transition-opacity" onclick="window.__suggestTutorial(${t.task_id}, null, '${t.title}')">Start</button>
      </div>
    `).join('');
  } catch (e) {
    console.error('Task queue error:', e);
  }
}

window.__suggestTutorial = async (taskId, lessonId, topic) => {
  els.tutorial_section.classList.remove('hidden');
  els.tutorial_status.textContent = `Consulting AI for: ${topic}`;
  els.tutorial_grid.innerHTML = '<div id="ai_copilot_area" class="col-span-full bg-white/5 p-4 rounded border border-gold/20"></div>';
  els.rating_container.innerHTML = '';
  
  // Show AI explanation immediately
  if (taskId) {
    copilotUI.explainTask(taskId, 'ai_copilot_area');
  }

  try {
    const res = await tutorialService.suggest(taskId, lessonId, topic);
    els.tutorial_status.textContent = `Found ${res.videos.length} tutorials for: ${topic}`;
    
    els.tutorial_grid.innerHTML = res.videos.map(v => `
      <div class="bg-black/20 rounded overflow-hidden border border-white/5 group">
        <img src="${v.thumbnail_url}" class="w-full aspect-video object-cover opacity-80 group-hover:opacity-100 transition-opacity" referrerPolicy="no-referrer">
        <div class="p-3 space-y-2">
          <h5 class="text-sm font-bold truncate">${v.title}</h5>
          <p class="text-[10px] text-text-dim line-clamp-2">${v.description}</p>
          <button class="w-full py-1 text-[10px] bg-gold text-black font-bold rounded" onclick="window.__watchTutorial(${v.id}, '${v.youtube_video_id}', ${!!v.ad_completed})">
            Watch & Earn 🪙
          </button>
        </div>
      </div>
    `).join('');

    ratingWidget.render('rating_container', (rating, feedback) => {
      tutorialService.rateSuggestion(res.suggestion_id, rating, feedback);
    });
  } catch (error) {
    els.tutorial_status.textContent = 'Error loading tutorials.';
  }
};

window.__watchTutorial = async (id, youtubeId, adCompleted) => {
  if (adCompleted) {
    window.open(`https://youtube.com/watch?v=${youtubeId}`, '_blank');
  } else {
    adsService.showRewardAd(
      async () => {
        const res = await tutorialService.completeAd(id);
        init();
        alert(`Ad complete! 🪙 ${config.TUTORIAL_AD_COIN_REWARD} earned.`);
        window.open(`https://youtube.com/watch?v=${youtubeId}`, '_blank');
      },
      () => {
        alert('Ad failed or blocked. Opening video anyway.');
        window.open(`https://youtube.com/watch?v=${youtubeId}`, '_blank');
      }
    );
  }
};

function startPing() {
  setInterval(async () => {
    try {
      const res = await lmsService.ping(30);
      els.attendance_status.textContent = res.status_label;
    } catch (error) {
      console.warn('Ping failed');
    }
  }, 30000);
}

els.logout_btn.onclick = async () => {
  await fetch('/internship/logout', { method: 'POST' });
  window.location.href = '/internship/';
};

els.withdraw_btn.onclick = () => {
  els.modal_overlay.classList.remove('hidden');
  els.modal_content.innerHTML = `
    <h3 class="text-xl font-bold mb-4">Request Withdrawal</h3>
    <form id="withdraw_form" class="space-y-4">
      <div>
        <label class="block text-xs text-text-muted mb-1">Amount (Min 200)</label>
        <input type="number" id="w_amount" class="w-full bg-white/5 border border-white/10 p-2 rounded focus:border-gold outline-none" required min="200">
      </div>
      <div>
        <label class="block text-xs text-text-muted mb-1">UPI ID</label>
        <input type="text" id="w_destination" class="w-full bg-white/5 border border-white/10 p-2 rounded focus:border-gold outline-none" required placeholder="yourname@upi">
      </div>
      <button type="submit" class="w-full py-3 bg-gold text-black font-bold rounded-radius-md hover:bg-gold-hover">Submit Request</button>
    </form>
  `;
  
  document.getElementById('withdraw_form').onsubmit = async (e) => {
    e.preventDefault();
    const amount = parseInt(document.getElementById('w_amount').value);
    const dest = document.getElementById('w_destination').value;
    try {
      await walletService.withdraw(amount, dest);
      alert('Withdrawal request submitted!');
      els.modal_overlay.classList.add('hidden');
    } catch (error) {
      alert(error.message);
    }
  };
};

els.close_modal.onclick = () => els.modal_overlay.classList.add('hidden');

init();
