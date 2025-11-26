-- User Service Database Schema
-- Supabase SQL Schema for Universal Platform Users

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT,
    full_name VARCHAR(100),
    username VARCHAR(30) UNIQUE,
    avatar_url TEXT,
    phone VARCHAR(20),
    date_of_birth DATE,
    gender VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
    location JSONB DEFAULT '{}',
    role VARCHAR(20) DEFAULT 'user' CHECK (role IN (
        'super_admin', 'admin', 'moderator', 'business_owner', 
        'premium_user', 'verified_user', 'user', 'guest'
    )),
    permissions TEXT[] DEFAULT ARRAY[]::TEXT[],
    preferences JSONB DEFAULT '{
        "language": "en",
        "timezone": "UTC",
        "currency": "USD",
        "notifications": {
            "email": true,
            "push": true,
            "sms": false,
            "marketing": false
        },
        "privacy": {
            "profile_visibility": "public",
            "show_online_status": true,
            "allow_friend_requests": true,
            "show_activity": false
        },
        "theme": "auto",
        "communication_preferences": {
            "preferred_contact_method": "email",
            "available_hours": {
                "start": "09:00",
                "end": "17:00"
            }
        }
    }',
    platform_access JSONB DEFAULT '{
        "ecommerce": {"enabled": true},
        "travel": {"enabled": true},
        "crypto_hub": {"enabled": false},
        "real_estate": {"enabled": true},
        "services": {"enabled": true},
        "social": {"enabled": true},
        "jobs": {"enabled": true},
        "sports_live": {"enabled": true},
        "media": {"enabled": true, "storage_quota": 1000}
    }',
    verification JSONB DEFAULT '{
        "email_verified": false,
        "phone_verified": false,
        "identity_verified": false,
        "verification_level": "basic"
    }',
    security JSONB DEFAULT '{
        "two_factor_enabled": false,
        "login_attempts": 0,
        "password_changed_at": null,
        "security_questions": []
    }',
    profile_completion INTEGER DEFAULT 0 CHECK (profile_completion >= 0 AND profile_completion <= 100),
    subscription JSONB DEFAULT '{
        "plan": "free",
        "features": ["basic_access"]
    }',
    social_links JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    is_blocked BOOLEAN DEFAULT false,
    blocked_reason TEXT,
    blocked_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_activity_at TIMESTAMPTZ
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active);
CREATE INDEX IF NOT EXISTS idx_users_is_blocked ON users(is_blocked);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);
CREATE INDEX IF NOT EXISTS idx_users_last_activity ON users(last_activity_at);

-- Create GIN indexes for JSONB columns
CREATE INDEX IF NOT EXISTS idx_users_preferences ON users USING GIN(preferences);
CREATE INDEX IF NOT EXISTS idx_users_platform_access ON users USING GIN(platform_access);
CREATE INDEX IF NOT EXISTS idx_users_verification ON users USING GIN(verification);
CREATE INDEX IF NOT EXISTS idx_users_metadata ON users USING GIN(metadata);

-- Create user sessions table for JWT token management
CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id VARCHAR(64) UNIQUE NOT NULL,
    refresh_token_hash TEXT NOT NULL,
    client_type VARCHAR(10) CHECK (client_type IN ('mobile', 'web', 'admin')),
    ip_address INET,
    user_agent TEXT,
    is_active BOOLEAN DEFAULT true,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_used_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_session_id ON user_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_is_active ON user_sessions(is_active);

-- Create login attempts table for security tracking
CREATE TABLE IF NOT EXISTS login_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    ip_address INET NOT NULL,
    user_agent TEXT,
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(100),
    location JSONB,
    attempted_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_user_id ON login_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip_address);
CREATE INDEX IF NOT EXISTS idx_login_attempts_attempted_at ON login_attempts(attempted_at);

-- Create password reset tokens table
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_expires_at ON password_reset_tokens(expires_at);

-- Create email verification tokens table
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_user_id ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_expires_at ON email_verification_tokens(expires_at);

-- Create phone verification codes table
CREATE TABLE IF NOT EXISTS phone_verification_codes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    phone VARCHAR(20) NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_phone_verification_user_id ON phone_verification_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_phone_verification_phone ON phone_verification_codes(phone);
CREATE INDEX IF NOT EXISTS idx_phone_verification_expires_at ON phone_verification_codes(expires_at);

