-- ===================================================
-- Mukulah Universal Platform - User Service
-- Supabase Compatible Database Schema
-- ===================================================
-- This schema works with existing Supabase users table
-- and adds additional tables for extended functionality

-- ===================================================
-- EXTENSIONS
-- ===================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ===================================================
-- EXISTING USERS TABLE (Reference Only - Already Exists)
-- ===================================================
-- Your existing users table structure:
-- create table public.users (
--   id uuid not null,
--   full_name text null,
--   avatar_url text null,
--   phone text null,
--   address jsonb null,
--   preferences jsonb null default '{"currency": "USD", "language": "en", "dark_mode": false, "notifications": true}'::jsonb,
--   membership_tier text null default 'basic'::text,
--   role text null default 'USER'::text,
--   loyalty_points integer null default 0,
--   email_verified boolean null default false,
--   phone_verified boolean null default false,
--   created_at timestamp with time zone not null default timezone ('utc'::text, now()),
--   updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
--   username text null,
--   constraint users_pkey primary key (id),
--   constraint users_id_fkey foreign KEY (id) references auth.users (id) on delete CASCADE,
--   constraint users_membership_tier_check check (
--     (membership_tier = any (array['basic'::text, 'premium'::text, 'vip'::text]))
--   ),
--   constraint users_role_check check (
--     (role = any (array['USER'::text, 'ADMIN'::text, 'SUPERADMIN'::text]))
--   )
-- ) TABLESPACE pg_default;

-- ===================================================
-- EXTENDED TABLES FOR USER SERVICE FUNCTIONALITY
-- ===================================================

