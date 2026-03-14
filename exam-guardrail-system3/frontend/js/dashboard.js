class Dashboard {
    constructor() {
        this.userId = localStorage.getItem('userId');
        this.username = localStorage.getItem('username');
        this.sessions = [];
        this.chart = null;
        this.init();
    }
    
    async init() {
        await this.loadDashboardData();
        this.setupEventListeners();
        this.updateUserInfo();
    }
    
    updateUserInfo() {
        const userElement = document.getElementById('username-display');
        if (userElement) {
            userElement.textContent = this.username || 'User';
        }
    }
    
    async loadDashboardData() {
        try {
            const response = await fetch(`http://localhost:5000/api/admin/dashboard/${this.userId}`);
            if (!response.ok) {
                throw new Error('Failed to load dashboard data');
            }
            this.sessions = await response.json();
            
            this.renderStats();
            this.renderSessionsTable();
            this.renderViolationsChart();
            this.renderTimeline();
            
        } catch (error) {
            console.error('Failed to load dashboard data:', error);
            this.showError('Failed to load dashboard data. Please try again.');
        }
    }
    
    renderStats() {
        const totalExams = this.sessions.length;
        const avgTrustScore = this.sessions.length > 0 
            ? Math.round(this.sessions.reduce((acc, session) => acc + (session.trust_score || 0), 0) / this.sessions.length)
            : 0;
        const totalViolations = this.sessions.reduce((acc, session) => acc + (session.violations?.length || 0), 0);
        const completedExams = this.sessions.filter(s => s.status === 'completed').length;
        
        this.updateStatElement('total-exams', totalExams);
        this.updateStatElement('avg-trust-score', avgTrustScore);
        this.updateStatElement('total-violations', totalViolations);
        this.updateStatElement('completed-exams', completedExams);
    }
    
    updateStatElement(id, value) {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = value;
        }
    }
    
    renderSessionsTable() {
        const tbody = document.getElementById('sessions-table-body');
        if (!tbody) return;
        
        if (this.sessions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center">No exam sessions found</td></tr>';
            return;
        }
        
        tbody.innerHTML = this.sessions.map(session => {
            const startDate = session.start_time ? new Date(session.start_time) : new Date();
            const endDate = session.end_time ? new Date(session.end_time) : null;
            const duration = endDate ? this.calculateDuration(startDate, endDate) : 'In progress';
            
            return `
                <tr onclick="dashboard.showSessionDetails('${session._id}')" style="cursor: pointer;">
                    <td>${startDate.toLocaleDateString()}</td>
                    <td>${startDate.toLocaleTimeString()}</td>
                    <td>${session.exam_name || 'General Exam'}</td>
                    <td>
                        <span class="status-badge ${session.status || 'unknown'}">
                            ${session.status || 'Unknown'}
                        </span>
                    </td>
                    <td>
                        <span class="trust-score-badge ${this.getTrustScoreClass(session.trust_score || 0)}">
                            ${session.trust_score || 0}
                        </span>
                    </td>
                    <td>
                        <span class="violation-count ${session.violations?.length > 0 ? 'has-violations' : ''}">
                            ${session.violations?.length || 0}
                        </span>
                    </td>
                    <td>${duration}</td>
                </tr>
            `;
        }).join('');
    }
    
    getTrustScoreClass(score) {
        if (score >= 80) return 'high';
        if (score >= 60) return 'medium';
        return 'low';
    }
    
    calculateDuration(start, end) {
        const diffMs = end - start;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const remainingMins = diffMins % 60;
        
        if (diffHours > 0) {
            return `${diffHours}h ${remainingMins}m`;
        }
        return `${diffMins}m`;
    }
    
    renderViolationsChart() {
        const ctx = document.getElementById('violations-chart')?.getContext('2d');
        if (!ctx) return;
        
        // Aggregate violations by type
        const violationCounts = {};
        this.sessions.forEach(session => {
            if (session.violations && Array.isArray(session.violations)) {
                session.violations.forEach(violation => {
                    const type = violation.type || 'unknown';
                    violationCounts[type] = (violationCounts[type] || 0) + 1;
                });
            }
        });
        
        const labels = Object.keys(violationCounts).map(type => 
            type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
        );
        const data = Object.values(violationCounts);
        
        // Destroy existing chart if it exists
        if (this.chart) {
            this.chart.destroy();
        }
        
        // Create new chart
        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels.length > 0 ? labels : ['No Violations'],
                datasets: [{
                    label: 'Number of Violations',
                    data: data.length > 0 ? data : [0],
                    backgroundColor: [
                        'rgba(255, 99, 132, 0.2)',
                        'rgba(54, 162, 235, 0.2)',
                        'rgba(255, 206, 86, 0.2)',
                        'rgba(75, 192, 192, 0.2)',
                        'rgba(153, 102, 255, 0.2)',
                        'rgba(255, 159, 64, 0.2)'
                    ],
                    borderColor: [
                        'rgba(255, 99, 132, 1)',
                        'rgba(54, 162, 235, 1)',
                        'rgba(255, 206, 86, 1)',
                        'rgba(75, 192, 192, 1)',
                        'rgba(153, 102, 255, 1)',
                        'rgba(255, 159, 64, 1)'
                    ],
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            stepSize: 1
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    title: {
                        display: true,
                        text: 'Violations by Type'
                    }
                }
            }
        });
    }
    
    renderTimeline() {
        const timelineElement = document.getElementById('violation-timeline');
        if (!timelineElement) return;
        
        // Collect all violations with timestamps
        const allViolations = [];
        this.sessions.forEach(session => {
            if (session.violations && Array.isArray(session.violations)) {
                session.violations.forEach(violation => {
                    allViolations.push({
                        ...violation,
                        examName: session.exam_name || 'General Exam',
                        date: new Date(violation.timestamp || session.start_time)
                    });
                });
            }
        });
        
        // Sort by date (most recent first)
        allViolations.sort((a, b) => b.date - a.date);
        
        // Take only the most recent 10 violations
        const recentViolations = allViolations.slice(0, 10);
        
        if (recentViolations.length === 0) {
            timelineElement.innerHTML = '<div class="no-data">No violations recorded</div>';
            return;
        }
        
        timelineElement.innerHTML = recentViolations.map(violation => {
            const timeAgo = this.getTimeAgo(violation.date);
            const violationType = violation.type || 'unknown';
            const formattedType = violationType.split('_').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1)
            ).join(' ');
            
            return `
                <div class="timeline-item ${violationType}">
                    <div class="timeline-time">${timeAgo}</div>
                    <div class="timeline-content">
                        <strong>${formattedType}</strong>
                        <div class="timeline-details">
                            ${violation.examName} - ${this.formatViolationDetails(violation.details)}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    getTimeAgo(date) {
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);
        
        if (diffDays > 0) {
            return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
        }
        if (diffHours > 0) {
            return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
        }
        if (diffMins > 0) {
            return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
        }
        return 'Just now';
    }
    
    formatViolationDetails(details) {
        if (!details) return 'No details';
        
        if (typeof details === 'string') return details;
        
        if (details.duration_seconds) {
            return `Duration: ${details.duration_seconds} seconds`;
        }
        if (details.width_percentage) {
            return `Window size: ${Math.round(details.width_percentage)}% of screen`;
        }
        if (details.key) {
            return `Key pressed: ${details.key}`;
        }
        if (details.idle_seconds) {
            return `Idle time: ${Math.round(details.idle_seconds)} seconds`;
        }
        
        return JSON.stringify(details);
    }
    
    async showSessionDetails(sessionId) {
        const session = this.sessions.find(s => s._id === sessionId);
        if (!session) return;
        
        // Create modal for session details
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Session Details</h3>
                    <button class="close-btn" onclick="this.closest('.modal').remove()">&times;</button>
                </div>
                <div class="modal-body">
                    <h4>${session.exam_name || 'General Exam'}</h4>
                    <p><strong>Date:</strong> ${new Date(session.start_time).toLocaleString()}</p>
                    <p><strong>Status:</strong> <span class="status-badge ${session.status}">${session.status}</span></p>
                    <p><strong>Trust Score:</strong> <span class="trust-score-badge ${this.getTrustScoreClass(session.trust_score || 0)}">${session.trust_score || 0}</span></p>
                    
                    <h4>Violations (${session.violations?.length || 0})</h4>
                    <div class="violation-list">
                        ${this.renderViolationList(session.violations || [])}
                    </div>
                    
                    <h4>Location Information</h4>
                    <p><strong>Address:</strong> ${session.location?.address || 'Unknown'}</p>
                    <p><strong>Coordinates:</strong> ${session.location?.latitude ? `${session.location.latitude}, ${session.location.longitude}` : 'Unknown'}</p>
                    
                    <h4>Media Evidence</h4>
                    <div class="media-evidence">
                        ${this.renderMediaEvidence(session.media_evidence || [])}
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Close modal when clicking outside
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });
    }
    
    renderViolationList(violations) {
        if (violations.length === 0) {
            return '<p>No violations in this session</p>';
        }
        
        return violations.map(violation => {
            const time = violation.timestamp ? new Date(violation.timestamp).toLocaleString() : 'Unknown time';
            const type = violation.type || 'unknown';
            const formattedType = type.split('_').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1)
            ).join(' ');
            
            return `
                <div class="violation-detail-item">
                    <strong>${formattedType}</strong>
                    <span class="violation-time">${time}</span>
                    <div class="violation-details">${this.formatViolationDetails(violation.details)}</div>
                </div>
            `;
        }).join('');
    }
    
    renderMediaEvidence(evidence) {
        if (evidence.length === 0) {
            return '<p>No media evidence available</p>';
        }
        
        return evidence.map(item => {
            return `
                <div class="evidence-item">
                    <p><strong>${item.type || 'Snapshot'}</strong> - ${new Date(item.timestamp).toLocaleString()}</p>
                    <img src="/api/media/${item.file_path}" alt="Evidence snapshot" style="max-width: 200px; max-height: 150px;">
                </div>
            `;
        }).join('');
    }
    
    setupEventListeners() {
        // Refresh button
        const refreshBtn = document.getElementById('refresh-dashboard');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => this.refreshDashboard());
        }
        
        // Export button
        const exportBtn = document.getElementById('export-data');
        if (exportBtn) {
            exportBtn.addEventListener('click', () => this.exportData());
        }
        
        // Filter buttons
        const filterBtns = document.querySelectorAll('.filter-btn');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', (e) => this.filterSessions(e.target.dataset.filter));
        });
        
        // Logout button
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => this.logout());
        }
    }
    
    async refreshDashboard() {
        const refreshBtn = document.getElementById('refresh-dashboard');
        if (refreshBtn) {
            refreshBtn.disabled = true;
            refreshBtn.textContent = 'Refreshing...';
        }
        
        await this.loadDashboardData();
        
        if (refreshBtn) {
            refreshBtn.disabled = false;
            refreshBtn.textContent = 'Refresh';
        }
    }
    
    exportData() {
        const dataStr = JSON.stringify(this.sessions, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
        
        const exportFileDefaultName = `exam-data-${new Date().toISOString().split('T')[0]}.json`;
        
        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
    }
    
    filterSessions(filter) {
        // Implement filtering logic here
        console.log('Filtering by:', filter);
        // You can add filtering functionality based on the filter parameter
    }
    
    logout() {
        localStorage.removeItem('userId');
        localStorage.removeItem('username');
        localStorage.removeItem('examSessionId');
        window.location.href = 'login.html';
    }
    
    showError(message) {
        // Create error toast/notification
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-toast';
        errorDiv.textContent = message;
        errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #e74c3c;
            color: white;
            padding: 15px 20px;
            border-radius: 5px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            z-index: 1000;
            animation: slideIn 0.3s ease;
        `;
        
        document.body.appendChild(errorDiv);
        
        setTimeout(() => {
            errorDiv.remove();
        }, 5000);
    }
}

