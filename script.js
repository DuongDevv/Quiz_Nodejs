"use strict";

import { questionPools } from "./data.js";

const getSessionKey = (subject) => `quiz_${subject}_session_v2`;
const getFreqKey = (subject) => `quiz_${subject}_frequencies_v1`;
const LAST_SUBJECT_KEY = "quiz_last_subject_v1";

let state = null;

const DOM = {
  setupContainer: document.getElementById("setup-container"),
  customNumInput: document.getElementById("custom-num-input"),
  startCustomBtn: document.getElementById("start-custom-btn"),
  startMaxBtn: document.getElementById("start-max-btn"),
  quizContainer: document.getElementById("quiz-container"),
  resultContainer: document.getElementById("result-container"),

  navigator: document.getElementById("navigator"),
  progressText: document.getElementById("progress-text"),
  chapterBadge: document.getElementById("chapter-badge"),
  currentBadge: document.getElementById("current-badge"),
  questionText: document.getElementById("question"),
  optionsContainer: document.getElementById("options"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  submitBtn: document.getElementById("submit-btn"),
  scoreDisplay: document.getElementById("score-display"),
  resetQuizBtn: document.getElementById("reset-quiz-btn"),
  restartResultBtn: document.getElementById("restart-result-btn"),
};

// TIME: O(N) via Fisher-Yates. SPACE: O(N) for deep clone.
const shuffleOptions = (qData) => {
  const mappedOpts = qData.opts.map((text, idx) => ({
    text,
    isCorrect: idx === qData.ans,
  }));

  for (let i = mappedOpts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mappedOpts[i], mappedOpts[j]] = [mappedOpts[j], mappedOpts[i]];
  }

  const newAnsIdx = mappedOpts.findIndex((opt) => opt.isCorrect);

  // PERF: Deep clone the question object to avoid mutating the original `questionPool`
  return {
    ...qData,
    opts: mappedOpts.map((opt) => opt.text),
    ans: newAnsIdx,
  };
};

const generateQuizSet = (limit, subject) => {
  const FREQ_KEY = getFreqKey(subject);
  const questionPool = questionPools[subject];
  const freqs = JSON.parse(localStorage.getItem(FREQ_KEY) || "{}");

  const shuffledPool = [...questionPool].sort((a, b) => {
    const fa = freqs[a.q] || 0;
    const fb = freqs[b.q] || 0;
    if (fa === fb) return Math.random() - 0.5;
    return fa - fb;
  });

  const actualLimit = Math.min(limit, questionPool.length);

  // HACK: Apply Option Shuffle during Quiz Generation phase.
  const selected = shuffledPool
    .slice(0, actualLimit)
    .map((q) => shuffleOptions(q));

  selected.forEach((q) => {
    freqs[q.q] = (freqs[q.q] || 0) + 1;
  });
  localStorage.setItem(FREQ_KEY, JSON.stringify(freqs));

  return selected;
};

const initSession = (limit, subject) => {
  const activeQuestions = generateQuizSet(limit, subject);
  state = {
    subject: subject,
    questions: activeQuestions,
    currentIdx: 0,
    userAnswers: new Array(activeQuestions.length).fill(null),
    isCompleted: false,
  };
  localStorage.setItem(LAST_SUBJECT_KEY, subject);
  persistSession();
  switchView("QUIZ");
  bootstrapQuizUI();
};

const loadSession = () => {
  try {
    const lastSubject = localStorage.getItem(LAST_SUBJECT_KEY);
    if (!lastSubject) return false;

    const SESSION_KEY = getSessionKey(lastSubject);
    const stored = localStorage.getItem(SESSION_KEY);
    if (!stored) return false;
    state = JSON.parse(stored);
    if (!state.questions || !state.userAnswers || !state.subject) return false;
    if (state.subject !== lastSubject) return false;
    return true;
  } catch (e) {
    console.error("Không thể tải phiên làm việc:", e);
    return false;
  }
};

const persistSession = () => {
  if (state && state.subject) {
    const SESSION_KEY = getSessionKey(state.subject);
    localStorage.setItem(SESSION_KEY, JSON.stringify(state));
  }
};

const clearSession = () => {
  if (state && state.subject) {
    const SESSION_KEY = getSessionKey(state.subject);
    localStorage.removeItem(SESSION_KEY);
  }
  localStorage.removeItem(LAST_SUBJECT_KEY);
  state = null;
  location.reload();
};