-- User Sessions Table (JWT session management)
CREATE TABLE IF NOT EXISTS public.user_sessions (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_id text NOT NULL UNIQUE,
    access_token_hash text NOT NULL,
    refresh_token_hash text NOT NULL,
    client_type text NOT NULL CHECK (client_type IN ('mobile', 'web', 'admin')),
    ip_address inet,
    user_agent text,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    last_used_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Login Attempts Table (Security tracking)
CREATE TABLE IF NOT EXISTS public.login_attempts (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
    email text,
    ip_address inet NOT NULL,
    user_agent text,
    success boolean NOT NULL DEFAULT false,
    failure_reason text,
    location jsonb,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Password Reset Tokens Table
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE,
    expires_at timestamp with time zone NOT NULL,
    used boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Email Verification Tokens Table
CREATE TABLE IF NOT EXISTS public.email_verification_tokens (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE,
    expires_at timestamp with time zone NOT NULL,
    verified boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Phone Verification Codes Table
CREATE TABLE IF NOT EXISTS public.phone_verification_codes (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    phone text NOT NULL,
    code text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    verified boolean DEFAULT false,
    attempts integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Two Factor Authentication Secrets Table
CREATE TABLE IF NOT EXISTS public.two_factor_secrets (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    secret text NOT NULL,
    enabled boolean DEFAULT false,
    backup_codes text[],
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    enabled_at timestamp with time zone
);

-- User Activity Log Table
CREATE TABLE IF NOT EXISTS public.user_activity_log (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    activity_type text NOT NULL,
    activity_data jsonb,
    ip_address inet,
    user_agent text,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Platform Access Table (Extended permissions)
CREATE TABLE IF NOT EXISTS public.user_platform_access (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    platform text NOT NULL,
    enabled boolean DEFAULT true,
    access_data jsonb,
    granted_by uuid REFERENCES public.users(id),
    granted_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    UNIQUE(user_id, platform)
);

-- User Extended Profile Table
CREATE TABLE IF NOT EXISTS public.user_extended_profiles (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    date_of_birth date,
    gender text CHECK (gender IN ('male', 'female', 'other')),
    bio text,
    social_links jsonb,
    emergency_contact jsonb,
    identity_verification jsonb,
    verification_level text DEFAULT 'basic' CHECK (verification_level IN ('basic', 'intermediate', 'advanced')),
    profile_completion integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- ===================================================
-- INDEXES FOR PERFORMANCE
-- ===================================================

-- User Sessions Indexes
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_session_id ON public.user_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON public.user_sessions(expires_at);

-- Login Attempts Indexes
CREATE INDEX IF NOT EXISTS idx_login_attempts_user_id ON public.login_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON public.login_attempts(email);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_address ON public.login_attempts(ip_address);
CREATE INDEX IF NOT EXISTS idx_login_attempts_created_at ON public.login_attempts(created_at);

-- Password Reset Tokens Indexes
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON public.password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token ON public.password_reset_tokens(token);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON public.password_reset_tokens(expires_at);

-- Email Verification Indexes
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id ON public.email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_token ON public.email_verification_tokens(token);

-- Phone Verification Indexes
CREATE INDEX IF NOT EXISTS idx_phone_verification_codes_user_id ON public.phone_verification_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_phone_verification_codes_phone ON public.phone_verification_codes(phone);

-- 2FA Indexes
CREATE INDEX IF NOT EXISTS idx_two_factor_secrets_user_id ON public.two_factor_secrets(user_id);

-- Activity Log Indexes
CREATE INDEX IF NOT EXISTS idx_user_activity_log_user_id ON public.user_activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_user_activity_log_activity_type ON public.user_activity_log(activity_type);
CREATE INDEX IF NOT EXISTS idx_user_activity_log_created_at ON public.user_activity_log(created_at);

-- Platform Access Indexes
CREATE INDEX IF NOT EXISTS idx_user_platform_access_user_id ON public.user_platform_access(user_id);
CREATE INDEX IF NOT EXISTS idx_user_platform_access_platform ON public.user_platform_access(platform);

-- Extended Profile Indexes
CREATE INDEX IF NOT EXISTS idx_user_extended_profiles_user_id ON public.user_extended_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_extended_profiles_verification_level ON public.user_extended_profiles(verification_level);

-- ===================================================
-- FUNCTIONS AND TRIGGERS
-- ===================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers for updated_at columns (if they don't exist)
DROP TRIGGER IF EXISTS update_user_sessions_updated_at ON public.user_sessions;
DROP TRIGGER IF EXISTS update_user_platform_access_updated_at ON public.user_platform_access;
DROP TRIGGER IF EXISTS update_user_extended_profiles_updated_at ON public.user_extended_profiles;

-- User platform access updated_at trigger
CREATE TRIGGER update_user_platform_access_updated_at
    BEFORE UPDATE ON public.user_platform_access
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Extended profiles updated_at trigger
CREATE TRIGGER update_user_extended_profiles_updated_at
    BEFORE UPDATE ON public.user_extended_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Function to clean up expired tokens and sessions
CREATE OR REPLACE FUNCTION cleanup_expired_tokens()
RETURNS void AS $$
BEGIN
    -- Clean up expired sessions
    DELETE FROM public.user_sessions WHERE expires_at < NOW();
    
    -- Clean up expired password reset tokens
    DELETE FROM public.password_reset_tokens WHERE expires_at < NOW();
    
    -- Clean up expired email verification tokens
    DELETE FROM public.email_verification_tokens WHERE expires_at < NOW();
    
    -- Clean up expired phone verification codes
    DELETE FROM public.phone_verification_codes WHERE expires_at < NOW();
    
    -- Clean up old login attempts (older than 30 days)
    DELETE FROM public.login_attempts WHERE created_at < NOW() - INTERVAL '30 days';
    
    -- Clean up old activity logs (older than 90 days)
    DELETE FROM public.user_activity_log WHERE created_at < NOW() - INTERVAL '90 days';
END;
$$ LANGUAGE plpgsql;

-- Function to get user with email from auth.users
CREATE OR REPLACE FUNCTION get_user_with_email(user_uuid uuid)
RETURNS TABLE(
    id uuid,
    email text,
    full_name text,
    username text,
    avatar_url text,
    phone text,
    address jsonb,
    preferences jsonb,
    membership_tier text,
    role text,
    loyalty_points integer,
    email_verified boolean,
    phone_verified boolean,
    created_at timestamptz,
    updated_at timestamptz
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        u.id,
        au.email::text,
        u.full_name,
        u.username,
        u.avatar_url,
        u.phone,
        u.address,
        u.preferences,
        u.membership_tier,
        u.role,
        u.loyalty_points,
        u.email_verified,
        u.phone_verified,
        u.created_at,
        u.updated_at
    FROM public.users u
    LEFT JOIN auth.users au ON u.id = au.id
    WHERE u.id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to search users by email
CREATE OR REPLACE FUNCTION find_user_by_email(user_email text)
RETURNS TABLE(
    id uuid,
    email text,
    full_name text,
    username text,
    avatar_url text,
    phone text,
    address jsonb,
    preferences jsonb,
    membership_tier text,
    role text,
    loyalty_points integer,
    email_verified boolean,
    phone_verified boolean,
    created_at timestamptz,
    updated_at timestamptz
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        u.id,
        au.email::text,
        u.full_name,
        u.username,
        u.avatar_url,
        u.phone,
        u.address,
        u.preferences,
        u.membership_tier,
        u.role,
        u.loyalty_points,
        u.email_verified,
        u.phone_verified,
        u.created_at,
        u.updated_at
    FROM public.users u
    LEFT JOIN auth.users au ON u.id = au.id
    WHERE LOWER(au.email) = LOWER(user_email);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ===================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ===================================================

-- Enable RLS on extended tables
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_verification_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phone_verification_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.two_factor_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_platform_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_extended_profiles ENABLE ROW LEVEL SECURITY;

-- Policies for user_sessions
CREATE POLICY "Users can view their own sessions" ON public.user_sessions
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own sessions" ON public.user_sessions
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own sessions" ON public.user_sessions
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own sessions" ON public.user_sessions
    FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all sessions" ON public.user_sessions
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for login_attempts
CREATE POLICY "Users can view their own login attempts" ON public.login_attempts
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all login attempts" ON public.login_attempts
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for password_reset_tokens
CREATE POLICY "Service role can manage password reset tokens" ON public.password_reset_tokens
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for email_verification_tokens
CREATE POLICY "Service role can manage email verification tokens" ON public.email_verification_tokens
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for phone_verification_codes
CREATE POLICY "Users can view their own phone verification codes" ON public.phone_verification_codes
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage phone verification codes" ON public.phone_verification_codes
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for two_factor_secrets
CREATE POLICY "Users can manage their own 2FA secrets" ON public.two_factor_secrets
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all 2FA secrets" ON public.two_factor_secrets
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for user_activity_log
CREATE POLICY "Users can view their own activity log" ON public.user_activity_log
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all activity logs" ON public.user_activity_log
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for user_platform_access
CREATE POLICY "Users can view their own platform access" ON public.user_platform_access
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own platform access" ON public.user_platform_access
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all platform access" ON public.user_platform_access
    FOR ALL USING (current_setting('role') = 'service_role');

-- Policies for user_extended_profiles
CREATE POLICY "Users can manage their own extended profile" ON public.user_extended_profiles
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all extended profiles" ON public.user_extended_profiles
    FOR ALL USING (current_setting('role') = 'service_role');

-- ===================================================
-- INITIAL DATA AND SETUP
-- ===================================================

-- Create default platform access entries for existing users
INSERT INTO public.user_platform_access (user_id, platform, enabled, access_data)
SELECT DISTINCT 
    u.id,
    unnest(ARRAY['ecommerce', 'travel', 'crypto_hub', 'real_estate', 'services', 'social', 'jobs', 'sports_live', 'media']) as platform,
    true,
    jsonb_build_object(
        'granted_at', now(),
        'default_access', true
    )
FROM public.users u
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_platform_access upa 
    WHERE upa.user_id = u.id
)
ON CONFLICT (user_id, platform) DO NOTHING;

-- ===================================================
-- CLEANUP AND MAINTENANCE
-- ===================================================

-- Schedule cleanup function (you'll need to set this up as a cron job or scheduled function)
-- SELECT cron.schedule('cleanup-expired-tokens', '0 2 * * *', 'SELECT cleanup_expired_tokens();');

COMMENT ON SCHEMA public IS 'Mukulah Universal Platform - User Service Extended Schema';
COMMENT ON TABLE public.user_sessions IS 'JWT session management for User Service';
COMMENT ON TABLE public.login_attempts IS 'Security tracking for login attempts';
COMMENT ON TABLE public.password_reset_tokens IS 'Password reset token management';
COMMENT ON TABLE public.email_verification_tokens IS 'Email verification token management';
COMMENT ON TABLE public.phone_verification_codes IS 'Phone verification code management';
COMMENT ON TABLE public.two_factor_secrets IS 'Two-factor authentication secrets';
COMMENT ON TABLE public.user_activity_log IS 'User activity tracking and audit log';
COMMENT ON TABLE public.user_platform_access IS 'Extended platform access permissions';
COMMENT ON TABLE public.user_extended_profiles IS 'Extended user profile data';