class ExamMonitor {
    constructor(sessionId, userId) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.violations = [];
        this.trustScore = 100;
        this.tabSwitchStart = null;
        this.lastActivity = Date.now();
        this.idleTimer = null;
        this.mediaStream = null;
        this.isActive = true;
        
        this.init();
    }
    
    async init() {
        await this.setupMediaDevices();
        this.setupEventListeners();
        this.startIdleDetection();
        this.getLocation();
        this.startPeriodicCapture();
    }
    
    async setupMediaDevices() {
        try {
            // Request camera and microphone permissions
            this.mediaStream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: true
            });
            
            // Display camera preview
            const videoPreview = document.getElementById('camera-preview');
            if (videoPreview) {
                videoPreview.srcObject = this.mediaStream;
            }
            
            // Start periodic snapshots
            this.startPeriodicSnapshots();
            
        } catch (error) {
            console.error('Failed to access media devices:', error);
            this.logViolation('media_permission_denied', {
                error: error.message
            });
        }
    }
    
    setupEventListeners() {
        // Tab visibility change (tab switching)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.tabSwitchStart = Date.now();
                this.logViolation('tab_switch_start', {
                    timestamp: new Date().toISOString()
                });
            } else {
                if (this.tabSwitchStart) {
                    const duration = (Date.now() - this.tabSwitchStart) / 1000;
                    this.logViolation('tab_switch_end', {
                        duration_seconds: duration,
                        timestamp: new Date().toISOString()
                    });
                    this.tabSwitchStart = null;
                }
            }
        });
        
        // Window resize
        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                const width = window.innerWidth;
                const height = window.innerHeight;
                const screenWidth = window.screen.width;
                const screenHeight = window.screen.height;
                
                const widthPercentage = (width / screenWidth) * 100;
                const heightPercentage = (height / screenHeight) * 100;
                
                if (widthPercentage < 80 || heightPercentage < 80) {
                    this.logViolation('window_resize', {
                        width: width,
                        height: height,
                        screen_width: screenWidth,
                        screen_height: screenHeight,
                        width_percentage: widthPercentage,
                        height_percentage: heightPercentage
                    });
                }
            }, 500);
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            // Prevent Ctrl+C, Ctrl+V
            if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) {
                e.preventDefault();
                this.logViolation('keyboard_copy', {
                    key: 'Ctrl+C',
                    timestamp: new Date().toISOString()
                });
            }
            
            if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) {
                e.preventDefault();
                this.logViolation('keyboard_paste', {
                    key: 'Ctrl+V',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Prevent F12 (Inspect)
            if (e.key === 'F12') {
                e.preventDefault();
                this.logViolation('developer_tools', {
                    key: 'F12',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Prevent Print Screen (partial prevention)
            if (e.key === 'PrintScreen') {
                this.logViolation('print_screen', {
                    key: 'PrintScreen',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Update last activity for idle detection
            this.lastActivity = Date.now();
        });
        
        // Mouse movement for idle detection
        document.addEventListener('mousemove', () => {
            this.lastActivity = Date.now();
        });
        
        // Context menu (right-click)
        document.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.logViolation('right_click', {
                timestamp: new Date().toISOString()
            });
        });
    }
    
    startIdleDetection() {
        this.idleTimer = setInterval(() => {
            const idleTime = (Date.now() - this.lastActivity) / 1000;
            
            if (idleTime > 60) { // 60 seconds idle threshold
                this.logViolation('idle_detected', {
                    idle_seconds: idleTime,
                    timestamp: new Date().toISOString()
                });
            }
        }, 10000); // Check every 10 seconds
    }
    
    async getLocation() {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const locationData = {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        accuracy: position.coords.accuracy
                    };
                    
                    // Send location to server
                    await fetch('http://localhost:5000/api/exam/location', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            session_id: this.sessionId,
                            ...locationData
                        })
                    });
                },
                (error) => {
                    console.error('Location error:', error);
                    this.logViolation('location_error', {
                        error: error.message
                    });
                }
            );
        }
    }
    
    async captureSnapshot() {
        const videoPreview = document.getElementById('camera-preview');
        if (!videoPreview || !videoPreview.srcObject) return;
        
        try {
            const canvas = document.createElement('canvas');
            canvas.width = videoPreview.videoWidth;
            canvas.height = videoPreview.videoHeight;
            
            const context = canvas.getContext('2d');
            context.drawImage(videoPreview, 0, 0, canvas.width, canvas.height);
            
            const imageData = canvas.toDataURL('image/jpeg', 0.8);
            
            // Send to server
            await fetch('http://localhost:5000/api/exam/capture-media', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    session_id: this.sessionId,
                    media_type: 'snapshot',
                    image_data: imageData
                })
            });
            
        } catch (error) {
            console.error('Failed to capture snapshot:', error);
        }
    }
    
    startPeriodicSnapshots() {
        // Capture snapshot every 30 seconds
        setInterval(() => {
            if (this.isActive) {
                this.captureSnapshot();
            }
        }, 30000);
    }
    
    startPeriodicCapture() {
        // Capture screen recording periodically (simplified)
        setInterval(() => {
            if (this.isActive) {
                // This would implement actual screen recording
                // For demo, we'll just log that recording is active
                console.log('Screen recording active');
            }
        }, 60000);
    }
    
    async logViolation(type, details) {
        const violation = {
            type: type,
            details: details,
            timestamp: new Date().toISOString()
        };
        
        this.violations.push(violation);
        this.trustScore = Math.max(0, this.trustScore - 10);
        
        // Update UI
        this.updateViolationLog(violation);
        this.updateTrustScore();
        
        // Send to server
        try {
            const response = await fetch('http://localhost:5000/api/exam/log-violation', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    session_id: this.sessionId,
                    type: type,
                    details: details
                })
            });
            
            if (!response.ok) {
                console.error('Failed to log violation');
            }
        } catch (error) {
            console.error('Error logging violation:', error);
        }
    }
    
    updateViolationLog(violation) {
        const logContainer = document.getElementById('violation-log');
        if (!logContainer) return;
        
        const violationElement = document.createElement('div');
        violationElement.className = `violation-item ${violation.type.includes('tab') ? 'warning' : 'danger'}`;
        
        let detailsText = '';
        if (violation.type === 'tab_switch_end') {
            detailsText = `Tab switch duration: ${violation.details.duration_seconds} seconds`;
        } else if (violation.type === 'window_resize') {
            detailsText = `Window resized to ${Math.round(violation.details.width_percentage)}% of screen`;
        } else {
            detailsText = violation.type.replace(/_/g, ' ').toUpperCase();
        }
        
        violationElement.innerHTML = `
            <strong>${new Date(violation.timestamp).toLocaleTimeString()}</strong>: ${detailsText}
        `;
        
        logContainer.appendChild(violationElement);
        logContainer.scrollTop = logContainer.scrollHeight;
    }
    
    updateTrustScore() {
        const scoreElement = document.getElementById('trust-score');
        if (scoreElement) {
            scoreElement.textContent = this.trustScore;
            
            // Change color based on score
            if (this.trustScore >= 70) {
                scoreElement.style.color = '#2ecc71';
            } else if (this.trustScore >= 40) {
                scoreElement.style.color = '#f39c12';
            } else {
                scoreElement.style.color = '#e74c3c';
            }
        }
    }
    
    async endExam() {
        this.isActive = false;
        clearInterval(this.idleTimer);
        
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
        }
        
        try {
            const response = await fetch(`http://localhost:5000/api/exam/end/${this.sessionId}`, {
                method: 'POST'
            });
            
            const data = await response.json();
            
            // Show results
            alert(`Exam completed!\nFinal Trust Score: ${data.trust_score}\nViolations: ${data.violations}`);
            
            // Redirect to dashboard
            window.location.href = 'dashboard.html';
            
        } catch (error) {
            console.error('Error ending exam:', error);
        }
    }
}

// Initialize monitor when exam page loads
document.addEventListener('DOMContentLoaded', () => {
    const sessionId = localStorage.getItem('examSessionId');
    const userId = localStorage.getItem('userId');
    
    if (sessionId && userId && window.location.pathname.includes('exam.html')) {
        window.examMonitor = new ExamMonitor(sessionId, userId);
    }
});