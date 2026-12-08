-- BreathDx – Non-Invasive Diabetes Monitoring System
-- Database schema (PostgreSQL). Generated from backend/models.py by backend/export_schema.py.
-- The backend creates these tables automatically on first start; this file is for reference
-- or for creating an empty database by hand.
--
-- Tables
--   medical_personnel  Medical staff (administrator role). Self-registered; email must be verified.
--   patients           Patients (regular users). Created by medical staff with an emailed
--                      temporary password that must be changed at first login.
--   readings           Breath-analysis results: acetone ppm, temperature, humidity, level,
--                      SVR-estimated blood glucose and the health suggestion.
--   activity_logs      Append-only audit trail (UPDATE/DELETE blocked by triggers below).
--   notifications      In-app notifications, pushed in real time over WebSocket.
--   email_tokens       SHA-256 hashes of single-use email verification / password reset tokens.


CREATE TABLE activity_logs (
	id SERIAL NOT NULL, 
	actor_id INTEGER, 
	actor_role VARCHAR NOT NULL, 
	actor_name VARCHAR NOT NULL, 
	action VARCHAR NOT NULL, 
	module VARCHAR NOT NULL, 
	description VARCHAR NOT NULL, 
	status VARCHAR NOT NULL, 
	medical_personnel_id INTEGER, 
	patient_id INTEGER, 
	ip_address VARCHAR, 
	created_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id)
);

CREATE INDEX ix_activity_logs_action ON activity_logs (action);

CREATE INDEX ix_activity_logs_created_at ON activity_logs (created_at);

CREATE INDEX ix_activity_logs_id ON activity_logs (id);

CREATE INDEX ix_activity_logs_medical_personnel_id ON activity_logs (medical_personnel_id);

CREATE INDEX ix_activity_logs_module ON activity_logs (module);

CREATE INDEX ix_activity_logs_patient_id ON activity_logs (patient_id);


CREATE TABLE email_tokens (
	id SERIAL NOT NULL, 
	user_role VARCHAR NOT NULL, 
	user_id INTEGER NOT NULL, 
	purpose VARCHAR NOT NULL, 
	token_hash VARCHAR NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	used_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id)
);

CREATE INDEX ix_email_tokens_id ON email_tokens (id);

CREATE UNIQUE INDEX ix_email_tokens_token_hash ON email_tokens (token_hash);

CREATE INDEX ix_email_tokens_user_id ON email_tokens (user_id);


CREATE TABLE medical_personnel (
	id SERIAL NOT NULL, 
	full_name VARCHAR NOT NULL, 
	email VARCHAR NOT NULL, 
	hashed_password VARCHAR NOT NULL, 
	profession VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	email_verified BOOLEAN NOT NULL, 
	email_verified_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id)
);

CREATE UNIQUE INDEX ix_medical_personnel_email ON medical_personnel (email);

CREATE INDEX ix_medical_personnel_id ON medical_personnel (id);


CREATE TABLE notifications (
	id SERIAL NOT NULL, 
	recipient_role VARCHAR NOT NULL, 
	recipient_id INTEGER NOT NULL, 
	category VARCHAR NOT NULL, 
	severity VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	message VARCHAR NOT NULL, 
	link VARCHAR, 
	is_read BOOLEAN NOT NULL, 
	read_at TIMESTAMP WITH TIME ZONE, 
	activity_log_id INTEGER, 
	created_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id)
);

CREATE INDEX ix_notifications_category ON notifications (category);

CREATE INDEX ix_notifications_created_at ON notifications (created_at);

CREATE INDEX ix_notifications_id ON notifications (id);

CREATE INDEX ix_notifications_is_read ON notifications (is_read);

CREATE INDEX ix_notifications_recipient_id ON notifications (recipient_id);

CREATE INDEX ix_notifications_recipient_role ON notifications (recipient_role);


CREATE TABLE patients (
	id SERIAL NOT NULL, 
	full_name VARCHAR NOT NULL, 
	email VARCHAR NOT NULL, 
	hashed_password VARCHAR NOT NULL, 
	age INTEGER NOT NULL, 
	gender VARCHAR NOT NULL, 
	contact VARCHAR, 
	is_diabetic VARCHAR, 
	medical_personnel_id INTEGER NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	must_change_password BOOLEAN NOT NULL, 
	temp_password_expires_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(medical_personnel_id) REFERENCES medical_personnel (id)
);

CREATE UNIQUE INDEX ix_patients_email ON patients (email);

CREATE INDEX ix_patients_id ON patients (id);


CREATE TABLE readings (
	id SERIAL NOT NULL, 
	patient_id INTEGER NOT NULL, 
	acetone_ppm FLOAT NOT NULL, 
	temperature FLOAT NOT NULL, 
	humidity FLOAT NOT NULL, 
	diabetes_level diabeteslevel NOT NULL, 
	raw_sensor_value INTEGER, 
	suggestion VARCHAR, 
	predicted_bgl FLOAT, 
	glucose_level VARCHAR, 
	taken_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(patient_id) REFERENCES patients (id)
);

CREATE INDEX ix_readings_id ON readings (id);


-- Audit trail protection: activity_logs is append-only.
CREATE OR REPLACE FUNCTION activity_logs_append_only() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'activity_logs is append-only'; END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS activity_logs_append_only ON activity_logs;
CREATE TRIGGER activity_logs_append_only BEFORE UPDATE OR DELETE ON activity_logs
FOR EACH ROW EXECUTE FUNCTION activity_logs_append_only();
