// Data Management System (Using localStorage as a mock DB)
const DB = {
    init() {
        if (!localStorage.getItem('cu_students')) localStorage.setItem('cu_students', JSON.stringify([]));
        if (!localStorage.getItem('cu_payments')) localStorage.setItem('cu_payments', JSON.stringify([]));
        if (!localStorage.getItem('cu_enrollments')) localStorage.setItem('cu_enrollments', JSON.stringify([]));
    },

    getStudents() { return JSON.parse(localStorage.getItem('cu_students')); },
    getPayments() { return JSON.parse(localStorage.getItem('cu_payments')); },
    getEnrollments() { return JSON.parse(localStorage.getItem('cu_enrollments')); },

    saveStudent(student) {
        const students = this.getStudents();
        student.id = `CU/${student.program}/${new Date().getFullYear()}/${(students.length + 1).toString().padStart(3, '0')}`;
        student.status = 'Active';
        student.regDate = new Date().toLocaleDateString();
        students.push(student);
        localStorage.setItem('cu_students', JSON.stringify(students));
        return student;
    },

    savePayment(payment) {
        const payments = this.getPayments();
        payment.id = `PAY-${Date.now()}`;
        payment.date = new Date().toLocaleDateString();
        payments.push(payment);
        localStorage.setItem('cu_payments', JSON.stringify(payments));
    },

    saveEnrollment(enrollment) {
        const enrollments = this.getEnrollments();
        enrollments.push(enrollment);
        localStorage.setItem('cu_enrollments', JSON.stringify(enrollments));
    }
};

// Initialize DB
DB.init();

// UI Rendering Logic
function renderDashboard() {
    const students = DB.getStudents();
    const recentTable = document.querySelector('#overview tbody');
    recentTable.innerHTML = students.slice(-5).reverse().map(s => `
        <tr>
            <td>${s.firstName} ${s.lastName}</td>
            <td>${s.program}</td>
            <td><span class="badge active">${s.status}</span></td>
            <td><button class="icon-btn"><i data-lucide="more-horizontal"></i></button></td>
        </tr>
    `).join('');
    
    // Update stats
    document.querySelector('.stats-grid .stat-info h3').textContent = students.length;
    lucide.createIcons();
}

function renderStudentsList() {
    const students = DB.getStudents();
    const listTable = document.querySelector('#registration-list-tbody');
    if (listTable) {
        listTable.innerHTML = students.length > 0 ? students.map(s => `
            <tr>
                <td>${s.id}</td>
                <td>${s.firstName} ${s.lastName}</td>
                <td>${s.program}</td>
                <td>${s.email}</td>
                <td><span class="badge active">${s.status}</span></td>
            </tr>
        `).join('') : '<tr><td colspan="5" style="text-align:center">No students registered yet.</td></tr>';
    }
}

function renderFinance() {
    const students = DB.getStudents();
    const payments = DB.getPayments();
    const financeTable = document.querySelector('#finance tbody');
    
    financeTable.innerHTML = students.map(s => {
        const studentPayments = payments.filter(p => p.studentId === s.id);
        const totalPaid = studentPayments.reduce((acc, p) => acc + parseFloat(p.amount), 0);
        const balance = 3500000 - totalPaid; // Assuming flat 3.5M fee
        
        return `
            <tr>
                <td>${s.id}</td>
                <td>${s.firstName} ${s.lastName}</td>
                <td>${balance.toLocaleString()}</td>
                <td>15 May 2024</td>
                <td><button class="primary-btn sm" onclick="processPayment('${s.id}')">Pay</button></td>
            </tr>
        `;
    }).join('');
}

function processPayment(studentId) {
    const amount = prompt("Enter payment amount (UGX):");
    if (amount && !isNaN(amount)) {
        DB.savePayment({ studentId, amount });
        alert('Payment recorded!');
        renderFinance();
    }
}

// Navigation logic
function showSection(sectionId) {
    const sections = document.querySelectorAll('.content-section');
    sections.forEach(section => section.classList.remove('active'));

    const navItems = document.querySelectorAll('.sidebar nav li');
    navItems.forEach(item => item.classList.remove('active'));

    document.getElementById(sectionId).classList.add('active');

    navItems.forEach(item => {
        if (item.textContent.toLowerCase().includes(sectionId)) {
            item.classList.add('active');
        }
    });

    // Refresh data on view
    if (sectionId === 'overview') renderDashboard();
    if (sectionId === 'registration') renderStudentsList();
    if (sectionId === 'finance') renderFinance();

    lucide.createIcons();
}

// Form Submission handling
document.getElementById('student-reg-form').addEventListener('submit', function(e) {
    e.preventDefault();
    
    const formData = {
        firstName: this.elements[0].value,
        lastName: this.elements[1].value,
        email: this.elements[2].value,
        program: this.elements[3].value,
        year: this.elements[4].value
    };

    DB.saveStudent(formData);
    this.reset();
    alert('Student registered successfully!');
    showSection('overview');
});

// Initial Load
window.onload = () => {
    renderDashboard();
    lucide.createIcons();
};
