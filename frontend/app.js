'use strict';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = {token: sessionStorage.getItem('loop-token'), user: null, topics: [], sessions: [], session: null, register: false, epoch: 0, busy: false, counts: {}, editing: null};
const names = {learn: '전공 채팅', history: '학습 기록', experiments: '프롬프트 실험실', stats: '학습 통계', account: '내 계정'};
const statuses = {in_progress: '진행중', completed: '완료', stopped: '중단'};
let toastTimer;
function el(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
function notify(text, error = false) { const node = $('#toast'); node.textContent = text; node.className = error ? 'error-toast' : ''; node.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => node.hidden = true, error ? 7000 : 3500); }
function date(value) { return new Date(value).toLocaleString('ko-KR', {timeZone:'Asia/Seoul', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit'}); }
function empty(text) { return el('div', 'empty', text); }
function data(form) { return Object.fromEntries(new FormData(form)); }
function saveToken(token) { state.token = token; token ? sessionStorage.setItem('loop-token', token) : sessionStorage.removeItem('loop-token'); }
function logout() {
  saveToken(null); state.user = null; state.session = null; state.sessions = []; state.topics = []; state.epoch++;
  ['#chat-messages','#question-list','#experiment-result','#experiment-list','#history-list','#recent-sessions','#stat-summary','#stats-body'].forEach(selector => $(selector).replaceChildren());
  $('#experiment-result').hidden = true; $('#experiment-result').removeAttribute('data-id');
  ['#auth-form','#message-form','#experiment-form','#profile-form','#password-form','#session-edit-form','#delete-account-form'].forEach(selector => $(selector).reset());
  $$('dialog').forEach(dialog => dialog.close()); $('#auth-screen').hidden = false; $('#app-screen').hidden = true; $('#auth-error').textContent = '';
}
async function api(path, options = {}) {
  const headers = {...(state.token ? {Authorization: `Bearer ${state.token}`} : {}), ...(options.body ? {'Content-Type': 'application/json'} : {})};
  let response;
  try { response = await fetch(`/api${path}`, {...options, headers, body: options.body ? JSON.stringify(options.body) : undefined}); }
  catch { throw new Error('서버에 연결할 수 없습니다. 실행 상태를 확인하세요.'); }
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && state.token && !path.startsWith('/auth/')) logout();
    const detail = body.detail;
    throw new Error(Array.isArray(detail) ? detail.map(item => `${item.loc?.at(-1) || '입력값'}: ${item.msg}`).join(' / ') : detail || '요청을 처리하지 못했습니다. 다시 시도하세요.');
  }
  return body;
}
async function all(path) {
  const rows = [];
  for (let offset = 0;; offset += 100) { const page = await api(`${path}?offset=${offset}&limit=100`); rows.push(...page); if (page.length < 100) return rows; }
}
function action(button, task, busy = '처리 중…') {
  return async event => { event?.preventDefault(); if (button.disabled) return; button.disabled = true; const children = [...button.childNodes]; button.textContent = busy;
    try { await task(event); } catch (error) { notify(error.message, true); }
    finally { button.disabled = false; button.replaceChildren(...children); if (state.session) syncControls(); }
  };
}
function bindForm(id, task, busy) { const form = $(id); form.addEventListener('submit', action($('button[type="submit"]', form), () => task(form), busy)); }
function setAuthMode(register) {
  state.register = register; $('#register-fields').hidden = !register;
  $('#login-tab').classList.toggle('active', !register); $('#register-tab').classList.toggle('active', register);
  $('#auth-title').textContent = register ? '나만의 학습 루프 만들기' : '다시 만나 반가워요';
  $('#auth-description').textContent = register ? '작은 질문부터, 함께 성장을 시작해요.' : '로그인하고 나의 학습을 이어가세요.';
  $('#auth-submit').textContent = register ? '가입하고 시작하기 →' : '로그인 →';
  const password = $('#auth-form [name="password"]'); password.minLength = register ? 10 : 1; password.autocomplete = register ? 'new-password' : 'current-password';
  $$('#register-fields input').forEach(input => { input.disabled = !register; input.required = register; }); $('#auth-error').textContent = '';
}
$('#login-tab').onclick = () => setAuthMode(false); $('#register-tab').onclick = () => setAuthMode(true);
$('#demo-login').onclick = () => { setAuthMode(false); const form = $('#auth-form'); form.elements.user_id.value = 'demo_student'; form.elements.password.value = 'LoopDemo2026!'; form.requestSubmit(); };
$('#logout').onclick = logout;
bindForm('#auth-form', async form => {
  try { $('#auth-error').textContent = ''; const result = await api(state.register ? '/auth/register' : '/auth/login', {method:'POST', body: data(form)}); saveToken(result.access_token); state.user = result.user; await enterApp(); }
  catch (error) { $('#auth-error').textContent = error.message; }
});
function renderProfile() { $('#profile-name').textContent = state.user.name; $('#avatar').textContent = state.user.name.slice(0, 1); $('#account-id').value = state.user.user_id; $('#profile-form').elements.name.value = state.user.name; $('#profile-form').elements.email.value = state.user.email; }
async function enterApp() {
  const [topics, health] = await Promise.all([api('/topics'), api('/health')]); state.topics = topics;
  renderProfile(); showMode(health);
  $('#topic-select').replaceChildren(); $('#topic-cards').replaceChildren();
  const icons = ['▱', '⌘', '✧'];
  topics.forEach((topic, index) => {
    const option = el('option', '', topic.name); option.value = topic.topic_id; $('#topic-select').append(option);
    const card = el('button', 'topic-card'); card.type = 'button'; card.dataset.topic = topic.topic_id;
    card.append(el('span', 'topic-icon', icons[index % 3]), el('span', 'arrow', '↗'), el('h3', '', topic.name), el('p', '', topic.description || '새로운 주제를 학습해 보세요.'));
    card.onclick = () => { $('#topic-select').value = topic.topic_id; highlightTopic(); $('#session-form').elements.title.focus(); };
    $('#topic-cards').append(card);
  });
  const lab=el('button','topic-card');lab.type='button';lab.append(el('span','arrow','↗'),el('h3','','프롬프트 실험'),el('p','','같은 질문, 다른 지시. A/B 응답을 나란히 비교해 보세요.'));lab.onclick=()=>showPage('experiments').catch(error=>notify(error.message,true));$('#topic-cards').append(lab);
  $('#topic-select').value = state.topics.find(topic=>topic.name==='인공지능')?.topic_id || state.topics[0]?.topic_id;
  highlightTopic(); $('#auth-screen').hidden = true; $('#app-screen').hidden = false; resetLearning(); await showPage('learn');
}
function showMode(health) {
  const badge = $('#mode-badge'); badge.classList.remove('warn'); badge.title = '';
  if (health.ai_provider === 'demo') { badge.textContent = '데모 모드 · 고정 예시 응답'; badge.classList.add('warn'); badge.title = '실제 AI 대화는 서버에 AI_PROVIDER=gemini 설정이 필요합니다.'; return; }
  badge.textContent = `Gemini · ${health.ai_model} 확인 중`;
  // models.get check only (no generation cost); explains a wrong key/model before the first question.
  api('/ai/status').then(status => { badge.textContent = status.ready ? `Gemini · ${status.model}` : 'Gemini 설정 확인 필요'; badge.title = status.message || ''; if (!status.ready) { badge.classList.add('warn'); notify(status.message, true); } }).catch(() => {});
}
function highlightTopic() { $$('.topic-card').forEach(card => card.classList.toggle('selected', card.dataset.topic === $('#topic-select').value)); window.LoopGuide.select($('#topic-select').value); }
$('#topic-select').onchange = highlightTopic;
async function showPage(page) {
  if (page !== 'learn') state.epoch++;
  $$('.page').forEach(section => section.hidden = section.id !== `page-${page}`);
  $$('.nav-item[data-page]').forEach(button => button.classList.toggle('active', button.dataset.page === page));
  $('#breadcrumb').textContent = `LOOP AI / ${names[page]}`;
  if (page === 'learn' && !state.session) await refreshSessions();
  if (page === 'history') await refreshSessions();
  if (page === 'experiments') await refreshExperiments();
  if (page === 'stats') await refreshStats();
  if (page === 'account') renderProfile();
}
$$('[data-page]').forEach(button => button.onclick = () => (button.dataset.page === 'learn' && state.session ? selectSession(state.session.session_id) : showPage(button.dataset.page)).catch(error => notify(error.message, true)));
function counts(session) { return `메시지 ${session.message_count ?? 0}개 · 문제 ${session.question_count ?? 0}개 · 풀이 ${session.attempt_count ?? 0}회`; }
function sessionRow(session) {
  const row = el('div', 'session-row'); const button = el('button', 'session-open'); button.type = 'button';
  button.append(el('span', 'tag', session.topic_name), el('strong', '', session.title), el('small', '', `${date(session.last_activity || session.started_at)} · ${counts(session)}`));
  button.onclick = () => selectSession(session.session_id).catch(error => notify(error.message, true));
  const edit = el('button', 'icon-button', '수정'); edit.type = 'button'; edit.setAttribute('aria-label', `${session.title} 제목·상태 수정`); edit.onclick = () => openEdit(session);
  const remove = el('button', 'icon-button', '삭제'); remove.type = 'button'; remove.setAttribute('aria-label', `${session.title} 삭제`); remove.onclick = action(remove, () => deleteSession(session), '삭제 중…');
  row.append(button, el('span', `status-label ${session.status}`, statuses[session.status]), edit, remove); return row;
}
async function deleteSession(session) {
  if (!confirm(`'${session.title}' 학습을 삭제할까요?\n\n함께 삭제되는 기록: ${counts(session)}\n삭제 후에는 복구할 수 없습니다.`)) return;
  await api(`/sessions/${session.session_id}`, {method:'DELETE'});
  if (state.session?.session_id === session.session_id) resetLearning();
  await refreshSessions(); if (!$('#page-stats').hidden) await refreshStats(); notify('학습 기록을 삭제했습니다.');
}
function openEdit(session) { state.editing = session; const form = $('#session-edit-form'); form.elements.title.value = session.title; form.elements.status.value = session.status; $('#session-dialog').showModal(); }
async function refreshSessions() {
  state.sessions = await all('/sessions'); $('#recent-sessions').replaceChildren(...state.sessions.slice(0, 5).map(sessionRow));
  $('#history-list').replaceChildren(...state.sessions.map(sessionRow)); $('#history-count').textContent = `전체 ${state.sessions.length}개의 학습 기록`;
  if (!state.sessions.length) { $('#recent-sessions').append(empty('아직 학습 기록이 없어요. 위에서 주제를 고르고 첫 번째 학습 루프를 시작해 보세요.')); $('#history-list').append(empty('학습을 시작하면 대화와 풀이 기록이 이곳에 차곡차곡 쌓입니다.')); }
}
function resetLearning() { state.session = null; state.epoch++; $('#learning-setup').hidden = false; $('#learning-active').hidden = true; window.LoopGuide.sync(false); }
$('#back-to-topics').onclick = () => { resetLearning(); refreshSessions().catch(error => notify(error.message, true)); };
bindForm('#session-form', async form => { const values = data(form); const session = await api('/sessions', {method:'POST', body:{...values, topic_id:Number(values.topic_id)}}); form.elements.title.value = ''; await selectSession(session.session_id); $('#message-input').focus(); notify('새로운 학습을 시작했습니다. 궁금한 개념을 질문해 보세요.'); });
function renderHeader() {
  const session = state.session; $('#session-topic').textContent = session.topic_name; $('#session-title').textContent = session.title;
  $('#session-date').textContent = `${date(session.started_at)} 시작 · ${statuses[session.status]} · ${counts(state.counts)}`;
}
function syncControls() {
  const enabled = state.session?.status === 'in_progress' && !state.busy;
  $$('#message-form textarea, #message-form button, #generate-question, .assist-bar button').forEach(control => control.disabled = !enabled);
  $$('.answer-form input, .answer-form button').forEach(control => control.disabled = !enabled);
  $('#inactive-note').hidden = !state.session || state.session.status === 'in_progress';
}
async function selectSession(id) {
  const epoch = ++state.epoch;
  const [session, messages, questions] = await Promise.all([api(`/sessions/${id}`), all(`/sessions/${id}/messages`), all(`/sessions/${id}/questions`)]);
  const attempts = await Promise.all(questions.map(question => all(`/questions/${question.question_id}/attempts`)));
  if (epoch !== state.epoch || !state.token) return;
  state.session = session; state.busy = false; state.counts = {message_count: messages.length, question_count: questions.length, attempt_count: attempts.flat().length};
  await showPage('learn'); $('#learning-setup').hidden = true; $('#learning-active').hidden = false;
  window.LoopGuide.select(session.topic_id); window.LoopGuide.sync(true, questions.length > 0);
  renderHeader(); renderChat(messages); renderQuestions(questions, attempts); syncControls();
}
// Minimal, safe Markdown: built from DOM nodes and textContent only (no innerHTML).
function inline(text) {
  const fragment = document.createDocumentFragment(); const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g; let last = 0, match;
  while ((match = pattern.exec(text))) { fragment.append(text.slice(last, match.index)); const token = match[0]; fragment.append(token[0] === '`' ? el('code', '', token.slice(1, -1)) : el('strong', '', token.slice(2, -2))); last = pattern.lastIndex; }
  fragment.append(text.slice(last)); return fragment;
}
function rich(text) {
  const root = el('div', 'message-content rich'); const lines = text.split('\n'); let list = null, paragraph = [];
  const flush = () => { if (!paragraph.length) return; const p = el('p'); paragraph.forEach((line, index) => { if (index) p.append(el('br')); p.append(inline(line)); }); root.append(p); paragraph = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) { flush(); list = null; const code = []; i++; while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]); const pre = el('pre'); pre.append(el('code', '', code.join('\n'))); root.append(pre); continue; }
    const heading = line.match(/^#{1,4}\s+(.*)/), bullet = line.match(/^\s*[-*•]\s+(.*)/), number = line.match(/^\s*(\d+)[.)]\s+(.*)/);
    if (heading) { flush(); list = null; const h = el('strong', 'md-heading'); h.append(inline(heading[1])); root.append(h); continue; }
    if (bullet || number) { flush(); const tag = bullet ? 'UL' : 'OL'; if (!list || list.tagName !== tag) { list = el(tag.toLowerCase()); if (number) list.start = Number(number[1]); root.append(list); } const item = el('li'); item.append(inline(bullet ? bullet[1] : number[2])); list.append(item); continue; }
    list = null; if (!line.trim()) flush(); else paragraph.push(line);
  }
  flush(); return root;
}
function renderMessage(message) {
  const node = el('article', `message ${message.role}`); const demo = message.role === 'assistant' && message.content.startsWith('[데모');
  node.append(el('span', 'message-name', message.role === 'user' ? '나' : demo ? '✧ LOOP AI · 데모 고정 응답' : '✧ LOOP AI'),
    message.role === 'user' ? el('div', 'message-content', message.content) : rich(message.content), el('span', 'message-time', date(message.created_at)));
  return node;
}
const assists = [['easier', '더 쉽게 설명하기'], ['example', '예시 보여주기'], ['summary', '핵심 내용 요약하기'], ['practice', '연습문제 만들기'], ['next', '이어서 질문하기']];
function assistBar() {
  const bar = el('div', 'assist-bar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '학습 보조 기능');
  assists.forEach(([key, label]) => { const button = el('button', 'chip', label); button.type = 'button';
    button.onclick = key === 'practice' ? () => $('#generate-question').click() : action(button, () => sendAI(`[${label}]`, {path: 'assist', body: {action: key}}), '생성 중…');
    bar.append(button); });
  return bar;
}
function renderChat(messages) {
  const box = $('#chat-messages'); box.replaceChildren(...messages.map(renderMessage));
  if (!messages.length) box.append(el('div', 'chat-welcome', `안녕하세요, ${state.session.topic_name} 학습 튜터입니다.\n궁금한 개념을 자유롭게 질문해 보세요. 예: "${hints[state.session.topic_name] || '이 개념이 왜 필요한지 설명해 줘'}"`));
  placeAssist(); box.scrollTop = box.scrollHeight;
}
const hints = {'데이터베이스': '데이터베이스 정규화가 뭐야?', 'Python': '리스트와 튜플의 차이는?', '인공지능': '과적합이 뭐야?'};
function placeAssist() { $('.assist-bar')?.remove(); const last = [...$$('#chat-messages .message.assistant')].at(-1); if (last && state.session.status === 'in_progress') last.append(assistBar()); }
// Shows the learner's turn immediately with a live "generating" indicator; nothing is
// stored server-side unless Gemini succeeds, so a failure removes the pending bubble.
async function sendAI(text, request) {
  const id = state.session.session_id, box = $('#chat-messages'); state.busy = true; syncControls();
  $('.chat-welcome', box)?.remove(); $('.assist-bar', box)?.remove(); $$('.chat-error', box).forEach(node => node.remove());
  const pending = renderMessage({role: 'user', content: text, created_at: new Date().toISOString()}); pending.classList.add('pending');
  const typing = el('div', 'typing'); typing.setAttribute('role', 'status'); const started = Date.now();
  const tick = () => typing.textContent = `LOOP AI가 답변을 생성하고 있어요 · ${Math.round((Date.now() - started) / 1000)}초`; tick(); const timer = setInterval(tick, 1000);
  box.append(pending, typing); box.scrollTop = box.scrollHeight;
  try {
    const result = await api(`/sessions/${id}/${request.path}`, {method: 'POST', body: request.body});
    if (state.session?.session_id !== id) return;
    pending.replaceWith(renderMessage(result.user_message)); typing.replaceWith(renderMessage(result.assistant_message));
    state.counts.message_count += 2; renderHeader(); return result;
  } catch (error) {
    pending.remove(); typing.replaceWith(el('div', 'chat-error', `응답을 받지 못해 저장하지 않았어요.\n${error.message}`)); throw error;
  } finally {
    clearInterval(timer); typing.remove(); state.busy = false; if (state.session?.session_id === id) { placeAssist(); syncControls(); box.scrollTop = box.scrollHeight; }
  }
}
bindForm('#message-form', async form => { const content = form.elements.content.value.trim(); if (!content) return; form.reset(); try { await sendAI(content, {path: 'messages', body: {content}}); } catch (error) { form.elements.content.value = content; throw error; } });
$('#message-input').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('#message-form').requestSubmit(); } });
async function loadQuestions(id) {
  const questions = await all(`/sessions/${id}/questions`); const attempts = await Promise.all(questions.map(question => all(`/questions/${question.question_id}/attempts`)));
  if (state.session?.session_id !== id) return;
  state.counts.question_count = questions.length; state.counts.attempt_count = attempts.flat().length; renderHeader(); renderQuestions(questions, attempts); syncControls();
}
function renderQuestions(questions, attempts) {
  $('#question-list').replaceChildren(...questions.map((question, i) => renderQuestion(question, attempts[i], i === questions.length - 1)));
  if (!questions.length) $('#question-list').append(el('div', 'chat-welcome', '아직 연습문제가 없어요.\nAI와 대화한 뒤 버튼을 누르면 대화 내용을 바탕으로 문제를 만들어요.'));
}
$('#generate-question').onclick = action($('#generate-question'), async () => {
  const id = state.session.session_id; state.busy = true; syncControls();
  try { await api(`/sessions/${id}/questions`, {method:'POST'}); } finally { state.busy = false; syncControls(); }
  if (state.session?.session_id !== id) return;
  await loadQuestions(id); window.LoopGuide.sync(true, true); $('#question-list .question-card:last-child')?.scrollIntoView({block: 'nearest', behavior: 'smooth'}); notify('대화 내용을 바탕으로 연습문제를 만들었습니다.');
}, '문제 만드는 중…');
function renderQuestion(question, attempts, last) {
  const node = el('article', 'question-card'); node.append(el('h3', '', `QUESTION ${question.question_id}`), el('p', 'question-text', question.content));
  const form = el('form', 'answer-form'); const label = el('label', 'sr-only', `문제 ${question.question_id} 답안`); const input = el('textarea'); input.name = 'submitted_answer'; input.required = true; input.maxLength = 8000; input.rows = 2; input.placeholder = '답안을 입력해 주세요'; input.id = `answer-${question.question_id}`; label.htmlFor = input.id;
  const button = el('button', 'primary', '답안 제출 →'); button.type = 'submit'; form.append(label, input, button);
  const id = state.session.session_id;
  form.onsubmit = action(button, async () => { const result = await api(`/questions/${question.question_id}/attempts`, {method:'POST', body:data(form)}); await loadQuestions(id); notify(result.is_correct ? '정답입니다! 풀이와 피드백을 저장했어요.' : '피드백을 확인하고 다시 도전해 보세요. 풀이를 저장했어요.'); }, '채점 중…'); node.append(form);
  attempts.forEach((attempt, index) => { const item = el('div', `attempt ${attempt.is_correct ? '' : 'wrong'}`); item.append(el('strong', '', `${attempt.is_correct === null ? '◷ 채점 대기' : attempt.is_correct ? '✓ 정답' : '↻ 오답 · 다시 도전'} · ${index + 1}번째 제출`), el('p', '', `제출: ${attempt.submitted_answer}`), el('p', 'feedback', attempt.ai_feedback || '피드백을 기다리고 있어요.'), el('small', '', date(attempt.submitted_at))); node.append(item); });
  if (question.answer) { const reveal = el('details', 'reveal'); reveal.append(el('summary', '', '모범 답안과 해설 보기'), el('p', '', `모범 답안: ${question.answer}`), el('p', '', question.explanation || '')); node.append(reveal); }
  if (last && attempts.length && state.session.status === 'in_progress') { const next = el('button', 'text-button', '새로운 문제로 이어서 학습 →'); next.type = 'button'; next.onclick = () => $('#generate-question').click(); node.append(next); }
  return node;
}
$('#edit-session').onclick = () => openEdit(state.session);
$('#delete-session').onclick = action($('#delete-session'), () => deleteSession({...state.session, ...state.counts}), '삭제 중…');
$('#cancel-edit').onclick = () => $('#session-dialog').close();
bindForm('#session-edit-form', async form => {
  const id = state.editing.session_id; const updated = await api(`/sessions/${id}`, {method:'PATCH', body:data(form)}); $('#session-dialog').close();
  if (state.session?.session_id === id) { state.session = {...state.session, ...updated}; renderHeader(); placeAssist(); await loadQuestions(id); }
  await refreshSessions(); notify('제목과 학습상태를 저장했습니다.');
});
bindForm('#experiment-form', async form => { const result = await api('/experiments', {method:'POST', body:data(form)}); renderExperiment(result); await refreshExperiments(); notify('A/B 결과를 함께 저장했습니다.'); }, 'A/B 응답 생성 중…');
async function refreshExperiments() {
  const rows = await all('/experiments'); $('#experiment-list').replaceChildren(...rows.map(experiment => { const row = el('div', 'session-row'); const button = el('button', 'session-open'); button.type = 'button'; button.append(el('span', 'tag', 'A/B 비교'), el('strong', '', experiment.question), el('small', '', `${date(experiment.created_at)} · 실험 #${experiment.experiment_id}`)); button.onclick = action(button, async () => { renderExperiment(await api(`/experiments/${experiment.experiment_id}`)); });
    const remove = el('button', 'icon-button', '삭제'); remove.type = 'button'; remove.setAttribute('aria-label', `실험 ${experiment.experiment_id} 삭제`); remove.onclick = action(remove, async () => { if (!confirm('이 실험과 A/B 결과를 삭제할까요?')) return; await api(`/experiments/${experiment.experiment_id}`, {method:'DELETE'}); if ($('#experiment-result').dataset.id === String(experiment.experiment_id)) $('#experiment-result').hidden = true; await refreshExperiments(); notify('실험을 삭제했습니다.'); }); row.append(button, remove); return row; }));
  if (!rows.length) $('#experiment-list').append(empty('아직 실험이 없어요. 같은 질문에 서로 다른 지시를 적용해 보세요.'));
}
function renderExperiment(experiment) {
  const root = $('#experiment-result'); root.hidden = false; root.dataset.id = experiment.experiment_id;
  const heading = el('div', 'result-heading'); heading.append(el('h2', '', 'A/B 비교 결과'), el('span', 'tag pale', `저장 완료 · 실험 #${experiment.experiment_id}`));
  const grid = el('div', 'result-grid'); experiment.results.forEach(result => { const card = el('article', 'card result-card'); const title = el('h3'); const demo = result.response.startsWith('[데모'); title.append(el('span', `variant ${result.variant === 'B' ? 'green' : ''}`, result.variant), document.createTextNode(`설정 ${result.variant}`), el('span', `tag pale source ${demo ? 'demo' : ''}`, demo ? '데모 고정 응답' : 'Gemini 생성 응답')); const text = rich(result.response); text.className = 'result-text rich'; card.append(title, el('p', 'result-prompt', result.prompt), text); grid.append(card); }); root.replaceChildren(heading, el('p', 'experiment-question', experiment.question), grid);
}
async function refreshStats() {
  const rows = await api('/stats'); const total = key => rows.reduce((sum, row) => sum + row[key], 0); const count = total('attempt_count');
  const cards = [['전체 학습', `${total('session_count')}회`, '지금까지 시작한 학습 세션'], ['AI에게 한 질문', `${total('message_count')}회`, '보조 기능 요청을 포함한 질문 수'], ['문제 풀이', `${count}회`, '다시 도전한 제출까지 모두 기록'], ['나의 정답률', count ? `${(100 * total('correct_count') / count).toFixed(1)}%` : '—', '전체 제출을 기준으로 계산']];
  $('#stat-summary').replaceChildren(...cards.map(([label, value, footnote]) => { const card = el('div', 'card summary-card'); card.append(el('span', '', label), el('strong', 'summary-value', value), el('small', '', footnote)); return card; }));
  $('#stats-body').replaceChildren(...rows.map(row => { const tr = el('tr'); [row.topic_name, `${row.session_count}회`, `${row.attempt_count}회`, `${row.correct_count}개`].forEach(value => tr.append(el('td', '', value))); const cell = el('td'); const inner = el('div', 'accuracy-cell'); inner.append(el('span', '', row.accuracy === null ? '풀이 없음' : `${row.accuracy}%`)); const progress = el('progress'); progress.max = 100; progress.value = Number(row.accuracy || 0); progress.setAttribute('aria-label', `${row.topic_name} 정답률`); inner.append(progress); cell.append(inner); tr.append(cell); return tr; }));
}
bindForm('#profile-form', async form => { state.user = await api('/users/me', {method:'PATCH', body:data(form)}); renderProfile(); notify('회원 정보를 저장했습니다.'); });
bindForm('#password-form', async form => { await api('/users/me/password', {method:'PUT', body:data(form)}); form.reset(); logout(); notify('비밀번호를 변경했습니다. 다시 로그인하세요.'); });
$('#delete-account').onclick = () => $('#delete-account-dialog').showModal();
$('#cancel-delete-account').onclick = () => { $('#delete-account-dialog').close(); $('#delete-account-form').reset(); };
bindForm('#delete-account-form', async form => { await api('/users/me', {method:'DELETE', body:data(form)}); $('#delete-account-dialog').close(); form.reset(); logout(); notify('계정과 모든 학습 기록을 삭제했습니다.'); });
$('#practice-slot').append($('.practice-panel'));
window.LoopGuide.init();window.LoopGuide.sync(false);
document.addEventListener('loop-guide-topic',event=>{if(!state.session){$('#topic-select').value=event.detail.topicId;highlightTopic();}});
setAuthMode(false);
if (state.token) { api('/users/me').then(async user => { state.user = user; await enterApp(); }).catch(error => { logout(); notify(error.message, true); }); }
