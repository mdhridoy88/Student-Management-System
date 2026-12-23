/**
 * ResultLedger — Students Result Management System
 * Pure Vanilla JavaScript with LocalStorage persistence.
 * Zero external libraries or backend servers required.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'resultledger_data_v1';
  const EXAMS = ['Final Exam', 'Mid Term'];
  const PASS_PERCENT = 33;

  // Application state loaded from LocalStorage
  let state = loadState();
  let activeView = 'dashboard';
  let dashboardExam = 'Final Exam';
  let resultExam = 'Final Exam';
  let selectedStudentId = '';
  let selectedMarksExam = 'Final Exam';
  let pendingConfirmAction = null;
  let activeSheet = null; // { studentId, exam }

  // =========================================================================
  // 1. Default Demo Data & LocalStorage Helpers
  // =========================================================================

  function createSampleData() {
    return {
      darkMode: false,
      subjects: [
        { id: 'sub_math', name: 'Mathematics', fullMarks: 100 },
        { id: 'sub_eng', name: 'English', fullMarks: 100 },
        { id: 'sub_sci', name: 'Science', fullMarks: 100 },
        { id: 'sub_his', name: 'History', fullMarks: 100 },
        { id: 'sub_cs', name: 'Computer Science', fullMarks: 100 },
      ],
      students: [
        {
          id: 'stu_01',
          roll: '101',
          className: 'Class 10',
          name: 'Aarav Sharma',
          fatherName: 'Rajesh Sharma',
        },
        {
          id: 'stu_02',
          roll: '102',
          className: 'Class 10',
          name: 'Nusrat Jahan',
          fatherName: 'Kamrul Hasan',
        },
        {
          id: 'stu_03',
          roll: '103',
          className: 'Class 10',
          name: 'Rohan Das',
          fatherName: 'Dipak Das',
        },
        {
          id: 'stu_04',
          roll: '104',
          className: 'Class 10',
          name: 'Ananya Roy',
          fatherName: 'Subir Roy',
        },
      ],
      // Structure: marks[studentId][examName][subjectId] = number
      marks: {
        stu_01: {
          'Final Exam': {
            sub_math: 92,
            sub_eng: 86,
            sub_sci: 89,
            sub_his: 81,
            sub_cs: 95,
          },
          'Mid Term': {
            sub_math: 88,
            sub_eng: 82,
            sub_sci: 85,
            sub_his: 76,
            sub_cs: 91,
          },
        },
        stu_02: {
          'Final Exam': {
            sub_math: 74,
            sub_eng: 81,
            sub_sci: 68,
            sub_his: 72,
            sub_cs: 79,
          },
          'Mid Term': {
            sub_math: 69,
            sub_eng: 75,
            sub_sci: 63,
            sub_his: 70,
            sub_cs: 74,
          },
        },
        stu_03: {
          'Final Exam': {
            sub_math: 26, // Below pass mark -> FAIL result demo
            sub_eng: 58,
            sub_sci: 52,
            sub_his: 61,
            sub_cs: 65,
          },
          'Mid Term': {
            sub_math: 41,
            sub_eng: 55,
            sub_sci: 48,
            sub_his: 59,
            sub_cs: 60,
          },
        },
        // stu_04 intentionally has no marks so PENDING status can be tested immediately
      },
    };
  }

  function isValidState(candidate) {
    return (
      candidate &&
      typeof candidate === 'object' &&
      Array.isArray(candidate.subjects) &&
      Array.isArray(candidate.students) &&
      candidate.marks &&
      typeof candidate.marks === 'object'
    );
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const sample = createSampleData();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
        return sample;
      }
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) {
        return {
          darkMode: Boolean(parsed.darkMode),
          subjects: parsed.subjects,
          students: parsed.students,
          marks: parsed.marks,
        };
      }
    } catch (err) {
      console.error('Failed to load LocalStorage state:', err);
    }
    return createSampleData();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      showToast('Could not save data to LocalStorage. Storage may be full.', 'error');
      return false;
    }
  }

  function generateId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  // =========================================================================
  // 2. Security & Formatting Helpers
  // =========================================================================

  /** Escapes any user-typed text before injecting into HTML */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeCsvCell(value) {
    const str = String(value ?? '');
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function getUniqueClasses() {
    const set = new Set(state.students.map((s) => s.className.trim()).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function getStudentById(id) {
    return state.students.find((s) => s.id === id) || null;
  }

  function getStudentMarksMap(studentId, exam) {
    if (!state.marks[studentId]) return {};
    if (!state.marks[studentId][exam]) return {};
    return state.marks[studentId][exam];
  }

  function setStudentMarksMap(studentId, exam, marksObj) {
    if (!state.marks[studentId]) state.marks[studentId] = {};
    state.marks[studentId][exam] = marksObj;
  }

  // =========================================================================
  // 3. Grading & Result Calculation Rules
  // =========================================================================

  /** Calculates percentage-based grade and point for one subject */
  function getSubjectGrade(marksObtained, fullMarks) {
    const safeFull = Math.max(1, Number(fullMarks) || 100);
    const pct = (Number(marksObtained) / safeFull) * 100;

    if (pct >= 80) return { grade: 'A+', point: 5.0, pct, passed: true };
    if (pct >= 70) return { grade: 'A', point: 4.0, pct, passed: true };
    if (pct >= 60) return { grade: 'A-', point: 3.5, pct, passed: true };
    if (pct >= 50) return { grade: 'B', point: 3.0, pct, passed: true };
    if (pct >= 40) return { grade: 'C', point: 2.0, pct, passed: true };
    if (pct >= PASS_PERCENT) return { grade: 'D', point: 1.0, pct, passed: true };
    return { grade: 'F', point: 0.0, pct, passed: false };
  }

  /** Converts a numeric GPA (when passed) to a letter grade */
  function getLetterGradeFromGpa(gpa, status) {
    if (status === 'PENDING') return '—';
    if (status === 'FAIL') return 'F';
    if (gpa >= 5.0) return 'A+';
    if (gpa >= 4.0) return 'A';
    if (gpa >= 3.5) return 'A-';
    if (gpa >= 3.0) return 'B';
    if (gpa >= 2.0) return 'C';
    if (gpa >= 1.0) return 'D';
    return 'F';
  }

  /** Computes full result summary for a student and exam */
  function computeStudentResult(studentId, exam, overrideMarksMap) {
    const subjects = state.subjects;
    const saved = overrideMarksMap || getStudentMarksMap(studentId, exam);

    if (subjects.length === 0) {
      return {
        status: 'PENDING',
        totalMarks: 0,
        totalFullMarks: 0,
        percentage: 0,
        gpa: null,
        gpaText: '—',
        grade: '—',
        missingCount: 0,
        rows: [],
      };
    }

    let totalMarks = 0;
    let totalFullMarks = 0;
    let pointSum = 0;
    let missingCount = 0;
    let hasFailure = false;

    const rows = subjects.map((sub) => {
      totalFullMarks += Number(sub.fullMarks) || 0;
      const rawVal = saved[sub.id];
      const hasVal = rawVal !== undefined && rawVal !== null && rawVal !== '' && !Number.isNaN(Number(rawVal));

      if (!hasVal) {
        missingCount += 1;
        return {
          subject: sub,
          mark: null,
          pct: null,
          grade: '—',
          point: null,
          passed: null,
        };
      }

      const numericMark = Number(rawVal);
      totalMarks += numericMark;
      const info = getSubjectGrade(numericMark, sub.fullMarks);
      pointSum += info.point;
      if (!info.passed) hasFailure = true;

      return {
        subject: sub,
        mark: numericMark,
        pct: info.pct,
        grade: info.grade,
        point: info.point,
        passed: info.passed,
      };
    });

    if (missingCount > 0) {
      return {
        status: 'PENDING',
        totalMarks,
        totalFullMarks,
        percentage: totalFullMarks > 0 ? (totalMarks / totalFullMarks) * 100 : 0,
        gpa: null,
        gpaText: '—',
        grade: '—',
        missingCount,
        rows,
      };
    }

    const percentage = totalFullMarks > 0 ? (totalMarks / totalFullMarks) * 100 : 0;
    const status = hasFailure ? 'FAIL' : 'PASS';
    const rawGpa = pointSum / subjects.length;
    const gpa = status === 'FAIL' ? 0 : rawGpa;
    const grade = getLetterGradeFromGpa(gpa, status);

    return {
      status,
      totalMarks,
      totalFullMarks,
      percentage,
      gpa,
      gpaText: gpa.toFixed(2),
      grade,
      missingCount: 0,
      rows,
    };
  }

  /** Ranks students: Passed first by GPA desc & total marks desc, then Failed by total marks desc, then Pending */
  function getRankedResults(exam) {
    const list = state.students.map((student) => ({
      student,
      result: computeStudentResult(student.id, exam),
    }));

    const statusWeight = { PASS: 0, FAIL: 1, PENDING: 2 };
    list.sort((a, b) => {
      const wa = statusWeight[a.result.status];
      const wb = statusWeight[b.result.status];
      if (wa !== wb) return wa - wb;

      const gpaA = a.result.gpa ?? -1;
      const gpaB = b.result.gpa ?? -1;
      if (gpaB !== gpaA) return gpaB - gpaA;

      if (b.result.totalMarks !== a.result.totalMarks) {
        return b.result.totalMarks - a.result.totalMarks;
      }

      return a.student.name.localeCompare(b.student.name);
    });

    // Assign rank numbers to complete results
    let rankCounter = 0;
    list.forEach((entry) => {
      if (entry.result.status === 'PASS') {
        rankCounter += 1;
        entry.rank = rankCounter;
      } else {
        entry.rank = null;
      }
    });

    return list;
  }

  function statusClass(status) {
    if (status === 'PASS') return 'status-pass';
    if (status === 'FAIL') return 'status-fail';
    return 'status-pending';
  }

  // =========================================================================
  // 4. Toast Notifications & Confirmation Dialog
  // =========================================================================

  function showToast(message, type) {
    const tone = type || 'success';
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast ' + tone;

    const iconSvg =
      tone === 'success'
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
        : tone === 'error'
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" x2="12" y1="8" y2="12"></line><line x1="12" x2="12.01" y1="16" y2="16"></line></svg>'
          : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>';

    toast.innerHTML =
      '<span class="toast-dot" aria-hidden="true">' + iconSvg + '</span>' +
      '<span class="toast-msg">' + escapeHtml(message) + '</span>' +
      '<button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>';

    const removeToast = () => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    };

    toast.querySelector('.toast-close').addEventListener('click', removeToast);
    container.appendChild(toast);

    while (container.children.length > 4) {
      container.removeChild(container.firstChild);
    }

    setTimeout(removeToast, 3400);
  }

  function openConfirm(title, message, confirmLabel, onConfirm) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmProceedBtn').textContent = confirmLabel || 'Confirm';
    pendingConfirmAction = onConfirm;
    openModal('confirmModal');
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    if (id === 'confirmModal') pendingConfirmAction = null;
    if (id === 'sheetModal') activeSheet = null;
    const anyOpen = document.querySelector('.modal-overlay:not([hidden])');
    if (!anyOpen) document.body.style.overflow = '';
  }

  // =========================================================================
  // 5. Navigation & Theme
  // =========================================================================

  function applyTheme() {
    document.body.classList.toggle('dark', Boolean(state.darkMode));
    const label = document.getElementById('themeLabel');
    const iconWrap = document.getElementById('themeIconWrap');
    if (state.darkMode) {
      label.textContent = 'Light theme';
      iconWrap.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>';
    } else {
      label.textContent = 'Dark theme';
      iconWrap.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>';
    }
  }

  function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
  }

  function navigateTo(view) {
    activeView = view;
    closeSidebar();

    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.id === 'view-' + view);
    });
    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === view);
    });

    const titles = {
      dashboard: 'Dashboard',
      students: 'Students',
      marks: 'Enter Marks',
      results: 'Result Sheet',
    };
    document.getElementById('pageTitle').textContent = titles[view] || 'Dashboard';

    const primaryLabel = document.getElementById('topbarPrimaryLabel');
    if (view === 'marks') {
      primaryLabel.textContent = 'Add Subject';
    } else {
      primaryLabel.textContent = 'Add Student';
    }

    renderAll();
  }

  // =========================================================================
  // 6. Render Functions
  // =========================================================================

  function renderAll() {
    document.getElementById('navStudentCount').textContent = String(state.students.length);
    syncClassDropdowns();
    renderDashboard();
    renderStudentsTable();
    renderMarksSection();
    renderResultSheet();
  }

  function syncClassDropdowns() {
    const classes = getUniqueClasses();

    const fillSelect = (id, includeAll) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      const opts = includeAll ? ['All', ...classes] : classes;
      sel.innerHTML = opts
        .map((c) => '<option value="' + escapeHtml(c) + '">' + escapeHtml(c === 'All' ? 'All classes' : c) + '</option>')
        .join('');
      if (opts.includes(prev)) sel.value = prev;
      else if (includeAll) sel.value = 'All';
    };

    fillSelect('studentClassFilter', true);
    fillSelect('resultClassFilter', true);

    const datalist = document.getElementById('classSuggestions');
    if (datalist) {
      datalist.innerHTML = classes.map((c) => '<option value="' + escapeHtml(c) + '"></option>').join('');
    }
  }

  /* Dashboard */
  function renderDashboard() {
    const ranked = getRankedResults(dashboardExam);
    const totalStudents = state.students.length;
    const totalSubjects = state.subjects.length;

    const passed = ranked.filter((r) => r.result.status === 'PASS').length;
    const failed = ranked.filter((r) => r.result.status === 'FAIL').length;
    const pending = ranked.filter((r) => r.result.status === 'PENDING').length;

    const completed = ranked.filter((r) => r.result.status !== 'PENDING');
    const avgGpa =
      completed.length > 0
        ? (completed.reduce((sum, r) => sum + (r.result.gpa ?? 0), 0) / completed.length).toFixed(2)
        : '0.00';

    document.getElementById('dashboardStats').innerHTML =
      '<div class="stat-card">' +
        '<div class="stat-top"><span class="stat-label">Total Students</span></div>' +
        '<div class="stat-value">' + totalStudents + '</div>' +
        '<div class="stat-meta">' + pending + ' pending marks</div>' +
      '</div>' +
      '<div class="stat-card">' +
        '<div class="stat-top"><span class="stat-label">Total Subjects</span></div>' +
        '<div class="stat-value">' + totalSubjects + '</div>' +
        '<div class="stat-meta">Pass mark 33% each</div>' +
      '</div>' +
      '<div class="stat-card">' +
        '<div class="stat-top"><span class="stat-label">Passed Students</span></div>' +
        '<div class="stat-value is-pass">' + passed + '</div>' +
        '<div class="stat-meta">' + (completed.length ? Math.round((passed / completed.length) * 100) + '% of graded' : 'No graded results') + '</div>' +
      '</div>' +
      '<div class="stat-card">' +
        '<div class="stat-top"><span class="stat-label">Failed Students</span></div>' +
        '<div class="stat-value is-fail">' + failed + '</div>' +
        '<div class="stat-meta">Below 33% in a subject</div>' +
      '</div>' +
      '<div class="stat-card">' +
        '<div class="stat-top"><span class="stat-label">Average GPA</span></div>' +
        '<div class="stat-value is-accent">' + avgGpa + '</div>' +
        '<div class="stat-meta">' + escapeHtml(dashboardExam) + ' (out of 5.00)</div>' +
      '</div>';

    // Top 5 table
    const topBody = document.getElementById('topStudentsBody');
    const topFive = ranked.slice(0, 5);
    if (topFive.length === 0) {
      topBody.innerHTML =
        '<tr><td colspan="7" class="empty-cell">' +
        '<p class="empty-title">No students registered yet</p>' +
        '<p class="empty-sub">Add students and enter marks to see rankings here.</p>' +
        '</td></tr>';
    } else {
      topBody.innerHTML = topFive
        .map((entry, idx) => {
          const { student, result } = entry;
          const totalDisplay =
            result.status === 'PENDING' && result.totalMarks === 0
              ? '—'
              : result.totalMarks + ' / ' + result.totalFullMarks;
          return (
            '<tr>' +
              '<td class="mono">#' + (idx + 1) + '</td>' +
              '<td><div class="student-primary">' + escapeHtml(student.name) + '</div>' +
              '<div class="student-secondary mono">Roll ' + escapeHtml(student.roll) + '</div></td>' +
              '<td>' + escapeHtml(student.className) + '</td>' +
              '<td class="num-col">' + escapeHtml(totalDisplay) + '</td>' +
              '<td class="num-col"><strong>' + escapeHtml(result.gpaText) + '</strong></td>' +
              '<td><strong>' + escapeHtml(result.grade) + '</strong></td>' +
              '<td><span class="status-text ' + statusClass(result.status) + '">' + escapeHtml(result.status) + '</span></td>' +
            '</tr>'
          );
        })
        .join('');
    }

    // Grade Distribution chart
    const buckets = [
      { key: 'A+', color: '#15803d', count: 0 },
      { key: 'A', color: '#16a34a', count: 0 },
      { key: 'A-', color: '#0d9488', count: 0 },
      { key: 'B', color: '#2563eb', count: 0 },
      { key: 'C', color: '#6366f1', count: 0 },
      { key: 'D', color: '#d97706', count: 0 },
      { key: 'F', color: '#dc2626', count: 0 },
      { key: 'Pending', color: '#94a3b8', count: 0 },
    ];
    ranked.forEach((entry) => {
      const label = entry.result.status === 'PENDING' ? 'Pending' : entry.result.grade;
      const found = buckets.find((b) => b.key === label);
      if (found) found.count += 1;
    });
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    document.getElementById('gradeChart').innerHTML = buckets
      .map((b) => {
        const widthPct = b.count > 0 ? Math.max(6, (b.count / maxCount) * 100) : 0;
        return (
          '<div class="chart-row">' +
            '<span class="chart-label">' + escapeHtml(b.key) + '</span>' +
            '<div class="chart-track"><div class="chart-fill" style="width:' + widthPct + '%;background:' + b.color + ';"></div></div>' +
            '<span class="chart-count">' + b.count + '</span>' +
          '</div>'
        );
      })
      .join('');
  }

  /* Students Table */
  function renderStudentsTable() {
    const query = (document.getElementById('studentSearchInput').value || '').trim().toLowerCase();
    const classFilter = document.getElementById('studentClassFilter').value || 'All';

    const filtered = state.students
      .filter((s) => {
        if (classFilter !== 'All' && s.className !== classFilter) return false;
        if (!query) return true;
        return (
          s.name.toLowerCase().includes(query) ||
          s.roll.toLowerCase().includes(query) ||
          s.className.toLowerCase().includes(query) ||
          s.fatherName.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        const clsCmp = a.className.localeCompare(b.className);
        if (clsCmp !== 0) return clsCmp;
        return a.roll.localeCompare(b.roll, undefined, { numeric: true });
      });

    document.getElementById('studentCountMeta').textContent =
      filtered.length + (filtered.length === 1 ? ' student' : ' students');

    const tbody = document.getElementById('studentsTableBody');
    if (filtered.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="7" class="empty-cell">' +
        '<p class="empty-title">' + (state.students.length === 0 ? 'No students added yet' : 'No matching students found') + '</p>' +
        '<p class="empty-sub">' + (state.students.length === 0 ? 'Click "Add Student" in the top bar to register your first student.' : 'Try changing your search query or class filter.') + '</p>' +
        '</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((s) => {
        const finalRes = computeStudentResult(s.id, 'Final Exam');
        const midRes = computeStudentResult(s.id, 'Mid Term');
        return (
          '<tr>' +
            '<td class="num-col">' + escapeHtml(s.roll) + '</td>' +
            '<td>' + escapeHtml(s.className) + '</td>' +
            '<td><span class="student-primary">' + escapeHtml(s.name) + '</span></td>' +
            '<td>' + escapeHtml(s.fatherName) + '</td>' +
            '<td><span class="status-text ' + statusClass(finalRes.status) + '">' + escapeHtml(finalRes.status) + (finalRes.status !== 'PENDING' ? ' (' + finalRes.gpaText + ')' : '') + '</span></td>' +
            '<td><span class="status-text ' + statusClass(midRes.status) + '">' + escapeHtml(midRes.status) + (midRes.status !== 'PENDING' ? ' (' + midRes.gpaText + ')' : '') + '</span></td>' +
            '<td class="actions-col">' +
              '<div class="row-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-enter-marks="' + escapeHtml(s.id) + '">Marks</button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-edit-student="' + escapeHtml(s.id) + '">Edit</button>' +
                '<button type="button" class="btn btn-outline-danger btn-sm" data-delete-student="' + escapeHtml(s.id) + '">Delete</button>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  /* Enter Marks View */
  function renderMarksSection() {
    const stuSelect = document.getElementById('marksStudentSelect');
    const examSelect = document.getElementById('marksExamSelect');

    if (state.students.length === 0) {
      stuSelect.innerHTML = '<option value="">No students available</option>';
      stuSelect.disabled = true;
      selectedStudentId = '';
    } else {
      stuSelect.disabled = false;
      if (!selectedStudentId || !getStudentById(selectedStudentId)) {
        selectedStudentId = state.students[0].id;
      }
      stuSelect.innerHTML = state.students
        .map((s) => '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.name + ' (Roll ' + s.roll + ' · ' + s.className + ')') + '</option>')
        .join('');
      stuSelect.value = selectedStudentId;
    }

    examSelect.value = selectedMarksExam;

    const student = getStudentById(selectedStudentId);
    const banner = document.getElementById('marksStudentBanner');
    const tbody = document.getElementById('marksTableBody');
    const saveBtn = document.getElementById('saveMarksBtn');

    if (!student) {
      banner.innerHTML = '<span>Add a student first to start entering subject marks.</span>';
      tbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">' +
        '<p class="empty-title">No student selected</p>' +
        '<p class="empty-sub">Go to Students and add a student record first.</p>' +
        '</td></tr>';
      document.getElementById('liveMarksPreview').innerHTML = '';
      saveBtn.disabled = true;
      return;
    }

    const saved = getStudentMarksMap(student.id, selectedMarksExam);
    const currentStatus = computeStudentResult(student.id, selectedMarksExam);
    banner.innerHTML =
      '<div class="context-details">' +
        '<strong>' + escapeHtml(student.name) + '</strong>' +
        '<span class="sep-dot">&middot;</span>' +
        '<span class="mono">Roll ' + escapeHtml(student.roll) + '</span>' +
        '<span class="sep-dot">&middot;</span>' +
        '<span>' + escapeHtml(student.className) + '</span>' +
        '<span class="sep-dot">&middot;</span>' +
        '<span>Father: ' + escapeHtml(student.fatherName) + '</span>' +
      '</div>' +
      '<span class="status-text ' + statusClass(currentStatus.status) + '">Saved Status: ' + escapeHtml(currentStatus.status) + '</span>';

    if (state.subjects.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">' +
        '<p class="empty-title">No subjects configured</p>' +
        '<p class="empty-sub">Click "Add Subject" above to create your first subject.</p>' +
        '</td></tr>';
      document.getElementById('liveMarksPreview').innerHTML = '';
      saveBtn.disabled = true;
      return;
    }

    saveBtn.disabled = false;
    tbody.innerHTML = state.subjects
      .map((sub) => {
        const val = saved[sub.id];
        const displayVal = val !== undefined && val !== null ? String(val) : '';
        return (
          '<tr data-subject-row="' + escapeHtml(sub.id) + '">' +
            '<td><span class="student-primary">' + escapeHtml(sub.name) + '</span></td>' +
            '<td class="num-col">' + escapeHtml(sub.fullMarks) + '</td>' +
            '<td>' +
              '<input type="number" class="mark-input" data-subject-id="' + escapeHtml(sub.id) + '" ' +
              'min="0" max="' + escapeHtml(sub.fullMarks) + '" step="any" placeholder="0 - ' + escapeHtml(sub.fullMarks) + '" ' +
              'value="' + escapeHtml(displayVal) + '" aria-label="Marks for ' + escapeHtml(sub.name) + '" />' +
              '<span class="mark-error-msg" data-error-for="' + escapeHtml(sub.id) + '" hidden></span>' +
            '</td>' +
            '<td class="num-col" data-pct-for="' + escapeHtml(sub.id) + '">—</td>' +
            '<td data-grade-for="' + escapeHtml(sub.id) + '">—</td>' +
            '<td class="num-col" data-point-for="' + escapeHtml(sub.id) + '">—</td>' +
            '<td data-res-for="' + escapeHtml(sub.id) + '">—</td>' +
            '<td class="actions-col">' +
              '<div class="row-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-edit-subject="' + escapeHtml(sub.id) + '">Edit</button>' +
                '<button type="button" class="btn btn-outline-danger btn-sm" data-remove-subject="' + escapeHtml(sub.id) + '">Remove</button>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      })
      .join('');

    updateLiveMarksPreview();
  }

  function updateLiveMarksPreview() {
    const draftMap = {};
    state.subjects.forEach((sub) => {
      const input = document.querySelector('.mark-input[data-subject-id="' + sub.id + '"]');
      const errEl = document.querySelector('[data-error-for="' + sub.id + '"]');
      const pctEl = document.querySelector('[data-pct-for="' + sub.id + '"]');
      const gradeEl = document.querySelector('[data-grade-for="' + sub.id + '"]');
      const pointEl = document.querySelector('[data-point-for="' + sub.id + '"]');
      const resEl = document.querySelector('[data-res-for="' + sub.id + '"]');

      if (!input) return;
      const raw = input.value.trim();

      if (raw === '') {
        input.classList.remove('is-invalid');
        if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
        if (pctEl) pctEl.textContent = '—';
        if (gradeEl) gradeEl.textContent = '—';
        if (pointEl) pointEl.textContent = '—';
        if (resEl) resEl.innerHTML = '<span class="status-text status-pending">Pending</span>';
        return;
      }

      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > sub.fullMarks) {
        input.classList.add('is-invalid');
        if (errEl) {
          errEl.hidden = false;
          errEl.textContent = 'Enter 0 to ' + sub.fullMarks;
        }
        if (pctEl) pctEl.textContent = '—';
        if (gradeEl) gradeEl.textContent = '—';
        if (pointEl) pointEl.textContent = '—';
        if (resEl) resEl.innerHTML = '<span class="status-text status-fail">Invalid</span>';
        return;
      }

      input.classList.remove('is-invalid');
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
      draftMap[sub.id] = num;

      const info = getSubjectGrade(num, sub.fullMarks);
      if (pctEl) pctEl.textContent = info.pct.toFixed(1) + '%';
      if (gradeEl) gradeEl.innerHTML = '<strong>' + info.grade + '</strong>';
      if (pointEl) pointEl.textContent = info.point.toFixed(2);
      if (resEl) {
        resEl.innerHTML =
          '<span class="status-text ' + (info.passed ? 'status-pass' : 'status-fail') + '">' +
          (info.passed ? 'PASS' : 'FAIL') + '</span>';
      }
    });

    const summary = computeStudentResult(selectedStudentId, selectedMarksExam, draftMap);
    document.getElementById('liveMarksPreview').innerHTML =
      '<div class="preview-item"><span class="preview-label">Total Marks</span><span class="preview-val">' +
        summary.totalMarks + ' / ' + summary.totalFullMarks + '</span></div>' +
      '<div class="preview-item"><span class="preview-label">Percentage</span><span class="preview-val">' +
        (summary.status === 'PENDING' ? '—' : summary.percentage.toFixed(1) + '%') + '</span></div>' +
      '<div class="preview-item"><span class="preview-label">GPA</span><span class="preview-val">' +
        summary.gpaText + '</span></div>' +
      '<div class="preview-item"><span class="preview-label">Grade</span><span class="preview-val">' +
        summary.grade + '</span></div>' +
      '<div class="preview-item"><span class="preview-label">Status</span><span class="status-text ' +
        statusClass(summary.status) + '">' + summary.status +
        (summary.missingCount > 0 ? ' (' + summary.missingCount + ' missing)' : '') + '</span></div>';
  }

  /* Result Sheet View */
  function getFilteredResultEntries() {
    const query = (document.getElementById('resultSearchInput').value || '').trim().toLowerCase();
    const classFilter = document.getElementById('resultClassFilter').value || 'All';
    const statusFilter = document.getElementById('resultStatusFilter').value || 'All';

    return getRankedResults(resultExam).filter(({ student, result }) => {
      if (classFilter !== 'All' && student.className !== classFilter) return false;
      if (statusFilter !== 'All' && result.status !== statusFilter) return false;
      if (!query) return true;
      return (
        student.name.toLowerCase().includes(query) ||
        student.roll.toLowerCase().includes(query) ||
        student.className.toLowerCase().includes(query)
      );
    });
  }

  function renderResultSheet() {
    const entries = getFilteredResultEntries();
    const tbody = document.getElementById('resultSheetBody');

    if (entries.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">' +
        '<p class="empty-title">No results match your filter</p>' +
        '<p class="empty-sub">Adjust the class, status, or search filter, or enter marks for students.</p>' +
        '</td></tr>';
      return;
    }

    tbody.innerHTML = entries
      .map(({ student, result }) => {
        const totalDisplay =
          result.status === 'PENDING' && result.totalMarks === 0
            ? '—'
            : result.totalMarks + ' / ' + result.totalFullMarks;
        return (
          '<tr>' +
            '<td class="num-col">' + escapeHtml(student.roll) + '</td>' +
            '<td><span class="student-primary">' + escapeHtml(student.name) + '</span></td>' +
            '<td>' + escapeHtml(student.className) + '</td>' +
            '<td class="num-col">' + escapeHtml(totalDisplay) + '</td>' +
            '<td class="num-col"><strong>' + escapeHtml(result.gpaText) + '</strong></td>' +
            '<td><strong>' + escapeHtml(result.grade) + '</strong></td>' +
            '<td><span class="status-text ' + statusClass(result.status) + '">' + escapeHtml(result.status) + '</span></td>' +
            '<td class="actions-col">' +
              '<button type="button" class="btn btn-primary btn-sm" data-view-sheet="' + escapeHtml(student.id) + '">View Sheet</button>' +
            '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  /* Printable Individual Result Sheet Modal */
  function openResultSheetModal(studentId, exam) {
    const student = getStudentById(studentId);
    if (!student) return;
    activeSheet = { studentId, exam };

    const rankedAll = getRankedResults(exam);
    const rankedEntry = rankedAll.find((e) => e.student.id === studentId);
    const result = rankedEntry ? rankedEntry.result : computeStudentResult(studentId, exam);
    const rankDisplay = rankedEntry && rankedEntry.rank ? '#' + rankedEntry.rank : '—';
    const issueDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const rowsHtml = result.rows
      .map((row) => {
        const markText = row.mark !== null ? String(row.mark) : '—';
        const pctText = row.pct !== null ? row.pct.toFixed(1) + '%' : '—';
        const pointText = row.point !== null ? row.point.toFixed(2) : '—';
        const remarkText = row.passed === null ? 'PENDING' : row.passed ? 'PASS' : 'FAIL';
        const remarkCls = row.passed === null ? 'status-pending' : row.passed ? 'status-pass' : 'status-fail';

        return (
          '<tr>' +
            '<td>' + escapeHtml(row.subject.name) + '</td>' +
            '<td class="num-col">' + escapeHtml(row.subject.fullMarks) + '</td>' +
            '<td class="num-col">' + escapeHtml(markText) + '</td>' +
            '<td class="num-col">' + escapeHtml(pctText) + '</td>' +
            '<td><strong>' + escapeHtml(row.grade) + '</strong></td>' +
            '<td class="num-col">' + escapeHtml(pointText) + '</td>' +
            '<td><span class="status-text ' + remarkCls + '">' + remarkText + '</span></td>' +
          '</tr>'
        );
      })
      .join('');

    document.getElementById('printableSheetContent').innerHTML =
      '<div class="transcript">' +
        '<div class="transcript-head">' +
          '<div>' +
            '<h2 class="transcript-inst">ResultLedger Academy</h2>' +
            '<p class="transcript-sub">Official Academic Progress Report &middot; Issued ' + escapeHtml(issueDate) + '</p>' +
          '</div>' +
          '<div class="transcript-exam">' +
            '<strong>' + escapeHtml(exam) + '</strong>' +
            '<span>Class Rank: <span class="mono">' + escapeHtml(rankDisplay) + '</span></span>' +
          '</div>' +
        '</div>' +

        '<div class="transcript-meta">' +
          '<div class="meta-pair"><span class="meta-key">Student Name</span><span class="meta-val">' + escapeHtml(student.name) + '</span></div>' +
          '<div class="meta-pair"><span class="meta-key">Roll Number</span><span class="meta-val mono">' + escapeHtml(student.roll) + '</span></div>' +
          '<div class="meta-pair"><span class="meta-key">Father\'s Name</span><span class="meta-val">' + escapeHtml(student.fatherName) + '</span></div>' +
          '<div class="meta-pair"><span class="meta-key">Class</span><span class="meta-val">' + escapeHtml(student.className) + '</span></div>' +
        '</div>' +

        '<table class="transcript-table">' +
          '<thead><tr>' +
            '<th>Subject</th>' +
            '<th class="num-col">Full Marks</th>' +
            '<th class="num-col">Obtained</th>' +
            '<th class="num-col">Percentage</th>' +
            '<th>Grade</th>' +
            '<th class="num-col">Grade Point</th>' +
            '<th>Remark</th>' +
          '</tr></thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="7" class="empty-cell">No subjects configured.</td></tr>') + '</tbody>' +
        '</table>' +

        '<div class="transcript-summary">' +
          '<div class="sum-box"><div class="sum-key">Total Marks</div><div class="sum-val">' + result.totalMarks + ' / ' + result.totalFullMarks + '</div></div>' +
          '<div class="sum-box"><div class="sum-key">GPA (5.00 scale)</div><div class="sum-val">' + escapeHtml(result.gpaText) + '</div></div>' +
          '<div class="sum-box"><div class="sum-key">Final Grade</div><div class="sum-val">' + escapeHtml(result.grade) + '</div></div>' +
          '<div class="sum-box"><div class="sum-key">Result Status</div><div class="sum-val ' + statusClass(result.status) + '">' + escapeHtml(result.status) + '</div></div>' +
        '</div>' +

        '<p class="transcript-scale">Grading Scale: 80%+ = A+ (5.00) &middot; 70&ndash;79% = A (4.00) &middot; 60&ndash;69% = A- (3.50) &middot; 50&ndash;59% = B (3.00) &middot; 40&ndash;49% = C (2.00) &middot; 33&ndash;39% = D (1.00) &middot; Below 33% = F (0.00). Pass mark is 33% in every subject; a FAIL result carries GPA 0.00.</p>' +

        '<div class="transcript-signatures">' +
          '<div class="sig-line">Class Teacher</div>' +
          '<div class="sig-line">Parent / Guardian</div>' +
          '<div class="sig-line">Principal / Controller</div>' +
        '</div>' +
      '</div>';

    openModal('sheetModal');
  }

  // =========================================================================
  // 7. CRUD Actions (Students, Subjects, Marks, Backup, CSV)
  // =========================================================================

  function openStudentModal(student) {
    const errEl = document.getElementById('studentFormError');
    errEl.hidden = true;
    errEl.textContent = '';

    if (student) {
      document.getElementById('studentModalTitle').textContent = 'Edit Student';
      document.getElementById('studentSubmitBtn').textContent = 'Save Changes';
      document.getElementById('studentIdInput').value = student.id;
      document.getElementById('studentRollInput').value = student.roll;
      document.getElementById('studentClassInput').value = student.className;
      document.getElementById('studentNameInput').value = student.name;
      document.getElementById('studentFatherInput').value = student.fatherName;
    } else {
      document.getElementById('studentModalTitle').textContent = 'Add Student';
      document.getElementById('studentSubmitBtn').textContent = 'Add Student';
      document.getElementById('studentForm').reset();
      document.getElementById('studentIdInput').value = '';
    }

    openModal('studentModal');
    setTimeout(() => document.getElementById('studentRollInput').focus(), 60);
  }

  function handleStudentFormSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('studentIdInput').value.trim();
    const roll = document.getElementById('studentRollInput').value.trim();
    const className = document.getElementById('studentClassInput').value.trim();
    const name = document.getElementById('studentNameInput').value.trim();
    const fatherName = document.getElementById('studentFatherInput').value.trim();
    const errEl = document.getElementById('studentFormError');

    if (!roll || !className || !name || !fatherName) {
      errEl.textContent = 'Please fill in roll number, class, student name, and father\'s name.';
      errEl.hidden = false;
      showToast('All student fields are required.', 'error');
      return;
    }

    // Ensure unique roll number within the same class (case-insensitive)
    const duplicate = state.students.some(
      (s) =>
        s.id !== id &&
        s.className.toLowerCase() === className.toLowerCase() &&
        s.roll.toLowerCase() === roll.toLowerCase()
    );

    if (duplicate) {
      errEl.textContent = 'Roll number "' + roll + '" already exists in ' + className + '. Enter a unique roll number.';
      errEl.hidden = false;
      showToast('Duplicate roll number in ' + className + '.', 'error');
      return;
    }

    if (id) {
      const idx = state.students.findIndex((s) => s.id === id);
      if (idx !== -1) {
        state.students[idx] = { id, roll, className, name, fatherName };
      }
      saveState();
      closeModal('studentModal');
      renderAll();
      showToast('Updated student "' + name + '".', 'success');
    } else {
      const newStudent = { id: generateId('stu'), roll, className, name, fatherName };
      state.students.push(newStudent);
      selectedStudentId = newStudent.id;
      saveState();
      closeModal('studentModal');
      renderAll();
      showToast('Added student "' + name + '" (Roll ' + roll + ').', 'success');
    }
  }

  function handleDeleteStudent(studentId) {
    const student = getStudentById(studentId);
    if (!student) return;
    openConfirm(
      'Delete Student?',
      'Deleting "' + student.name + '" (Roll ' + student.roll + ', ' + student.className + ') will also permanently delete all saved marks for this student.',
      'Delete Student',
      () => {
        state.students = state.students.filter((s) => s.id !== studentId);
        delete state.marks[studentId];
        if (selectedStudentId === studentId) {
          selectedStudentId = state.students[0] ? state.students[0].id : '';
        }
        saveState();
        renderAll();
        showToast('Deleted "' + student.name + '" and associated marks.', 'info');
      }
    );
  }

  function openSubjectModal(subject) {
    const errEl = document.getElementById('subjectFormError');
    errEl.hidden = true;
    errEl.textContent = '';

    if (subject) {
      document.getElementById('subjectModalTitle').textContent = 'Edit Subject';
      document.getElementById('subjectSubmitBtn').textContent = 'Save Changes';
      document.getElementById('subjectIdInput').value = subject.id;
      document.getElementById('subjectNameInput').value = subject.name;
      document.getElementById('subjectFullMarksInput').value = String(subject.fullMarks);
    } else {
      document.getElementById('subjectModalTitle').textContent = 'Add Subject';
      document.getElementById('subjectSubmitBtn').textContent = 'Add Subject';
      document.getElementById('subjectIdInput').value = '';
      document.getElementById('subjectNameInput').value = '';
      document.getElementById('subjectFullMarksInput').value = '100';
    }

    openModal('subjectModal');
    setTimeout(() => document.getElementById('subjectNameInput').focus(), 60);
  }

  function handleSubjectFormSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('subjectIdInput').value.trim();
    const name = document.getElementById('subjectNameInput').value.trim();
    const fullMarks = Math.round(Number(document.getElementById('subjectFullMarksInput').value));
    const errEl = document.getElementById('subjectFormError');

    if (!name) {
      errEl.textContent = 'Please enter a subject name.';
      errEl.hidden = false;
      showToast('Subject name is required.', 'error');
      return;
    }

    if (!Number.isFinite(fullMarks) || fullMarks < 1 || fullMarks > 500) {
      errEl.textContent = 'Full marks must be a number between 1 and 500.';
      errEl.hidden = false;
      showToast('Enter valid full marks (1–500).', 'error');
      return;
    }

    const dup = state.subjects.some(
      (s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase()
    );
    if (dup) {
      errEl.textContent = 'A subject named "' + name + '" already exists.';
      errEl.hidden = false;
      showToast('Duplicate subject name.', 'error');
      return;
    }

    if (id) {
      const sub = state.subjects.find((s) => s.id === id);
      if (sub) {
        sub.name = name;
        sub.fullMarks = fullMarks;
        // Clamp any previously saved marks that exceed the new lower fullMarks
        Object.keys(state.marks).forEach((stuId) => {
          EXAMS.forEach((exam) => {
            const val = state.marks[stuId][exam] && state.marks[stuId][exam][id];
            if (typeof val === 'number' && val > fullMarks) {
              state.marks[stuId][exam][id] = fullMarks;
            }
          });
        });
      }
      saveState();
      closeModal('subjectModal');
      renderAll();
      showToast('Updated subject "' + name + '".', 'success');
    } else {
      state.subjects.push({ id: generateId('sub'), name, fullMarks });
      saveState();
      closeModal('subjectModal');
      renderAll();
      showToast('Added subject "' + name + '" (' + fullMarks + ' marks).', 'success');
    }
  }

  function handleRemoveSubject(subjectId) {
    const sub = state.subjects.find((s) => s.id === subjectId);
    if (!sub) return;
    openConfirm(
      'Remove Subject?',
      'Removing "' + sub.name + '" will remove its marks from all students across all exams.',
      'Remove Subject',
      () => {
        state.subjects = state.subjects.filter((s) => s.id !== subjectId);
        Object.keys(state.marks).forEach((stuId) => {
          EXAMS.forEach((exam) => {
            if (state.marks[stuId][exam]) {
              delete state.marks[stuId][exam][subjectId];
            }
          });
        });
        saveState();
        renderAll();
        showToast('Removed subject "' + sub.name + '".', 'info');
      }
    );
  }

  function handleSaveMarks(e) {
    e.preventDefault();
    const student = getStudentById(selectedStudentId);
    if (!student) {
      showToast('Select a student before saving marks.', 'error');
      return;
    }
    if (state.subjects.length === 0) {
      showToast('Add at least one subject first.', 'error');
      return;
    }

    const updatedMarks = {};
    let hasError = false;
    let missingCount = 0;

    state.subjects.forEach((sub) => {
      const input = document.querySelector('.mark-input[data-subject-id="' + sub.id + '"]');
      const errEl = document.querySelector('[data-error-for="' + sub.id + '"]');
      const raw = input ? input.value.trim() : '';

      if (raw === '') {
        missingCount += 1;
        hasError = true;
        if (input) input.classList.add('is-invalid');
        if (errEl) {
          errEl.hidden = false;
          errEl.textContent = 'Mark is required.';
        }
        return;
      }

      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > sub.fullMarks) {
        hasError = true;
        if (input) input.classList.add('is-invalid');
        if (errEl) {
          errEl.hidden = false;
          errEl.textContent = 'Must be between 0 and ' + sub.fullMarks + '.';
        }
        return;
      }

      if (input) input.classList.remove('is-invalid');
      if (errEl) {
        errEl.hidden = true;
        errEl.textContent = '';
      }
      updatedMarks[sub.id] = num;
    });

    if (hasError) {
      if (missingCount > 0) {
        showToast('Enter marks for every subject before saving (' + missingCount + ' missing).', 'error');
      } else {
        showToast('Fix invalid marks (must be between 0 and full marks).', 'error');
      }
      const firstInvalid = document.querySelector('.mark-input.is-invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setStudentMarksMap(student.id, selectedMarksExam, updatedMarks);
    saveState();
    renderAll();

    const finalRes = computeStudentResult(student.id, selectedMarksExam);
    showToast(
      'Saved ' + selectedMarksExam + ' marks for ' + student.name + ' (' + finalRes.status + ', GPA ' + finalRes.gpaText + ').',
      'success'
    );
  }

  function handleClearMarks() {
    const student = getStudentById(selectedStudentId);
    if (!student) return;
    openConfirm(
      'Clear Saved Marks?',
      'Remove all ' + selectedMarksExam + ' marks for ' + student.name + '? Their status will become PENDING.',
      'Clear Marks',
      () => {
        setStudentMarksMap(student.id, selectedMarksExam, {});
        saveState();
        renderAll();
        showToast('Cleared ' + selectedMarksExam + ' marks for ' + student.name + '.', 'info');
      }
    );
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    const entries = getFilteredResultEntries();
    if (entries.length === 0) {
      showToast('No results to export.', 'error');
      return;
    }

    const headers = ['Rank', 'Roll', 'Name', 'Father Name', 'Class', 'Exam', 'Total Marks', 'Full Marks', 'Percentage', 'GPA', 'Grade', 'Status'];
    const rows = entries.map(({ student, result, rank }) => [
      rank || '',
      student.roll,
      student.name,
      student.fatherName,
      student.className,
      resultExam,
      result.totalMarks,
      result.totalFullMarks,
      result.status === 'PENDING' ? '' : result.percentage.toFixed(1) + '%',
      result.gpaText,
      result.grade,
      result.status,
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const slug = resultExam.toLowerCase().replace(/\s+/g, '-');
    downloadFile(csv, 'results-' + slug + '.csv', 'text/csv;charset=utf-8');
    showToast('Exported ' + entries.length + ' result rows to CSV.', 'success');
  }

  function handleExportBackup() {
    const json = JSON.stringify(state, null, 2);
    downloadFile(json, 'resultledger-backup.json', 'application/json');
    showToast('Downloaded JSON backup file.', 'success');
  }

  function handleImportBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!isValidState(parsed)) {
          showToast('Invalid backup file format.', 'error');
          return;
        }
        openConfirm(
          'Restore Backup?',
          'Replace current data with ' + parsed.students.length + ' students and ' + parsed.subjects.length + ' subjects from "' + file.name + '"?',
          'Restore Data',
          () => {
            state = {
              darkMode: Boolean(parsed.darkMode),
              subjects: parsed.subjects,
              students: parsed.students,
              marks: parsed.marks,
            };
            selectedStudentId = state.students[0] ? state.students[0].id : '';
            saveState();
            applyTheme();
            renderAll();
            showToast('Backup restored successfully.', 'success');
          }
        );
      } catch (err) {
        showToast('Could not parse backup JSON file.', 'error');
      }
    };
    reader.onerror = () => showToast('Failed to read the selected file.', 'error');
    reader.readAsText(file);
  }

  function handleResetSampleData() {
    openConfirm(
      'Reset Sample Data?',
      'This will restore the default 5 subjects and 4 sample students, replacing any changes currently saved in your browser.',
      'Reset Data',
      () => {
        const keepDark = state.darkMode;
        state = createSampleData();
        state.darkMode = keepDark;
        selectedStudentId = state.students[0].id;
        saveState();
        renderAll();
        showToast('Sample data restored.', 'success');
      }
    );
  }

  // =========================================================================
  // 8. Event Listeners Wiring
  // =========================================================================

  function bindEvents() {
    // Sidebar navigation buttons (and in-content nav links)
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
    });

    // Mobile drawer controls
    document.getElementById('openSidebarBtn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarBackdrop').classList.add('open');
    });
    document.getElementById('closeSidebarBtn').addEventListener('click', closeSidebar);
    document.getElementById('sidebarBackdrop').addEventListener('click', closeSidebar);

    // Top bar primary CTA
    document.getElementById('topbarPrimaryBtn').addEventListener('click', () => {
      if (activeView === 'marks') openSubjectModal(null);
      else openStudentModal(null);
    });

    // Sidebar utilities
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      state.darkMode = !state.darkMode;
      saveState();
      applyTheme();
    });
    document.getElementById('exportBackupBtn').addEventListener('click', handleExportBackup);
    document.getElementById('importBackupBtn').addEventListener('click', () => {
      document.getElementById('importFileInput').click();
    });
    document.getElementById('importFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleImportBackup(file);
      e.target.value = '';
    });
    document.getElementById('resetSampleBtn').addEventListener('click', handleResetSampleData);

    // Dashboard exam toggle
    document.querySelectorAll('[data-dash-exam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dashboardExam = btn.dataset.dashExam;
        document.querySelectorAll('[data-dash-exam]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderDashboard();
      });
    });

    // Students filters & row actions
    document.getElementById('studentSearchInput').addEventListener('input', renderStudentsTable);
    document.getElementById('studentClassFilter').addEventListener('change', renderStudentsTable);
    document.getElementById('studentsTableBody').addEventListener('click', (e) => {
      const marksBtn = e.target.closest('[data-enter-marks]');
      if (marksBtn) {
        selectedStudentId = marksBtn.dataset.enterMarks;
        navigateTo('marks');
        return;
      }
      const editBtn = e.target.closest('[data-edit-student]');
      if (editBtn) {
        openStudentModal(getStudentById(editBtn.dataset.editStudent));
        return;
      }
      const delBtn = e.target.closest('[data-delete-student]');
      if (delBtn) {
        handleDeleteStudent(delBtn.dataset.deleteStudent);
      }
    });

    // Enter Marks controls
    document.getElementById('marksStudentSelect').addEventListener('change', (e) => {
      selectedStudentId = e.target.value;
      renderMarksSection();
    });
    document.getElementById('marksExamSelect').addEventListener('change', (e) => {
      selectedMarksExam = e.target.value;
      renderMarksSection();
    });
    document.getElementById('addSubjectBtn').addEventListener('click', () => openSubjectModal(null));
    document.getElementById('clearMarksBtn').addEventListener('click', handleClearMarks);
    document.getElementById('marksForm').addEventListener('submit', handleSaveMarks);

    document.getElementById('marksTableBody').addEventListener('input', (e) => {
      if (e.target.classList.contains('mark-input')) {
        updateLiveMarksPreview();
      }
    });
    document.getElementById('marksTableBody').addEventListener('click', (e) => {
      const editSub = e.target.closest('[data-edit-subject]');
      if (editSub) {
        const sub = state.subjects.find((s) => s.id === editSub.dataset.editSubject);
        if (sub) openSubjectModal(sub);
        return;
      }
      const remSub = e.target.closest('[data-remove-subject]');
      if (remSub) {
        handleRemoveSubject(remSub.dataset.removeSubject);
      }
    });

    // Result Sheet exam toggle, filters, CSV export & View Sheet
    document.querySelectorAll('[data-result-exam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        resultExam = btn.dataset.resultExam;
        document.querySelectorAll('[data-result-exam]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderResultSheet();
      });
    });
    document.getElementById('resultSearchInput').addEventListener('input', renderResultSheet);
    document.getElementById('resultClassFilter').addEventListener('change', renderResultSheet);
    document.getElementById('resultStatusFilter').addEventListener('change', renderResultSheet);
    document.getElementById('exportCsvBtn').addEventListener('click', handleExportCsv);

    document.getElementById('resultSheetBody').addEventListener('click', (e) => {
      const viewBtn = e.target.closest('[data-view-sheet]');
      if (viewBtn) {
        openResultSheetModal(viewBtn.dataset.viewSheet, resultExam);
      }
    });

    // Print button
    document.getElementById('printSheetBtn').addEventListener('click', () => {
      if (!activeSheet) return;
      window.print();
    });

    // Forms
    document.getElementById('studentForm').addEventListener('submit', handleStudentFormSubmit);
    document.getElementById('subjectForm').addEventListener('submit', handleSubjectFormSubmit);

    // Confirm modal button
    document.getElementById('confirmProceedBtn').addEventListener('click', () => {
      const action = pendingConfirmAction;
      closeModal('confirmModal');
      if (typeof action === 'function') action();
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('mousedown', (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    // Escape closes top-most open modal or mobile sidebar
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openModals = Array.from(document.querySelectorAll('.modal-overlay:not([hidden])'));
      if (openModals.length > 0) {
        closeModal(openModals[openModals.length - 1].id);
      } else {
        closeSidebar();
      }
    });
  }

  // Initialize App
  applyTheme();
  bindEvents();
  if (state.students.length > 0) {
    selectedStudentId = state.students[0].id;
  }
  renderAll();
})();