const switchView = (viewName) => {
  DOM.setupContainer.classList.add("hidden");
  DOM.quizContainer.classList.add("hidden");
  DOM.resultContainer.classList.add("hidden");

  if (viewName === "SETUP") DOM.setupContainer.classList.remove("hidden");
  if (viewName === "QUIZ") DOM.quizContainer.classList.remove("hidden");
  if (viewName === "RESULT") DOM.resultContainer.classList.remove("hidden");
};

const bootstrapQuizUI = () => {
  initNavigator();
  if (state.isCompleted) {
    switchView("RESULT");
    renderResult();
  } else {
    renderQuestion();
  }
};

const initNavigator = () => {
  DOM.navigator.innerHTML = "";
  state.questions.forEach((_, idx) => {
    const btn = document.createElement("button");
    btn.id = `nav-btn-${idx}`;
    btn.textContent = idx + 1;
    btn.onclick = () => jumpToQuestion(idx);
    DOM.navigator.appendChild(btn);
  });
};

const updateNavigatorUI = () => {
  let answeredCount = 0;
  state.questions.forEach((_, idx) => {
    const btn = document.getElementById(`nav-btn-${idx}`);
    const ans = state.userAnswers[idx];

    let baseClass =
      "flex-shrink-0 w-10 h-10 rounded-xl font-semibold text-sm transition-all duration-200 border-2 ";

    if (ans !== null) {
      answeredCount++;
      const isCorrect = ans === state.questions[idx].ans;
      baseClass += isCorrect
        ? "border-green-500 bg-green-500 text-white"
        : "border-red-500 bg-red-500 text-white";
      if (idx === state.currentIdx) baseClass += " ring-4 ring-indigo-100";
    } else {
      baseClass +=
        idx === state.currentIdx
          ? "border-indigo-600 bg-indigo-50 text-indigo-600"
          : "border-slate-200 bg-white text-slate-500 hover:border-slate-300";
    }
    btn.className = baseClass;
  });

  DOM.progressText.textContent = `${answeredCount}/${state.questions.length} hoàn thành`;

  if (answeredCount === state.questions.length && !state.isCompleted) {
    DOM.nextBtn.classList.add("hidden");
    DOM.submitBtn.classList.remove("hidden");
  }
};

const renderQuestion = () => {
  const qData = state.questions[state.currentIdx];
  const currentAns = state.userAnswers[state.currentIdx];

  DOM.chapterBadge.textContent = qData.chapter;
  DOM.currentBadge.textContent = `Câu ${state.currentIdx + 1} / ${state.questions.length}`;
  DOM.questionText.textContent = qData.q;

  DOM.optionsContainer.innerHTML = "";

  qData.opts.forEach((opt, idx) => {
    const isSelected = currentAns === idx;
    const isCorrectAns = qData.ans === idx;
    const isLocked = currentAns !== null;

    const btn = document.createElement("button");
    btn.disabled = isLocked;

    let btnStyle = `w-full text-left p-4 sm:p-5 rounded-2xl border-2 transition-all duration-200 font-medium leading-relaxed focus:outline-none `;
    let indicatorStyle = `flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors `;
    let iconHTML = "";

    if (!isLocked) {
      btnStyle += `border-slate-100 bg-white hover:border-indigo-200 hover:bg-indigo-50 text-slate-700 group`;
      indicatorStyle += `border-slate-300 group-hover:border-indigo-400`;
    } else {
      if (isCorrectAns) {
        btnStyle += `border-green-500 bg-green-50 text-green-900`;
        indicatorStyle += `border-green-500 bg-green-500`;
        iconHTML = `<svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>`;
      } else if (isSelected) {
        btnStyle += `border-red-400 bg-red-50 text-red-900`;
        indicatorStyle += `border-red-400 bg-red-400`;
        iconHTML = `<svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M6 18L18 6M6 6l12 12"></path></svg>`;
      } else {
        btnStyle += `border-slate-100 bg-slate-50 text-slate-400 opacity-60`;
        indicatorStyle += `border-slate-200`;
      }
      btn.style.cursor = "default";
    }

    btn.className = btnStyle;
    btn.innerHTML = `<div class="flex items-start gap-4"><div class="${indicatorStyle}">${iconHTML}</div><span class="whitespace-pre-wrap">${opt}</span></div>`;

    if (!isLocked) btn.onclick = () => handleSelect(idx);
    DOM.optionsContainer.appendChild(btn);
  });

  DOM.prevBtn.disabled = state.currentIdx === 0;
  if (!state.isCompleted)
    DOM.nextBtn.disabled = state.currentIdx === state.questions.length - 1;

  updateNavigatorUI();
  persistSession();
};

