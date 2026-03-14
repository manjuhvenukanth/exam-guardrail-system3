from datetime import datetime
from flask_pymongo import PyMongo
from bson import ObjectId

mongo = PyMongo()

class User:
    collection = mongo.db.users
    
    @staticmethod
    def create_user(username, email, password_hash):
        user = {
            'username': username,
            'email': email,
            'password_hash': password_hash,
            'created_at': datetime.utcnow(),
            'exam_history': []
        }
        return User.collection.insert_one(user)
    
    @staticmethod
    def find_by_email(email):
        return User.collection.find_one({'email': email})

class ExamSession:
    collection = mongo.db.exam_sessions
    
    @staticmethod
    def create_session(user_id, exam_name):
        session = {
            'user_id': ObjectId(user_id),
            'exam_name': exam_name,
            'start_time': datetime.utcnow(),
            'end_time': None,
            'violations': [],
            'media_evidence': [],
            'location_data': {},
            'trust_score': 100,
            'status': 'active'
        }
        return ExamSession.collection.insert_one(session)
    
    @staticmethod
    def add_violation(session_id, violation_type, details):
        violation = {
            'timestamp': datetime.utcnow(),
            'type': violation_type,
            'details': details
        }
        ExamSession.collection.update_one(
            {'_id': ObjectId(session_id)},
            {
                '$push': {'violations': violation},
                '$inc': {'trust_score': -10}  # Deduct 10 points per violation
            }
        )
        return violation
    
    @staticmethod
    def add_media_evidence(session_id, media_type, file_path):
        evidence = {
            'timestamp': datetime.utcnow(),
            'type': media_type,
            'file_path': file_path
        }
        ExamSession.collection.update_one(
            {'_id': ObjectId(session_id)},
            {'$push': {'media_evidence': evidence}}
        )
    
    @staticmethod
    def update_location(session_id, location_data):
        ExamSession.collection.update_one(
            {'_id': ObjectId(session_id)},
            {'$set': {'location_data': location_data}}
        )
    
    @staticmethod
    def end_session(session_id):
        ExamSession.collection.update_one(
            {'_id': ObjectId(session_id)},
            {
                '$set': {
                    'end_time': datetime.utcnow(),
                    'status': 'completed'
                }
            }
        )

class ViolationLog:
    collection = mongo.db.violation_logs
    
    @staticmethod
    def log_violation(session_id, violation_type, details):
        log = {
            'session_id': ObjectId(session_id),
            'timestamp': datetime.utcnow(),
            'type': violation_type,
            'details': details
        }
        return ViolationLog.collection.insert_one(log)