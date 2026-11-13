// =========================================================================
// Cavendish University Student Records Management System - Frontend Controller
// =========================================================================

const API_BASE = '/api';

let currentUser = null;
let authToken = localStorage.getItem('cu_auth_token') || null;

// Chart.js Instances
let gradeChartInstance = null;
let programChartInstance = null;
let attendanceChartInstance = null;

// Staged Bulk Import Data
let stagedImportRows = [];

/**
 * Robust API helper with JWT injection
 */
async function apiCall(endpoint, options = {}) {
    const headers = options.headers || {};
    if (authToken && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${authToken}`;
    }

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers
        });

        if (response.status === 401) {
            // Token expired or invalid
            console.warn('Authentication expired. Re-authenticating...');
            await autoLoginDefaultAdmin();
            return apiCall(endpoint, options);
        }

        const data = await response.json();
        return data;
    } catch (err) {
        console.error(`API Call failed on ${endpoint}:`, err);
        return { success: false, message: 'Network or server error.' };
    }
}

/**
 * Auto-login default administrator on first load for zero-friction interaction
 */
async function autoLoginDefaultAdmin() {
    try {
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'admin@cavendish.ac.ug', password: 'Cavendish@2026' })
        });
        const data = await res.json();
        if (data.success) {
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem('cu_auth_token', authToken);
            updateUserUI();
        }
    } catch (e) {
        console.error('Auto login failed:', e);
    }
}

function updateUserUI() {
    if (!currentUser) return;
    document.getElementById('current-user-name').textContent = currentUser.name;
    document.getElementById('welcome-username').textContent = currentUser.name.split(' ')[0];
    document.getElementById('current-user-role').textContent = currentUser.role;
    document.getElementById('current-user-avatar').src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(currentUser.name)}`;
}

// =========================================================================
// Navigation & Section Switcher
// =========================================================================

function showSection(sectionId) {
    const sections = document.querySelectorAll('.content-section');
    sections.forEach(s => s.classList.remove('active'));

    const navItems = document.querySelectorAll('.sidebar nav li');
    navItems.forEach(i => i.classList.remove('active'));

    const targetSection = document.getElementById(sectionId);
    if (targetSection) targetSection.classList.add('active');

    navItems.forEach(item => {
        if (item.textContent.toLowerCase().includes(sectionId.toLowerCase())) {
            item.classList.add('active');
        }
    });

    // Refresh telemetry on section activation
    if (sectionId === 'overview') renderOverview();
    if (sectionId === 'registration') renderStudentsDirectory();
    if (sectionId === 'academic') renderAcademic();
    if (sectionId === 'attendance') renderAttendance();
    if (sectionId === 'finance') renderFinance();
    if (sectionId === 'audit') loadAuditLogs();

    lucide.createIcons();
}

// =========================================================================
// 1. Overview & Interactive Analytics Charts (Upgrade 5)
// =========================================================================

async function renderOverview() {
    const res = await apiCall('/analytics/overview');
    if (!res.success) return;

    // Update KPIs
    document.getElementById('kpi-total-students').textContent = res.kpis.totalStudents;
    document.getElementById('kpi-pass-rate').textContent = `${res.kpis.overallPassRate}%`;
    document.getElementById('kpi-total-revenue').textContent = `UGX ${res.kpis.totalRevenue.toLocaleString()}`;

    // Render Grade Distribution Chart
    const gradeLabels = Object.keys(res.gradeDistribution);
    const gradeValues = Object.values(res.gradeDistribution);

    const ctxGrade = document.getElementById('gradeChart').getContext('2d');
    if (gradeChartInstance) gradeChartInstance.destroy();
    gradeChartInstance = new Chart(ctxGrade, {
        type: 'bar',
        data: {
            labels: gradeLabels,
            datasets: [{
                label: 'Students Count',
                data: gradeValues,
                backgroundColor: ['#10b981', '#3b82f6', '#6366f1', '#8b5cf6', '#f59e0b', '#f97316', '#ef4444', '#b91c1c'],
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });

    // Render Program Breakdown Chart
    const progLabels = Object.keys(res.programDistribution);
    const progValues = Object.values(res.programDistribution);

    const ctxProg = document.getElementById('programChart').getContext('2d');
    if (programChartInstance) programChartInstance.destroy();
    programChartInstance = new Chart(ctxProg, {
        type: 'doughnut',
        data: {
            labels: progLabels,
            datasets: [{
                data: progValues,
                backgroundColor: ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } }
        }
    });

    // Render Attendance Health Cohorts
    const attLabels = Object.keys(res.attendanceCohorts);
    const attValues = Object.values(res.attendanceCohorts);

    const ctxAtt = document.getElementById('attendanceChart').getContext('2d');
    if (attendanceChartInstance) attendanceChartInstance.destroy();
    attendanceChartInstance = new Chart(ctxAtt, {
        type: 'doughnut',
        data: {
            labels: attLabels,
            datasets: [{
                data: attValues,
                backgroundColor: ['#10b981', '#f59e0b', '#ef4444']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } }
        }
    });

    // Load recent registrations preview
    const studentsRes = await apiCall('/students');
    if (studentsRes.success) {
        const tbody = document.getElementById('overview-recent-tbody');
        tbody.innerHTML = studentsRes.students.slice(0, 5).map(s => {
            const badgeClass = s.academicStanding === 'Normal Progress' ? 'normal' : 'probation';
            return `
                <tr>
                    <td><strong>${escapeHtml(s.regNo)}</strong></td>
                    <td>${escapeHtml(s.fullName)}</td>
                    <td>${escapeHtml(s.program)}</td>
                    <td>${s.cgpa.toFixed(2)}</td>
                    <td><span class="badge ${badgeClass}">${escapeHtml(s.academicStanding)}</span></td>
                    <td>
                        <button class="primary-btn sm" onclick="downloadTranscript('${s.id}', '${s.regNo}')">
                            <i data-lucide="file-text"></i> PDF
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    lucide.createIcons();
}

// =========================================================================
// 2. Student Directory & Automated Transcript Engine (Upgrade 1)
// =========================================================================

async function renderStudentsDirectory() {
    const res = await apiCall('/students');
    const tbody = document.getElementById('registration-list-tbody');

    if (!res.success || res.students.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 30px;">No students registered yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = res.students.map(s => {
        const standingClass = s.academicStanding === 'Normal Progress' ? 'normal' : 'probation';
        return `
            <tr>
                <td><strong>${escapeHtml(s.regNo)}</strong></td>
                <td>${escapeHtml(s.fullName)}</td>
                <td>${escapeHtml(s.program)}</td>
                <td>${escapeHtml(s.email)}</td>
                <td><strong>${s.cgpa.toFixed(2)}</strong></td>
                <td><span class="badge ${standingClass}">${escapeHtml(s.academicStanding)}</span></td>
                <td>UGX ${s.feeBalance.toLocaleString()}</td>
                <td>
                    <button class="primary-btn sm" onclick="downloadTranscript('${s.id}', '${s.regNo}')" title="Download Official PDF Transcript">
                        <i data-lucide="file-down"></i> Transcript
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    lucide.createIcons();
}

async function handleRegisterStudent(e) {
    e.preventDefault();
    const payload = {
        firstName: document.getElementById('reg-firstName').value,
        lastName: document.getElementById('reg-lastName').value,
        email: document.getElementById('reg-email').value,
        program: document.getElementById('reg-program').value,
        yearOfStudy: document.getElementById('reg-year').value
    };

    const res = await apiCall('/students', {
        method: 'POST',
        body: JSON.stringify(payload)
    });

    if (res.success) {
        alert(`Student registered successfully! Assigned Reg No: ${res.student.regNo}`);
        document.getElementById('student-reg-form').reset();
        showSection('registration');
    } else {
        alert(`Registration failed: ${res.message}`);
    }
}

/**
 * Upgrade 1: Direct PDF Transcript Download
 */
function downloadTranscript(studentId, regNo) {
    const url = `${API_BASE}/students/${studentId}/transcript?token=${authToken}`;
    window.open(url, '_blank');
}

// =========================================================================
// 3. Dynamic QR Attendance System (Upgrade 2)
// =========================================================================

async function renderAttendance() {
    loadAttendanceAlerts();
    populateCourseSelects();
    populateStudentSelects();
}

async function loadAttendanceAlerts() {
    const res = await apiCall('/attendance/alerts');
    const banner = document.getElementById('attendance-critical-alert');
    const bannerText = document.getElementById('attendance-critical-text');
    const tbody = document.getElementById('attendance-alerts-tbody');

    if (!res.success) return;

    if (res.totalAlerts > 0) {
        banner.style.display = 'flex';
        bannerText.textContent = `${res.totalAlerts} student(s) currently falling below the 75% attendance threshold are barred from semester examinations.`;
    } else {
        banner.style.display = 'none';
    }

    if (res.alerts.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">All enrolled students currently meet the required 75% attendance standard.</td></tr>`;
        return;
    }

    tbody.innerHTML = res.alerts.map(a => `
        <tr>
            <td><strong>${escapeHtml(a.regNo)}</strong></td>
            <td>${escapeHtml(a.studentName)}</td>
            <td>${escapeHtml(a.courseCode)} - ${escapeHtml(a.courseTitle)}</td>
            <td>${a.attendedSessions} / ${a.totalSessions}</td>
            <td><strong style="color: #dc2626;">${a.attendanceRate}%</strong></td>
            <td><span class="badge probation">${escapeHtml(a.actionRequired)}</span></td>
        </tr>
    `).join('');

    lucide.createIcons();
}

async function populateCourseSelects() {
    const res = await apiCall('/academic/courses');
    if (!res.success) return;

    const qrSelect = document.getElementById('qr-course-select');
    const gradeSelect = document.getElementById('grade-course-select');

    const options = res.courses.map(c => `<option value="${c.id}">${escapeHtml(c.code)} - ${escapeHtml(c.title)}</option>`).join('');
    if (qrSelect) qrSelect.innerHTML = options;
    if (gradeSelect) gradeSelect.innerHTML = options;
}

async function populateStudentSelects() {
    const res = await apiCall('/students');
    if (!res.success) return;

    const scanSelect = document.getElementById('scan-student-select');
    const gradeSelect = document.getElementById('grade-student-select');

    const options = res.students.map(s => `<option value="${s.id}">${escapeHtml(s.regNo)} - ${escapeHtml(s.fullName)}</option>`).join('');
    if (scanSelect) scanSelect.innerHTML = options;
    if (gradeSelect) gradeSelect.innerHTML = options;
}

function openGenerateQRModal() {
    openModal('qr-generator-modal');
    populateCourseSelects().then(() => generateDynamicQR());
}

async function generateDynamicQR() {
    const courseId = document.getElementById('qr-course-select').value;
    if (!courseId) return;

    document.getElementById('qr-loading-spinner').style.display = 'block';
    document.getElementById('qr-image-display').style.display = 'none';

    const res = await apiCall('/attendance/session/create', {
        method: 'POST',
        body: JSON.stringify({ courseId, durationMinutes: 15 })
    });

    document.getElementById('qr-loading-spinner').style.display = 'none';

    if (res.success) {
        const img = document.getElementById('qr-image-display');
        img.src = res.qrDataUrl;
        img.style.display = 'block';
        document.getElementById('qr-token-text').textContent = `Token: ${res.session.token}`;
        
        // Also populate into scan simulator for easy testing
        document.getElementById('scan-token-input').value = res.session.token;
    } else {
        alert('Failed to generate session: ' + res.message);
    }
}

function openScanModal() {
    populateStudentSelects();
    openModal('scan-modal');
}

async function handleScanAttendance(e) {
    e.preventDefault();
    const token = document.getElementById('scan-token-input').value;
    const studentId = document.getElementById('scan-student-select').value;
    const box = document.getElementById('scan-response-box');

    const res = await apiCall('/attendance/scan', {
        method: 'POST',
        body: JSON.stringify({ token, studentId })
    });

    box.style.display = 'block';
    if (res.success) {
        box.innerHTML = `
            <div style="background: #dcfce7; color: #166534; padding: 12px; border-radius: 8px;">
                <strong>✓ ${res.message}</strong>
                <p style="font-size: 12px; margin-top: 4px;">Course: ${res.course ? res.course.title : 'Confirmed'}</p>
            </div>
        `;
        setTimeout(() => loadAttendanceAlerts(), 1000);
    } else {
        box.innerHTML = `
            <div style="background: #fee2e2; color: #991b1b; padding: 12px; border-radius: 8px;">
                <strong>✕ Scan Failed:</strong> ${res.message}
            </div>
        `;
    }
}

// =========================================================================
// 4. Academic, Grades & Auditing (Upgrade 1 & 3)
// =========================================================================

async function renderAcademic() {
    const res = await apiCall('/academic/courses');
    const tbody = document.getElementById('academic-courses-tbody');

    if (!res.success || res.courses.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No courses found.</td></tr>`;
        return;
    }

    tbody.innerHTML = res.courses.map(c => `
        <tr>
            <td><strong>${escapeHtml(c.code)}</strong></td>
            <td>${escapeHtml(c.title)}</td>
            <td>${c.credits} CU</td>
            <td>${escapeHtml(c.department)}</td>
            <td>${c.lecturer ? escapeHtml(c.lecturer.name) : 'Unassigned'}</td>
            <td>${c._count ? c._count.enrollments : 0} enrolled</td>
            <td>
                <button class="secondary-btn sm" onclick="openGradeModalForCourse('${c.id}')">
                    <i data-lucide="edit-3"></i> Grades
                </button>
            </td>
        </tr>
    `).join('');

    lucide.createIcons();
}

function openGradeEntryModal() {
    populateCourseSelects();
    populateStudentSelects();
    openModal('grade-modal');
}

function openGradeModalForCourse(courseId) {
    openGradeEntryModal();
    setTimeout(() => {
        document.getElementById('grade-course-select').value = courseId;
    }, 200);
}

async function handleRecordGrade(e) {
    e.preventDefault();
    const payload = {
        studentId: document.getElementById('grade-student-select').value,
        courseId: document.getElementById('grade-course-select').value,
        semester: document.getElementById('grade-semester-select').value,
        coursework: parseFloat(document.getElementById('grade-cw').value),
        exam: parseFloat(document.getElementById('grade-exam').value)
    };

    const res = await apiCall('/academic/grades', {
        method: 'POST',
        body: JSON.stringify(payload)
    });

    if (res.success) {
        alert(`Grade recorded! Final Score: ${res.gradeRecord.finalScore}% (${res.gradeRecord.grade}). Student CGPA updated to ${res.cgpa.toFixed(2)} (${res.newStanding}).`);
        closeModal('grade-modal');
        document.getElementById('grade-entry-form').reset();
    } else {
        alert('Failed to save grade: ' + res.message);
    }
}

// =========================================================================
// 5. Finance Management
// =========================================================================

async function renderFinance() {
    const res = await apiCall('/finance/overview');
    if (!res.success) return;

    document.getElementById('finance-expected').textContent = `UGX ${res.stats.totalExpected.toLocaleString()}`;
    document.getElementById('finance-collected').textContent = `UGX ${res.stats.totalRevenue.toLocaleString()}`;
    document.getElementById('finance-rate').textContent = `${res.stats.collectionRate}%`;

    const tbody = document.getElementById('finance-tbody');
    tbody.innerHTML = res.balances.map(b => `
        <tr>
            <td><strong>${escapeHtml(b.regNo)}</strong></td>
            <td>${escapeHtml(b.fullName)}</td>
            <td>${escapeHtml(b.program)}</td>
            <td>UGX ${b.totalPaid.toLocaleString()}</td>
            <td><strong style="color: ${b.balance > 0 ? '#b91c1c' : '#15803d'}">UGX ${b.balance.toLocaleString()}</strong></td>
            <td><span class="badge ${b.balance === 0 ? 'normal' : 'pending'}">${escapeHtml(b.status)}</span></td>
            <td>
                <button class="primary-btn sm" onclick="openPaymentModal('${b.id}', '${escapeHtml(b.fullName)}')">
                    <i data-lucide="credit-card"></i> Pay
                </button>
            </td>
        </tr>
    `).join('');

    lucide.createIcons();
}

function openPaymentModal(studentId, studentName) {
    document.getElementById('pay-student-id').value = studentId;
    document.getElementById('pay-student-name').textContent = studentName;
    openModal('payment-modal');
}

async function handleRecordPayment(e) {
    e.preventDefault();
    const payload = {
        studentId: document.getElementById('pay-student-id').value,
        amount: document.getElementById('pay-amount').value,
        purpose: document.getElementById('pay-purpose').value
    };

    const res = await apiCall('/finance/pay', {
        method: 'POST',
        body: JSON.stringify(payload)
    });

    if (res.success) {
        alert(res.message);
        closeModal('payment-modal');
        renderFinance();
    } else {
        alert('Payment failed: ' + res.message);
    }
}

// =========================================================================
// 6. Bulk Data Import/Export Pipeline (Upgrade 4)
// =========================================================================

function openBulkImportModal() {
    document.getElementById('import-validation-section').style.display = 'none';
    document.getElementById('import-commit-btn').style.display = 'none';
    stagedImportRows = [];
    openModal('bulk-import-modal');
}

async function handleFileSelected(input) {
    const file = input.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${API_BASE}/import/students/validate`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` },
        body: formData
    });

    const data = await res.json();
    if (!data.success) {
        alert('Import validation failed: ' + data.message);
        return;
    }

    stagedImportRows = data.preview;

    document.getElementById('import-validation-section').style.display = 'block';
    document.getElementById('import-preview-summary').textContent = `Validated ${data.totalRows} row(s): ${data.validCount} Valid, ${data.invalidCount} Error(s)`;

    const pill = document.getElementById('import-status-pill');
    pill.textContent = data.canCommit ? 'All Checks Passed' : 'Action Required';
    pill.className = `status-badge ${data.canCommit ? 'valid' : 'invalid'}`;

    const commitBtn = document.getElementById('import-commit-btn');
    commitBtn.style.display = data.canCommit ? 'inline-flex' : 'none';

    const tbody = document.getElementById('import-preview-tbody');
    tbody.innerHTML = data.preview.map(p => `
        <tr>
            <td>${p.rowNumber}</td>
            <td><strong>${escapeHtml(p.data.regNo)}</strong></td>
            <td>${escapeHtml(p.data.firstName)} ${escapeHtml(p.data.lastName)}</td>
            <td>${escapeHtml(p.data.email)}</td>
            <td>${escapeHtml(p.data.program)}</td>
            <td><span class="status-badge ${p.isValid ? 'valid' : 'invalid'}">${p.isValid ? 'VALID' : 'INVALID'}</span></td>
            <td style="color: ${p.isValid ? '#166534' : '#dc2626'}; font-size: 12px;">
                ${p.errors.length > 0 ? escapeHtml(p.errors.join('; ')) : 'Ready to import'}
            </td>
        </tr>
    `).join('');
}

async function commitBulkImport() {
    if (stagedImportRows.length === 0) return;

    const res = await apiCall('/import/students/commit', {
        method: 'POST',
        body: JSON.stringify({ validatedRows: stagedImportRows })
    });

    if (res.success) {
        alert(res.message);
        closeModal('bulk-import-modal');
        showSection('registration');
    } else {
        alert('Bulk import commit failed: ' + res.message);
    }
}

function exportStudentsExcel() {
    window.location.href = `${API_BASE}/import/students/export?token=${authToken}`;
}

// =========================================================================
// 7. Immutable Audit Trail & RBAC (Upgrade 3)
// =========================================================================

async function loadAuditLogs() {
    const res = await apiCall('/audit-logs');
    const tbody = document.getElementById('audit-logs-tbody');

    if (!res.success || res.logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">No audit trail events logged yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = res.logs.map(l => {
        let details = '';
        try {
            if (l.newValue) {
                const parsed = JSON.parse(l.newValue);
                details = Object.entries(parsed).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(', ');
            }
        } catch (e) {
            details = l.newValue || '';
        }

        return `
            <tr>
                <td style="font-size: 12px; color: var(--text-muted);">${new Date(l.timestamp).toLocaleString()}</td>
                <td><strong>${escapeHtml(l.userName || 'System')}</strong></td>
                <td><span class="role-pill">${escapeHtml(l.userRole || 'SYSTEM')}</span></td>
                <td><strong>${escapeHtml(l.action)}</strong></td>
                <td><code>${escapeHtml(l.entity)}</code></td>
                <td>${escapeHtml(l.ipAddress || '127.0.0.1')}</td>
                <td style="font-size: 12px;">${details}</td>
            </tr>
        `;
    }).join('');

    lucide.createIcons();
}

function openLoginModal() {
    openModal('login-modal');
}

async function quickLogin(email) {
    const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'Cavendish@2026' })
    });
    const data = await res.json();
    if (data.success) {
        authToken = data.token;
        currentUser = data.user;
        localStorage.setItem('cu_auth_token', authToken);
        updateUserUI();
        closeModal('login-modal');
        alert(`Logged in as: ${currentUser.name} (${currentUser.role})`);
        showSection('overview');
    } else {
        alert('Login failed: ' + data.message);
    }
}

async function handleCustomLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (data.success) {
        authToken = data.token;
        currentUser = data.user;
        localStorage.setItem('cu_auth_token', authToken);
        updateUserUI();
        closeModal('login-modal');
        showSection('overview');
    } else {
        alert('Invalid email or password.');
    }
}

// =========================================================================
// Utilities & Modal Management
// =========================================================================

function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
}

function handleSearch(query) {
    const q = query.toLowerCase();
    const rows = document.querySelectorAll('#registration-list-tbody tr');
    rows.forEach(r => {
        r.style.display = r.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Initial Boot
window.onload = async () => {
    await autoLoginDefaultAdmin();
    showSection('overview');
    lucide.createIcons();
};
