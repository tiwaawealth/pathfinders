(() => {
  const $ = id => document.getElementById(id);
  let jobs = [];
  let sourceLoaded = false;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today = () => new Date().toISOString().slice(0,10);
  const setStatus = message => { $('formStatus').textContent = message; };

  function updateStats() {
    $('totalCount').textContent = jobs.length;
    $('publishedCount').textContent = jobs.filter(j => j.status === 'published').length;
    $('draftCount').textContent = jobs.filter(j => j.status !== 'published').length;
    $('reviewCount').textContent = jobs.filter(j => (j.nigeria_eligibility || 'check') === 'check').length;
  }

  function renderList() {
    const query = $('listSearch').value.trim().toLowerCase();
    const rows = jobs.map((job,index) => ({job,index})).filter(({job}) =>
      [job.title,job.organisation,job.location].join(' ').toLowerCase().includes(query)
    );
    $('listingList').innerHTML = rows.length ? rows.map(({job,index}) => `
      <article class="admin-item">
        <div class="admin-item-top"><div><h3>${esc(job.title || 'Untitled opportunity')}</h3><p>${esc(job.organisation || 'Organisation not set')} · ${esc(job.location || 'Location not set')}</p></div><span class="admin-tag ${job.status === 'published' ? 'published' : 'draft'}">${job.status === 'published' ? 'PUBLISHED' : 'DRAFT'}</span></div>
        <p>Deadline: ${esc(job.deadline || 'Not set')} · Eligibility: ${esc(job.nigeria_eligibility || 'check')}</p>
        <div class="admin-item-actions"><button class="admin-btn" data-edit="${index}" type="button">Edit</button><button class="admin-btn danger" data-delete="${index}" type="button">Delete</button></div>
      </article>`).join('') : '<div class="admin-empty">No matching listings.</div>';
  }

  async function loadListings() {
    $('listingList').innerHTML = '<div class="admin-empty">Loading listings…</div>';
    try {
      const response = await fetch('/jobs.json', {cache:'no-store'});
      if (!response.ok) throw new Error('Unable to load jobs.json');
      const data = await response.json();
      if (!data || !Array.isArray(data.jobs)) throw new Error('The jobs.json file has an invalid structure.');
      jobs = data.jobs;
      sourceLoaded = true;
      updateStats(); renderList(); setStatus('Live listings loaded. Changes remain in this browser until you download the JSON file.');
    } catch (error) {
      $('listingList').innerHTML = '<div class="admin-empty">Could not load the live listings. Check that jobs.json is available, then reload.</div>';
      setStatus(error.message);
    }
  }

  function clearForm() {
    delete $('jobForm').dataset.editIndex;
    $('jobForm').reset(); $('jobId').value = ''; $('formHeading').textContent = 'Add an opportunity';
    $('saveBtn').textContent = 'Save listing'; setStatus('');
  }

  function editJob(index) {
    const job = jobs[index]; if (!job) return;
    $('jobId').value = job.id || '';
    ['title','organisation','employment_type','category','location','work_mode','deadline','nigeria_eligibility','eligibility_notes','application_url','qualifications','description','status'].forEach(key => $(key).value = job[key] ?? (key === 'status' ? 'draft' : ''));
    $('skills').value = Array.isArray(job.skills) ? job.skills.join(', ') : (job.skills || '');
    $('featured').checked = !!job.featured;
    $('formHeading').textContent = 'Edit opportunity'; $('saveBtn').textContent = 'Update listing';
    setStatus('Editing: ' + (job.title || job.id)); $('editorPanel').scrollIntoView({behavior:'smooth',block:'start'});
    $('jobForm').dataset.editIndex = String(index);
  }

  $('jobForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!sourceLoaded) { setStatus('Load the live listings before making changes.'); return; }
    const applicationUrl = $('application_url').value.trim();
    if (!/^https:\/\//i.test(applicationUrl)) { setStatus('Use a secure https:// application link.'); return; }
    const existingIndex = $('jobForm').dataset.editIndex;
    const existing = existingIndex !== undefined ? jobs[Number(existingIndex)] : null;
    const record = {
      id: existing?.id || ('pf-' + Date.now().toString(36)),
      title: $('title').value.trim(), organisation: $('organisation').value.trim(),
      employment_type: $('employment_type').value, category: $('category').value.trim(),
      location: $('location').value.trim(), work_mode: $('work_mode').value,
      deadline: $('deadline').value, application_url: applicationUrl,
      skills: $('skills').value.split(',').map(s=>s.trim()).filter(Boolean),
      qualifications: $('qualifications').value.trim(), description: $('description').value.trim(),
      featured: $('featured').checked, status: $('status').value,
      created_at: existing?.created_at || today(),
      nigeria_eligibility: $('nigeria_eligibility').value,
      eligibility_notes: $('eligibility_notes').value.trim()
    };
    if (existingIndex !== undefined) jobs[Number(existingIndex)] = record;
    else jobs.unshift(record);
    delete $('jobForm').dataset.editIndex;
    clearForm(); updateStats(); renderList();
    setStatus('Listing saved in this browser session. Download jobs.json to keep the changes.');
  });

  $('listingList').addEventListener('click', event => {
    const edit = event.target.closest('[data-edit]');
    const del = event.target.closest('[data-delete]');
    if (edit) editJob(Number(edit.dataset.edit));
    if (del) {
      const index = Number(del.dataset.delete); const job = jobs[index];
      if (!job || !confirm('Delete "' + (job.title || 'this listing') + '" from the export?')) return;
      jobs.splice(index,1); clearForm(); updateStats(); renderList();
      setStatus('Listing removed from this browser session. Download jobs.json to keep the change.');
    }
  });

  $('exportBtn').addEventListener('click', () => {
    if (!sourceLoaded) { setStatus('Load the live listings before exporting.'); return; }
    const blob = new Blob([JSON.stringify({jobs},null,2) + '\n'], {type:'application/json'});
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = 'jobs.json'; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    setStatus('jobs.json downloaded. Upload it to the GitHub repository and commit the change to publish.');
  });
  $('reloadBtn').addEventListener('click', () => { if (confirm('Reload from the live jobs.json? Any unsaved browser changes will be lost.')) { clearForm(); loadListings(); } });
  $('clearBtn').addEventListener('click', clearForm);
  $('listSearch').addEventListener('input', renderList);
  loadListings();
})();