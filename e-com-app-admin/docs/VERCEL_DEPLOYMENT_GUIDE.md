# 🚀 Vercel Deployment Guide - E-Commerce Admin Panel

Complete guide for deploying your Next.js e-commerce admin application to Vercel using VS Code.

## 📋 Table of Contents
1. [Environment Variables Setup](#environment-variables-setup)
2. [VS Code Deployment Process](#vs-code-deployment-process)
3. [Command Reference](#command-reference)
4. [Development Workflow](#development-workflow)
5. [Troubleshooting](#troubleshooting)
6. [Post-Deployment Steps](#post-deployment-steps)

> 💡 **For ongoing development**: See [DEVELOPMENT_WORKFLOW.md](./DEVELOPMENT_WORKFLOW.md) for detailed instructions on adding features and updating your live app.

## 🔄 Development Workflow

For detailed instructions on adding new features and updating your live app, see: **[DEVELOPMENT_WORKFLOW.md](./DEVELOPMENT_WORKFLOW.md)**

### Quick Update Process
```bash
# 1. Make your changes locally
npm run dev  # Test on localhost:3000

# 2. Deploy to live app
./scripts/vercel-deploy.sh

# 3. Monitor deployment
vercel logs --follow
```

---

## 🔐 Environment Variables Setup

### Required Environment Variables

Based on your current configuration, you need to add these variables to your Vercel project:

#### **Core Application Variables**
```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://fanfpoarmlkrwugzbrhl.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhbmZwb2FybWxrcnd1Z3picmhsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ4MzY0NTcsImV4cCI6MjA3MDQxMjQ1N30.6LUMc2QcIHDTJ7cc2LnbzNj6JB9jp6YewuBAp2WWKW0

# Site Configuration
NEXT_PUBLIC_SITE_URL=https://mukulah-admin-26oyx4b2f-mukulahs-projects.vercel.app
```

#### **Cloudinary Configuration (Image Management)**
```bash
# Cloudinary for image uploads
CLOUDINARY_CLOUD_NAME=due7exd2c
CLOUDINARY_API_KEY=636519889352319
CLOUDINARY_API_SECRET=2XPJ4RjAXei9dgxXaK8apB7JRLk
CLOUDINARY_UPLOAD_PRESET=product-images

# Public Cloudinary variables
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=due7exd2c
NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=product-images
```

#### **AI Integration (Optional)**
```bash


#### **Production Environment**
```bash
# Node.js configuration
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
```

### 🌐 Adding Environment Variables to Vercel

#### Method 1: Via Vercel Dashboard (Recommended)

1. **Open Vercel Dashboard**
   ```
   https://vercel.com/mukulahs-projects/mukulah-admin
   ```

2. **Navigate to Settings**
   - Click on your project → Settings → Environment Variables

3. **Add Each Variable**
   - Click "Add New"
   - Enter variable name (e.g., `NEXT_PUBLIC_SUPABASE_URL`)
   - Enter variable value
   - Select environments: Production, Preview, Development
   - Click "Save"

4. **Important Notes**
   - Variables starting with `NEXT_PUBLIC_` are exposed to the browser
   - Sensitive keys (API secrets) should NOT start with `NEXT_PUBLIC_`
   - Update `NEXT_PUBLIC_SITE_URL` to your actual Vercel domain (https://mukulah-admin-26oyx4b2f-mukulahs-projects.vercel.app)

#### Method 2: Via Vercel CLI
```bash
# Add environment variable via CLI
vercel env add NEXT_PUBLIC_SUPABASE_URL production
# Enter the value when prompted

# List all environment variables
vercel env ls

# Remove an environment variable
vercel env rm VARIABLE_NAME production
```

---

## 💻 VS Code Deployment Process

### Prerequisites Setup

1. **Install Vercel CLI** (if not already installed)
   ```bash
   npm install -g vercel
   ```

2. **Login to Vercel** (if not already logged in)
   ```bash
   vercel login
   ```

3. **Initialize Project** (first time only)
   ```bash
   vercel
   ```

### 🔄 Complete Deployment Workflow from VS Code

#### Step 1: Prepare Your Code
```bash
# 1. Check git status
git status

# 2. Add all changes
git add .

# 3. Commit changes with descriptive message
git commit -m "feat: Add new admin features and fix TypeScript issues"

# 4. Push to GitHub (optional but recommended)
git push origin main
```

#### Step 2: Deploy to Vercel
```bash
# Deploy to production
vercel --prod

# Or deploy to preview (staging)
vercel

# Deploy with custom domain
vercel --prod --domain your-custom-domain.com
```

#### Step 3: Monitor Deployment
```bash
# Check deployment status
vercel ls

# View logs of latest deployment
vercel logs

# Open deployed application
vercel open
```

---

## 📚 Command Reference

### Essential Vercel Commands

#### **Project Management**
```bash
# Initialize new project
vercel

# Link to existing project
vercel link

# View project information
vercel inspect

# List all deployments
vercel ls

# Remove deployment
vercel rm [deployment-url]
```

#### **Deployment Commands**
```bash
# Deploy to preview (staging)
vercel

# Deploy to production
vercel --prod

# Deploy with build logs
vercel --prod --debug

# Deploy specific directory
vercel --prod ./dist

# Deploy with custom name
vercel --prod --name my-app
```

#### **Environment Variables**
```bash
# Add environment variable
vercel env add [name] [environment]

# List environment variables
vercel env ls

# Remove environment variable
vercel env rm [name] [environment]

# Pull environment variables to local .env file
vercel env pull .env.local
```

#### **Domain Management**
```bash
# Add custom domain
vercel domains add example.com

# List domains
vercel domains ls

# Remove domain
vercel domains rm example.com
```

#### **Logs and Debugging**
```bash
# View function logs
vercel logs [deployment-url]

# Real-time logs
vercel logs --follow

# View build logs
vercel logs --since 1h
```

### Git Commands for Deployment

```bash
# Check current status
git status

# Stage all changes
git add .

# Stage specific files
git add src/components/NewComponent.tsx

# Commit with message
git commit -m "feat: Add user authentication system"

# Push to repository
git push origin main

# Create new branch for feature
git checkout -b feature/new-admin-panel
git push -u origin feature/new-admin-panel

# Merge and deploy
git checkout main
git merge feature/new-admin-panel
git push origin main
vercel --prod
```

---

## 🛠 Troubleshooting

### Common Issues and Solutions

#### **1. Build Failures**
```bash
# Check build locally first
npm run build

# Deploy with debug information
vercel --prod --debug

# Check TypeScript errors
npm run type-check

# Fix linting issues
npm run lint --fix
```

#### **2. Environment Variable Issues**
```bash
# Pull current environment variables
vercel env pull .env.vercel

# Verify variables are set
vercel env ls

# Test with specific environment
vercel env pull .env.production --environment=production
```

#### **3. Domain/SSL Issues**
```bash
# Check domain configuration
vercel domains ls

# Check SSL certificate
vercel certs ls

# Force SSL certificate renewal
vercel certs issue example.com
```

#### **4. Function Timeout Issues**
```bash
# Check function logs
vercel logs --function api/your-function

# Increase timeout (in vercel.json)
{
  "functions": {
    "app/api/**/*": {
      "maxDuration": 30
    }
  }
}
```

### Build Configuration Fixes

If you encounter build issues, check `next.config.ts`:

```typescript
const nextConfig: NextConfig = {
  // For Vercel deployment issues
  // output: 'standalone', // Comment out if causing issues
  
  typescript: {
    ignoreBuildErrors: true, // Only for deployment fixes
  },
  
  eslint: {
    ignoreDuringBuilds: true, // Only for deployment fixes
  },
}
```

---

## 📈 Post-Deployment Steps

### 1. Verify Deployment
```bash
# Open deployed application
vercel open

# Check specific URL
curl -I https://your-app.vercel.app

# Run basic tests
npm run test
```

### 2. Monitor Performance
- **Vercel Analytics**: Enable in project settings
- **Function Logs**: Monitor API endpoints
- **Core Web Vitals**: Check performance metrics

### 3. Set Up Custom Domain (Optional)
```bash
# Add custom domain
vercel domains add yourdomain.com

# Configure DNS records (as provided by Vercel)
# A record: @ → 76.76.19.61
# CNAME record: www → cname.vercel-dns.com
```

### 4. Configure Redirects (if needed)
Create `vercel.json` in project root:
```json
{
  "redirects": [
    {
      "source": "/admin",
      "destination": "/superadmin",
      "permanent": true
    }
  ]
}
```

---

## 🔄 Quick Deployment Checklist

- [ ] Code changes committed to git
- [ ] Environment variables added to Vercel
- [ ] Build passes locally (`npm run build`)
- [ ] No TypeScript errors
- [ ] Run `vercel --prod`
- [ ] Verify deployment URL
- [ ] Test critical functionality
- [ ] Monitor for errors in first 24 hours

---

## 🚀 One-Command Deployment Script

Create this script in `scripts/deploy.sh`:

```bash
#!/bin/bash
echo "🚀 Starting deployment process..."

# Check if we're on the main branch
BRANCH=$(git branch --show-current)
if [ "$BRANCH" != "main" ]; then
    echo "⚠️  Warning: Not on main branch. Current branch: $BRANCH"
    read -p "Continue? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Run build locally to catch errors early
echo "🔧 Building locally..."
npm run build

if [ $? -ne 0 ]; then
    echo "❌ Local build failed. Fix errors before deploying."
    exit 1
fi

# Commit any pending changes
if [[ -n $(git status -s) ]]; then
    echo "📝 Committing changes..."
    git add .
    echo "Enter commit message:"
    read commit_message
    git commit -m "$commit_message"
fi

# Push to GitHub
echo "📤 Pushing to GitHub..."
git push origin main

# Deploy to Vercel
echo "🚀 Deploying to Vercel..."
vercel --prod

echo "✅ Deployment complete!"
echo "🌍 Your app is live at: https://mukulah-admin-26oyx4b2f-mukulahs-projects.vercel.app"
```

Make it executable:
```bash
chmod +x scripts/deploy.sh
./scripts/deploy.sh
```

---

## 📞 Support Resources

- **Vercel Documentation**: https://vercel.com/docs
- **Next.js Deployment Guide**: https://nextjs.org/docs/deployment
- **Vercel CLI Reference**: https://vercel.com/docs/cli
- **Environment Variables Guide**: https://vercel.com/docs/environment-variables

---

*Last updated: November 5, 2025*
*Version: 1.0.0*