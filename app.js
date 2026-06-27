
(function(){
  const cfg = window.APP_CONFIG;
  const bank = window.QUESTION_BANK;

  const els = {
    screens: {
      login: document.getElementById('login-screen'),
      exam: document.getElementById('exam-screen'),
      result: document.getElementById('result-screen'),
      review: document.getElementById('review-screen')
    },
    loginForm: document.getElementById('login-form'),
    name: document.getElementById('candidate-name'),
    cadre: document.getElementById('cadre-select'),
    code: document.getElementById('access-code'),
    loginMessage: document.getElementById('login-message'),
    candidateChip: document.getElementById('candidate-chip'),
    cadreChip: document.getElementById('cadre-chip'),
    modeChip: document.getElementById('mode-chip'),
    timer: document.getElementById('timer'),
    submitBtn: document.getElementById('submit-btn'),
    qPos: document.getElementById('question-position'),
    stackLabel: document.getElementById('stack-label'),
    answeredCount: document.getElementById('answered-count'),
    remainingCount: document.getElementById('remaining-count'),
    questionText: document.getElementById('question-text'),
    optionsList: document.getElementById('options-list'),
    paletteGrid: document.getElementById('palette-grid'),
    prevBtn: document.getElementById('prev-btn'),
    nextBtn: document.getElementById('next-btn'),
    flagBtn: document.getElementById('flag-btn'),
    resultSummary: document.getElementById('result-summary'),
    breakdown: document.getElementById('breakdown'),
    reviewBtn: document.getElementById('review-btn'),
    retakeBtn: document.getElementById('retake-btn'),
    backResultsBtn: document.getElementById('back-results-btn'),
    reviewList: document.getElementById('review-list')
  };

  const state = {
    candidateName: '',
    cadre: '',
    mode: 'premium',
    questions: [],
    answers: {},
    visited: {},
    flagged: {},
    currentIndex: 0,
    secondsLeft: cfg.examDurationMinutes * 60,
    timerHandle: null,
    submitted: false,
    startedAt: null
  };

  function showScreen(name){
    Object.values(els.screens).forEach(s => s.classList.remove('active'));
    els.screens[name].classList.add('active');
  }

  function populateCadres(){
    els.cadre.innerHTML = '<option value="">Select cadre</option>' + cfg.cadres.map(c => `<option value="${c.id}">${c.label}</option>`).join('');
  }

  function shuffle(arr){
    const copy = [...arr];
    for(let i=copy.length-1;i>0;i--){
      const j = Math.floor(Math.random() * (i+1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildExam(cadreId){
    const sections = [
      ...bank.common.psr.slice(0,25).map(q => ({...q, stack: 'PSR'})),
      ...bank.common.fr.slice(0,25).map(q => ({...q, stack: 'FR'})),
      ...bank.common.currentAffairs.slice(0,25).map(q => ({...q, stack: 'Current Affairs'})),
      ...bank.cadre[cadreId].slice(0,25).map(q => ({...q, stack: 'Cadre Specific'}))
    ];
    return shuffle(sections).map((q, idx) => ({...q, seq: idx + 1}));
  }

  function validateAccess(code){
    const now = new Date();
    if(cfg.ownerPreviewKeys.includes(code.trim())){
      return { ok: true, mode: 'preview' };
    }
    if(cfg.premiumKeys.includes(code.trim()) && now <= new Date(cfg.premiumExpiryDate)){
      return { ok: true, mode: 'premium' };
    }
    return { ok: false };
  }

  function startExam(evt){
    evt.preventDefault();
    const name = els.name.value.trim();
    const cadre = els.cadre.value;
    const code = els.code.value;
    const access = validateAccess(code);
    if(!name || !cadre){
      els.loginMessage.textContent = 'Complete all fields.';
      return;
    }
    if(!access.ok){
      els.loginMessage.textContent = 'Access unavailable.';
      return;
    }

    state.candidateName = name;
    state.cadre = cadre;
    state.mode = access.mode;
    state.questions = buildExam(cadre);
    state.answers = {};
    state.visited = { 0: true };
    state.flagged = {};
    state.currentIndex = 0;
    state.secondsLeft = cfg.examDurationMinutes * 60;
    state.submitted = false;
    state.startedAt = Date.now();

    els.candidateChip.textContent = name;
    els.cadreChip.textContent = cfg.cadres.find(c=>c.id===cadre)?.label || cadre;
    els.modeChip.textContent = access.mode === 'preview' ? 'Owner Preview' : 'Premium';
    showScreen('exam');
    startTimer();
    renderQuestion();
  }

  function startTimer(){
    clearInterval(state.timerHandle);
    updateTimer();
    state.timerHandle = setInterval(() => {
      state.secondsLeft -= 1;
      updateTimer();
      if(state.secondsLeft <= 0){
        submitExam(true);
      }
    }, 1000);
  }

  function updateTimer(){
    const mins = Math.max(0, Math.floor(state.secondsLeft / 60));
    const secs = Math.max(0, state.secondsLeft % 60);
    els.timer.textContent = `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
  }

  function escapeHtml(str){
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function currentQuestion(){
    return state.questions[state.currentIndex];
  }

  function renderQuestion(){
    const q = currentQuestion();
    state.visited[state.currentIndex] = true;
    els.qPos.textContent = `Question ${state.currentIndex + 1} of ${state.questions.length}`;
    els.stackLabel.textContent = q.stack;
    const answered = Object.keys(state.answers).length;
    els.answeredCount.textContent = `Answered: ${answered}`;
    els.remainingCount.textContent = `Remaining: ${state.questions.length - answered}`;
    els.questionText.textContent = q.prompt;
    els.optionsList.innerHTML = q.options.map((opt, idx) => {
      const selected = state.answers[state.currentIndex] === idx ? 'selected' : '';
      const key = ['A','B','C','D'][idx];
      return `<button type="button" class="option-item ${selected}" data-option="${idx}">
        <span class="option-key">${key}</span>
        <span class="option-text">${escapeHtml(opt)}</span>
      </button>`;
    }).join('');
    Array.from(els.optionsList.querySelectorAll('.option-item')).forEach(btn => {
      btn.addEventListener('click', () => {
        state.answers[state.currentIndex] = Number(btn.dataset.option);
        renderQuestion();
      });
    });
    els.flagBtn.textContent = state.flagged[state.currentIndex] ? 'Unflag' : 'Flag';
    renderPalette();
  }

  function paletteClass(index){
    if(index === state.currentIndex) return 'current';
    if(state.flagged[index] || (state.visited[index] && state.answers[index] == null)) return 'flagged';
    if(state.answers[index] != null) return 'answered';
    return 'unanswered';
  }

  function renderPalette(){
    els.paletteGrid.innerHTML = state.questions.map((_, idx) => {
      return `<button type="button" class="palette-btn ${paletteClass(idx)}" data-index="${idx}">${idx+1}</button>`;
    }).join('');
    Array.from(els.paletteGrid.querySelectorAll('.palette-btn')).forEach(btn => {
      btn.addEventListener('click', () => {
        state.currentIndex = Number(btn.dataset.index);
        renderQuestion();
      });
    });
  }

  function move(delta){
    const next = state.currentIndex + delta;
    if(next < 0 || next >= state.questions.length) return;
    state.currentIndex = next;
    renderQuestion();
  }

  function submitExam(auto){
    if(state.submitted) return;
    if(!auto){
      const unanswered = state.questions.length - Object.keys(state.answers).length;
      const ok = unanswered ? confirm(`You still have ${unanswered} unanswered questions. Submit now?`) : true;
      if(!ok) return;
    }
    clearInterval(state.timerHandle);
    state.submitted = true;
    const results = scoreExam();
    renderResults(results, auto);
    showScreen('result');
  }

  function scoreExam(){
    const stacks = { PSR: { total: 25, score: 0 }, FR: { total: 25, score: 0 }, 'Current Affairs': { total: 25, score: 0 }, 'Cadre Specific': { total: 25, score: 0 } };
    let score = 0;
    state.questions.forEach((q, idx) => {
      const isCorrect = state.answers[idx] === q.correctIndex;
      if(isCorrect){
        score += 1;
        stacks[q.stack].score += 1;
      }
    });
    return { score, percentage: ((score / state.questions.length) * 100).toFixed(1), stacks };
  }

  function renderResults(res, auto){
    els.resultSummary.innerHTML = `
      <p><strong>${state.candidateName}</strong> · ${cfg.cadres.find(c=>c.id===state.cadre)?.label}</p>
      <p>Total Score: <strong>${res.score}/100</strong></p>
      <p>Percentage: <strong>${res.percentage}%</strong></p>
      <p>Status: <strong>${auto ? 'Auto-submitted at 00:00' : 'Submitted'}</strong></p>
    `;
    els.breakdown.innerHTML = Object.entries(res.stacks).map(([name, meta]) =>
      `<p><strong>${name}</strong>: ${meta.score}/${meta.total}</p>`
    ).join('');
  }

  function renderReview(){
    els.reviewList.innerHTML = state.questions.map((q, idx) => {
      const selected = state.answers[idx];
      const correct = selected === q.correctIndex;
      const statusClass = selected == null ? 'unanswered' : (correct ? 'correct' : 'wrong');
      const statusLabel = selected == null ? 'Unanswered' : (correct ? 'Correct' : 'Incorrect');
      return `
        <article class="review-item">
          <div class="review-meta">
            <span class="badge ${statusClass}">${statusLabel}</span>
            <span class="badge">${q.stack}</span>
            <span class="badge">Q${idx+1}</span>
          </div>
          <h4>${escapeHtml(q.prompt)}</h4>
          <p class="review-answer"><strong>Your answer:</strong> ${selected == null ? '—' : escapeHtml(q.options[selected])}</p>
          <p class="review-answer"><strong>Correct answer:</strong> ${escapeHtml(q.options[q.correctIndex])}</p>
          <p class="review-answer"><strong>Explanation:</strong> ${escapeHtml(q.explanation || '')}</p>
        </article>
      `;
    }).join('');
  }

  function retake(){
    clearInterval(state.timerHandle);
    showScreen('login');
    els.loginMessage.textContent = '';
    els.code.value = '';
  }

  els.loginForm.addEventListener('submit', startExam);
  els.prevBtn.addEventListener('click', () => move(-1));
  els.nextBtn.addEventListener('click', () => move(1));
  els.flagBtn.addEventListener('click', () => {
    state.flagged[state.currentIndex] = !state.flagged[state.currentIndex];
    renderQuestion();
  });
  els.submitBtn.addEventListener('click', () => submitExam(false));
  els.reviewBtn.addEventListener('click', () => {
    renderReview();
    showScreen('review');
  });
  els.retakeBtn.addEventListener('click', retake);
  els.backResultsBtn.addEventListener('click', () => showScreen('result'));

  populateCadres();
})();
