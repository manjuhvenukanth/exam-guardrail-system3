from flask import Flask, request, jsonify, session
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
import os
from datetime import datetime, timedelta
import base64
import cv2
import numpy as np
from geopy.geocoders import Nominatim
import uuid
from config import Config
from models import mongo, User, ExamSession, ViolationLog

app = Flask(__name__)
app.config.from_object(Config)
CORS(app, supports_credentials=True)
mongo.init_app(app)

# Ensure upload directory exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Geocoder for location
geolocator = Nominatim(user_agent="exam_guardrail")

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    email = data.get('email')
    password = data.get('password')
    
    if User.find_by_email(email):
        return jsonify({'error': 'Email already exists'}), 400
    
    password_hash = generate_password_hash(password)
    user_id = User.create_user(username, email, password_hash)
    
    return jsonify({'message': 'User created successfully', 'user_id': str(user_id.inserted_id)}), 201

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('password')
    
    user = User.find_by_email(email)
    if not user or not check_password_hash(user['password_hash'], password):
        return jsonify({'error': 'Invalid credentials'}), 401
    
    session['user_id'] = str(user['_id'])
    return jsonify({
        'message': 'Login successful',
        'user_id': str(user['_id']),
        'username': user['username']
    }), 200

@app.route('/api/exam/start', methods=['POST'])
def start_exam():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401
    
    data = request.json
    exam_name = data.get('exam_name', 'General Exam')
    
    exam_session = ExamSession.create_session(user_id, exam_name)
    return jsonify({
        'session_id': str(exam_session.inserted_id),
        'message': 'Exam session started'
    }), 200

@app.route('/api/exam/log-violation', methods=['POST'])
def log_violation():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401
    
    data = request.json
    session_id = data.get('session_id')
    violation_type = data.get('type')
    details = data.get('details')
    
    if not all([session_id, violation_type, details]):
        return jsonify({'error': 'Missing required fields'}), 400
    
    violation = ExamSession.add_violation(session_id, violation_type, details)
    ViolationLog.log_violation(session_id, violation_type, details)
    
    return jsonify({'message': 'Violation logged', 'violation': violation}), 200

@app.route('/api/exam/capture-media', methods=['POST'])
def capture_media():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401
    
    data = request.json
    session_id = data.get('session_id')
    media_type = data.get('media_type')
    image_data = data.get('image_data')
    
    if not all([session_id, media_type, image_data]):
        return jsonify({'error': 'Missing required fields'}), 400
    
    # Decode base64 image
    try:
        image_data = image_data.split(',')[1]
        image_bytes = base64.b64decode(image_data)
        
        # Save image
        filename = f"{uuid.uuid4()}.jpg"
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        
        with open(filepath, 'wb') as f:
            f.write(image_bytes)
        
        ExamSession.add_media_evidence(session_id, media_type, filepath)
        
        return jsonify({'message': 'Media captured successfully', 'filepath': filepath}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/exam/location', methods=['POST'])
def update_location():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401
    
    data = request.json
    session_id = data.get('session_id')
    latitude = data.get('latitude')
    longitude = data.get('longitude')
    
    if not all([session_id, latitude, longitude]):
        return jsonify({'error': 'Missing location data'}), 400
    
    # Get location details
    try:
        location = geolocator.reverse(f"{latitude}, {longitude}")
        location_data = {
            'latitude': latitude,
            'longitude': longitude,
            'address': location.address if location else 'Unknown',
            'timestamp': datetime.utcnow()
        }
        
        ExamSession.update_location(session_id, location_data)
        return jsonify({'message': 'Location updated', 'location': location_data}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/exam/end/<session_id>', methods=['POST'])
def end_exam(session_id):
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Unauthorized'}), 401
    
    ExamSession.end_session(session_id)
    
    # Get final session data
    session_data = ExamSession.collection.find_one({'_id': ObjectId(session_id)})
    
    return jsonify({
        'message': 'Exam ended',
        'trust_score': session_data.get('trust_score', 0),
        'violations': len(session_data.get('violations', []))
    }), 200

@app.route('/api/admin/dashboard/<user_id>', methods=['GET'])
def get_dashboard(user_id):
    # Admin endpoint to get user's exam history
    sessions = ExamSession.collection.find({'user_id': ObjectId(user_id)}).sort('start_time', -1)
    
    dashboard_data = []
    for session in sessions:
        dashboard_data.append({
            'exam_name': session['exam_name'],
            'start_time': session['start_time'],
            'end_time': session['end_time'],
            'trust_score': session['trust_score'],
            'violations': session['violations'],
            'status': session['status'],
            'location': session.get('location_data', {})
        })
    
    return jsonify(dashboard_data), 200

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)