const handleSelect = (idx) => {
  if (state.userAnswers[state.currentIdx] !== null) return;
  state.userAnswers[state.currentIdx] = idx;
  renderQuestion();
};

const jumpToQuestion = (idx) => {
  state.currentIdx = idx;
  renderQuestion();
};

const renderResult = () => {
  const score = state.userAnswers.reduce((acc, currAns, idx) => {
    return acc + (currAns === state.questions[idx].ans ? 1 : 0);
  }, 0);
  DOM.scoreDisplay.textContent = `${score}/${state.questions.length}`;
};

const finishQuiz = () => {
  state.isCompleted = true;
  persistSession();
  switchView("RESULT");
  renderResult();
};

const showQuestionCountSetup = (subject, originalChildren) => {
  const questionPool = questionPools[subject];

  // Ẩn phần chọn môn học
  document.getElementById("subject-selection-container").remove();

  // Hiện lại các element cài đặt số câu hỏi
  originalChildren.forEach((child) => child.classList.remove("hidden"));

  // Cập nhật UI cho môn học đã chọn
  const subjectName = subject.charAt(0).toUpperCase() + subject.slice(1);
  const setupTitle = DOM.setupContainer.querySelector("h2");
  if (setupTitle) setupTitle.textContent = `Môn: ${subjectName}`;

  DOM.customNumInput.max = questionPool.length;
  DOM.customNumInput.placeholder = `Nhập số câu (Tối đa: ${questionPool.length})`;
  DOM.startMaxBtn.textContent = `Làm tất cả (${questionPool.length} câu)`;

  DOM.startCustomBtn.onclick = () => {
    let val = parseInt(DOM.customNumInput.value, 10);
    if (isNaN(val) || val < 1) val = 10; // Mặc định 10 câu nếu không hợp lệ
    if (val > questionPool.length) val = questionPool.length;
    initSession(val, subject);
  };

  DOM.startMaxBtn.onclick = () => initSession(questionPool.length, subject);

  // Thêm nút quay lại
  const backButton = document.createElement("button");
  backButton.textContent = "‹ Quay lại chọn môn";
  backButton.className =
    "block mx-auto mt-6 text-sm text-slate-600 hover:text-indigo-600 font-medium";
  backButton.onclick = () => {
    location.reload();
  };
  DOM.setupContainer.appendChild(backButton);
};

const initSetupUI = () => {
  // Ẩn các element cài đặt số câu hỏi ban đầu
  const setupChildren = [...DOM.setupContainer.children];
  setupChildren.forEach((child) => child.classList.add("hidden"));

  // Tạo và hiển thị phần chọn môn học
  const subjectContainer = document.createElement("div");
  subjectContainer.id = "subject-selection-container";
  subjectContainer.className = "text-center";

  const mainTitle = document.createElement("h2");
  mainTitle.className = "text-2xl font-bold mb-6 text-slate-800";
  mainTitle.textContent = "Chọn một môn học để bắt đầu";
  subjectContainer.appendChild(mainTitle);

  const buttonGrid = document.createElement("div");
  buttonGrid.className = "grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md mx-auto";

  Object.keys(questionPools).forEach((subjectKey) => {
    const button = document.createElement("button");
    button.className =
      "p-6 bg-white border-2 border-slate-200 rounded-xl font-semibold text-slate-700 hover:border-indigo-500 hover:text-indigo-600 transition-all duration-200 shadow-sm hover:shadow-md";
    const subjectName = subjectKey.charAt(0).toUpperCase() + subjectKey.slice(1);
    button.textContent = `Thi ${subjectName}`;
    button.onclick = () => showQuestionCountSetup(subjectKey, setupChildren);
    buttonGrid.appendChild(button);
  });

  subjectContainer.appendChild(buttonGrid);
  DOM.setupContainer.appendChild(subjectContainer);
};

DOM.prevBtn.addEventListener("click", () => {
  if (state.currentIdx > 0) jumpToQuestion(state.currentIdx - 1);
});
DOM.nextBtn.addEventListener("click", () => {
  if (state.currentIdx < state.questions.length - 1)
    jumpToQuestion(state.currentIdx + 1);
});
DOM.submitBtn.addEventListener("click", finishQuiz);
DOM.resetQuizBtn.addEventListener("click", clearSession);
DOM.restartResultBtn.addEventListener("click", clearSession);

if (loadSession()) {
  switchView(state.isCompleted ? "RESULT" : "QUIZ");
  bootstrapQuizUI();
} else {
  switchView("SETUP");
  initSetupUI();
}
