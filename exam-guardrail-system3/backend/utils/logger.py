# In your app.py, add these imports and usage

from utils.logger import (
    log_violation, 
    log_system_event, 
    log_user_activity, 
    log_performance,
    log_error,
    get_logger
)
import time

# Get a logger for this module
logger = get_logger(__name__)

@app.before_request
def before_request():
    """Log request start time"""
    request.start_time = time.time()

@app.after_request
def after_request(response):
    """Log request completion with performance metrics"""
    if hasattr(request, 'start_time'):
        duration = (time.time() - request.start_time) * 1000  # Convert to ms
        log_performance(
            operation=f"{request.method} {request.path}",
            duration_ms=duration,
            success=response.status_code < 400,
            details={
                'status_code': response.status_code,
                'user_id': session.get('user_id'),
                'ip': request.remote_addr
            }
        )
    return response

@app.route('/api/auth/login', methods=['POST'])
def login():
    start_time = time.time()
    
    try:
        data = request.json
        email = data.get('email')
        password = data.get('password')
        
        log_system_event(
            'login_attempt',
            f"Login attempt for email: {email}",
            {'ip': request.remote_addr}
        )
        
        user = User.find_by_email(email)
        if not user or not check_password_hash(user['password_hash'], password):
            log_system_event(
                'login_failed',
                f"Failed login attempt for email: {email}",
                {'reason': 'Invalid credentials'}
            )
            return jsonify({'error': 'Invalid credentials'}), 401
        
        session['user_id'] = str(user['_id'])
        
        log_user_activity(
            str(user['_id']),
            None,
            'login_success',
            {'ip': request.remote_addr}
        )
        
        duration = (time.time() - start_time) * 1000
        log_performance('login', duration, True)
        
        return jsonify({
            'message': 'Login successful',
            'user_id': str(user['_id']),
            'username': user['username']
        }), 200
        
    except Exception as e:
        log_error(
            'login_error',
            str(e),
            traceback.format_exc(),
            user_id=session.get('user_id')
        )
        return jsonify({'error': 'Internal server error'}), 500

@app.route('/api/exam/log-violation', methods=['POST'])
def log_violation_endpoint():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401
    
    data = request.json
    session_id = data.get('session_id')
    violation_type = data.get('type')
    details = data.get('details')
    
    # Use the logger to record violation
    log_violation(
        session_id=session_id,
        user_id=user_id,
        violation_type=violation_type,
        details=details,
        severity='WARNING'  # Could be dynamic based on violation type
    )
    
    # Also store in database
    violation = ExamSession.add_violation(session_id, violation_type, details)
    ViolationLog.log_violation(session_id, violation_type, details)
    
    return jsonify({'message': 'Violation logged', 'violation': violation}), 200

@app.errorhandler(Exception)
def handle_error(error):
    """Global error handler"""
    log_error(
        'unhandled_exception',
        str(error),
        traceback.format_exc(),
        user_id=session.get('user_id')
    )
    return jsonify({'error': 'An unexpected error occurred'}), 500