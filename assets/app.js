(() => {
  const $ = id => document.getElementById(id);
  const grid = $('jobsGrid');
  let all = [];
  $('year').textContent = new Date().getFullYear();

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  const parseDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const dateOnly = date => new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const today = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  };
  const daysUntil = deadline => {
    const date = parseDate(deadline);
    return date ? Math.round((date - today()) / 86400000) : null;
  };
  const prettyDate = value => {
    const date = parseDate(value);
    return date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Deadline not stated';
  };

  function deadlineState(job) {
    const days = daysUntil(job.deadline);
    if (days === null) return { key: 'unknown', label: 'Check deadline' };
    if (days < 0) return { key: 'expired', label: 'Expired' };
    if (days === 0) return { key: 'today', label: 'Closes today' };
    if (days <= 3) return { key: 'soon', label: 'Closing soon' };
    return { key: 'open', label: 'Open' };
  }

  function nigeriaEligibility(job) {
    const value = String(job.nigeria_eligibility || 'check').toLowerCase();
    const notes = String(job.eligibility_notes || '');
    if (value === 'eligible') return { key: 'eligible', label: 'Nigerian applicants eligible', notes };
    if (value === 'restricted') return { key: 'restricted', label: 'Location / work-authorisation restriction', notes };
    if (value === 'not_eligible') return { key: 'not-eligible', label: 'Not open to Nigerian applicants', notes };
    return { key: 'check', label: 'Check Nigerian eligibility', notes };
  }

  function card(job) {
    const skills = Array.isArray(job.skills) ? job.skills.join(' · ') : (job.skills || '');
    const deadline = deadlineState(job);
    const eligibility = nigeriaEligibility(job);
    const safeUrl = /^https:\/\//i.test(String(job.application_url || '')) ? job.application_url : '#';
    return `
      <article class="job-card ${job.featured ? 'featured' : ''}">
        <div class="job-top">
          <span class="tag">${esc(job.employment_type || 'Opportunity')}</span>
          <div class="job-labels">
            ${job.featured ? '<span class="featured-label">FEATURED</span>' : ''}
            <span class="deadline-status status-${deadline.key}">${esc(deadline.label)}</span>
          </div>
        </div>
        <h3>${esc(job.title)}</h3>
        <div class="org">${esc(job.organisation)}</div>
        <div class="meta"><span>⌖ ${esc(job.location)}</span><span>◷ ${esc(job.work_mode || 'Not specified')}</span></div>
        <p class="eligibility eligibility-${eligibility.key}"><strong>${esc(eligibility.label)}</strong>${eligibility.notes ? ' · ' + esc(eligibility.notes) : ''}</p>
        <p class="skills"><strong>Key skills:</strong> ${esc(skills)}</p>
        <p class="description">${esc(job.description || '')}</p>
        ${job.qualifications ? `<p class="qualifications"><strong>Qualifications:</strong> ${esc(job.qualifications)}</p>` : ''}
        <div class="card-bottom">
          <span class="deadline">Deadline: ${prettyDate(job.deadline)}</span>
          <a class="apply" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">View &amp; Apply ↗</a>
        </div>
      </article>`;
  }

  function render() {
    const query = $('q').value.trim().toLowerCase();
    const location = $('loc').value.trim().toLowerCase();
    const type = $('type').value;
    const mode = $('mode').value;
    const eligibilityFilter = $('eligibility').value;
    const deadlineFilter = $('deadline').value;

    let rows = all.filter(job => {
      const deadlineDays = daysUntil(job.deadline);
      return job.status === 'published' && deadlineDays !== null && deadlineDays >= 0;
    });

    rows = rows.filter(job => {
      const text = [
        job.title, job.organisation, job.category, job.location,
        Array.isArray(job.skills) ? job.skills.join(' ') : job.skills,
        job.description, job.qualifications
      ].join(' ').toLowerCase();
      const eligibility = nigeriaEligibility(job).key;
      const days = daysUntil(job.deadline);
      const matchesDeadline = !deadlineFilter ||
        (deadlineFilter === 'soon' && days <= 3) ||
        (deadlineFilter === 'week' && days <= 7) ||
        (deadlineFilter === 'open' && days > 7);
      return (!query || text.includes(query)) &&
        (!location || String(job.location || '').toLowerCase().includes(location)) &&
        (!type || job.employment_type === type) &&
        (!mode || job.work_mode === mode) &&
        (!eligibilityFilter || eligibility === eligibilityFilter) &&
        matchesDeadline;
    });

    rows.sort((a, b) => {
      if ($('sort').value === 'deadline') return a.deadline.localeCompare(b.deadline);
      return Number(!!b.featured) - Number(!!a.featured) ||
        String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    $('count').textContent = `${rows.length} ${rows.length === 1 ? 'opportunity' : 'opportunities'}`;
    grid.innerHTML = rows.length ? rows.map(card).join('') :
      '<div class="empty">No opportunities match your search. Try changing your filters.</div>';
  }

  async function load() {
    try {
      const response = await fetch('/jobs.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load listings');
      const data = await response.json();
      all = Array.isArray(data.jobs) ? data.jobs : [];
      render();
    } catch (error) {
      grid.innerHTML = '<div class="empty">We could not load opportunities right now. Please try again later.</div>';
      $('count').textContent = '';
    }
  }

  $('searchForm').addEventListener('submit', event => {
    event.preventDefault();
    render();
    $('jobs').scrollIntoView({ behavior: 'smooth' });
  });
  ['type', 'mode', 'sort', 'eligibility', 'deadline'].forEach(id => $(id).addEventListener('change', render));
  load();
})();