-- Create 2FA secrets table
CREATE TABLE IF NOT EXISTS two_factor_secrets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    secret_encrypted TEXT NOT NULL,
    backup_codes TEXT[], -- Encrypted backup codes
    enabled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_2fa_secrets_user_id ON two_factor_secrets(user_id);

-- Create user activity log table
CREATE TABLE IF NOT EXISTS user_activity_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_type VARCHAR(50) NOT NULL,
    description TEXT,
    ip_address INET,
    user_agent TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_log_user_id ON user_activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_type ON user_activity_log(activity_type);
CREATE INDEX IF NOT EXISTS idx_activity_log_created_at ON user_activity_log(created_at);

-- Update trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger for users table
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Clean up expired tokens function
CREATE OR REPLACE FUNCTION cleanup_expired_tokens()
RETURNS void AS $$
BEGIN
    -- Clean up expired password reset tokens
    DELETE FROM password_reset_tokens WHERE expires_at < NOW();
    
    -- Clean up expired email verification tokens
    DELETE FROM email_verification_tokens WHERE expires_at < NOW();
    
    -- Clean up expired phone verification codes
    DELETE FROM phone_verification_codes WHERE expires_at < NOW();
    
    -- Clean up expired sessions
    UPDATE user_sessions SET is_active = false WHERE expires_at < NOW();
    
    -- Clean up old login attempts (keep only last 30 days)
    DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL '30 days';
    
    -- Clean up old activity logs (keep only last 90 days)
    DELETE FROM user_activity_log WHERE created_at < NOW() - INTERVAL '90 days';
END;
$$ language 'plpgsql';

-- Row Level Security (RLS) Policies
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_verification_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_verification_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE two_factor_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_activity_log ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can read/update their own data
CREATE POLICY users_own_data ON users
    FOR ALL USING (id = current_setting('app.current_user_id')::uuid);

-- RLS Policy: Service role can access all data
CREATE POLICY users_service_role ON users
    FOR ALL USING (current_setting('role') = 'service_role');

-- Apply similar policies to other tables
CREATE POLICY sessions_own_data ON user_sessions
    FOR ALL USING (user_id = current_setting('app.current_user_id')::uuid);

CREATE POLICY sessions_service_role ON user_sessions
    FOR ALL USING (current_setting('role') = 'service_role');

-- Insert default super admin user (for initial setup)
-- Note: Change password immediately after first deployment
INSERT INTO users (
    id,
    email,
    password_hash,
    full_name,
    role,
    permissions,
    verification,
    platform_access,
    is_active
) VALUES (
    '00000000-0000-0000-0000-000000000001',
    'admin@mukulah.com',
    '$2b$12$LQv3c1yqBwYweeHGcT9k3.YeZj5j5j5j5j5j5j5j5j5j5j5j5j5j5j5', -- Change this!
    'System Administrator',
    'super_admin',
    ARRAY[
        'user.read', 'user.write', 'user.delete', 'admin.access', 'moderator.access',
        'business.manage', 'content.moderate', 'system.configure', 'analytics.view',
        'payments.process', 'orders.manage', 'products.manage', 'bookings.manage',
        'crypto.trade', 'properties.list', 'services.offer', 'social.post',
        'jobs.post', 'sports.manage', 'media.upload'
    ],
    '{"email_verified": true, "phone_verified": false, "identity_verified": true, "verification_level": "advanced"}',
    '{
        "ecommerce": {"enabled": true, "seller_approved": true},
        "travel": {"enabled": true, "agent_verified": true},
        "crypto_hub": {"enabled": true, "trading_level": "professional"},
        "real_estate": {"enabled": true, "agent_license": "verified"},
        "services": {"enabled": true, "provider_verified": true},
        "social": {"enabled": true, "content_creator": true},
        "jobs": {"enabled": true, "recruiter_verified": true},
        "sports_live": {"enabled": true, "commentator_approved": true},
        "media": {"enabled": true, "storage_quota": 100000}
    }',
    true
) ON CONFLICT (id) DO NOTHING;

-- Create a function to schedule cleanup
-- This should be called by a cron job or scheduled task
SELECT cron.schedule('cleanup-expired-tokens', '0 2 * * *', 'SELECT cleanup_expired_tokens();');