// Initialize dashboard when page loads
document.addEventListener('DOMContentLoaded', () => {
    // Check if user is logged in
    if (!localStorage.getItem('userId')) {
        window.location.href = 'login.html';
        return;
    }
    
    // Initialize dashboard
    window.dashboard = new Dashboard();
});

// Add this CSS to your style.css file
const style = document.createElement('style');
style.textContent = `
    .trust-score-badge {
        padding: 4px 8px;
        border-radius: 4px;
        font-weight: bold;
    }
    
    .trust-score-badge.high {
        background: #2ecc71;
        color: white;
    }
    
    .trust-score-badge.medium {
        background: #f39c12;
        color: white;
    }
    
    .trust-score-badge.low {
        background: #e74c3c;
        color: white;
    }
    
    .violation-count {
        padding: 4px 8px;
        border-radius: 4px;
        background: #ecf0f1;
    }
    
    .violation-count.has-violations {
        background: #e74c3c;
        color: white;
    }
    
    .timeline-item {
        padding: 10px;
        border-left: 3px solid #ddd;
        margin-bottom: 10px;
        background: #f8f9fa;
    }
    
    .timeline-item.tab_switch {
        border-left-color: #f39c12;
    }
    
    .timeline-item.window_resize {
        border-left-color: #3498db;
    }
    
    .timeline-item.keyboard_copy {
        border-left-color: #e74c3c;
    }
    
    .timeline-item.idle_detected {
        border-left-color: #95a5a6;
    }
    
    .timeline-time {
        font-size: 0.85em;
        color: #7f8c8d;
        margin-bottom: 5px;
    }
    
    .timeline-content {
        font-size: 0.95em;
    }
    
    .timeline-details {
        font-size: 0.85em;
        color: #7f8c8d;
        margin-top: 5px;
    }
    
    .violation-detail-item {
        padding: 10px;
        border-bottom: 1px solid #ecf0f1;
    }
    
    .violation-time {
        font-size: 0.85em;
        color: #7f8c8d;
        margin-left: 10px;
    }
    
    .modal-body {
        max-height: 70vh;
        overflow-y: auto;
    }
    
    .evidence-item {
        margin-bottom: 15px;
        padding: 10px;
        background: #f8f9fa;
        border-radius: 5px;
    }
    
    .evidence-item img {
        border-radius: 5px;
        margin-top: 10px;
    }
    
    .no-data {
        text-align: center;
        padding: 30px;
        color: #7f8c8d;
        font-style: italic;
    }
    
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
`;

document.head.appendChild(style);