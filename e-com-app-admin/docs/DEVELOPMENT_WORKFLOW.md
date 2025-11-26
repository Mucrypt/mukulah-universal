# 🔄 Development & Deployment Workflow

Complete guide for developing features and deploying updates to your live Vercel application.

## 📋 Table of Contents
1. [Development Workflow](#development-workflow)
2. [Deployment Methods](#deployment-methods)
3. [Vercel Commands Reference](#vercel-commands-reference)
4. [Branch Management](#branch-management)
5. [Testing & Validation](#testing--validation)
6. [Troubleshooting](#troubleshooting)

---

## 🛠 Development Workflow

### Step-by-Step Process for Adding New Features

#### 1. **Local Development**
```bash
# Start development server
npm run dev

# Your local app runs at: http://localhost:3000
```

#### 2. **Feature Development**
- Make your changes/add new features
- Test thoroughly on localhost
- Fix any bugs or issues locally

#### 3. **Pre-Deployment Checks**
```bash
# Check for TypeScript errors
npx tsc --noEmit

# Run linting
npm run lint

# Test production build locally
npm run build
npm start
```

#### 4. **Commit Your Changes**
```bash
# Check what files changed
git status

# Add all changes
git add .

# Commit with descriptive message
git commit -m "feat: Add new user management dashboard"

# Push to GitHub (optional but recommended)
git push origin main
```

#### 5. **Deploy to Live App**
Choose one of the deployment methods below.

---

## 🚀 Deployment Methods

### Method 1: Automated Script (Recommended)
```bash
# Use the automated deployment script
./scripts/vercel-deploy.sh
```

**What this script does:**
- ✅ Checks git status and commits changes
- ✅ Validates TypeScript
- ✅ Builds locally to catch errors
- ✅ Pushes to GitHub
- ✅ Deploys to Vercel production
- ✅ Provides deployment feedback

### Method 2: Quick Deploy
```bash
# Quick one-liner for small changes
git add . && git commit -m "Quick update" && vercel --prod
```

### Method 3: Manual Step-by-Step
```bash
# 1. Stage changes
git add .

# 2. Commit changes
git commit -m "feat: Describe your new feature"

# 3. Push to GitHub (optional)
git push origin main

# 4. Deploy to Vercel
vercel --prod
```

### Method 4: Preview Deploy (Testing)
```bash
# Deploy to preview URL for testing
vercel

# This creates a temporary URL for testing before production
```

---

## 📚 Vercel Commands Reference

### Core Deployment Commands

#### **Production Deployment**
```bash
# Deploy to production (live app)
vercel --prod

# Deploy with debug information
vercel --prod --debug

# Deploy with custom domain
vercel --prod --domain your-domain.com
```

#### **Preview Deployment**
```bash
# Deploy to preview (staging/testing)
vercel

# Deploy specific branch to preview
vercel --target preview

# Deploy with custom name
vercel --name my-feature-test
```

#### **Project Management**
```bash
# Initialize project (first time only)
vercel

# Link to existing project
vercel link

# View project information
vercel inspect

# List all deployments
vercel ls

# Remove a deployment
vercel rm [deployment-url]
```

### Environment Variables

#### **Manage Environment Variables**
```bash
# List all environment variables
vercel env ls

# Add new environment variable
vercel env add VARIABLE_NAME production
# Then enter the value when prompted

# Add to specific environment
vercel env add API_KEY preview
vercel env add API_KEY development

# Remove environment variable
vercel env rm VARIABLE_NAME production

# Pull environment variables to local file
vercel env pull .env.local
```

### Monitoring & Debugging

#### **View Logs**
```bash
# View latest deployment logs
vercel logs

# Follow logs in real-time
vercel logs --follow

# View logs for specific deployment
vercel logs [deployment-url]

# View logs from last hour
vercel logs --since 1h

# View function-specific logs
vercel logs --function api/your-function
```

#### **Deployment Status**
```bash
# List all deployments
vercel ls

# Check deployment details
vercel inspect [deployment-url]

# Open deployed application
vercel open

# Check build status
vercel builds
```

### Domain Management

#### **Custom Domains**
```bash
# Add custom domain
vercel domains add example.com

# List all domains
vercel domains ls

# Remove domain
vercel domains rm example.com

# Transfer domain
vercel domains transfer example.com
```

#### **SSL Certificates**
```bash
# List SSL certificates
vercel certs ls

# Issue new certificate
vercel certs issue example.com

# Remove certificate
vercel certs rm example.com
```

### Team & Collaboration

#### **Team Management**
```bash
# List teams
vercel teams ls

# Switch team
vercel teams switch team-name

# Create new team
vercel teams create
```

---

## 🌿 Branch Management

### Working with Feature Branches

#### **Development on Feature Branches**
```bash
# Create new feature branch
git checkout -b feature/user-dashboard

# Work on your feature...
# Make changes, test locally

# Commit changes
git add .
git commit -m "feat: Add user dashboard with analytics"

# Push feature branch
git push origin feature/user-dashboard

# Deploy feature branch to preview
vercel --target preview
```

#### **Merge to Production**
```bash
# Switch to main branch
git checkout main

# Pull latest changes
git pull origin main

# Merge feature branch
git merge feature/user-dashboard

# Deploy to production
vercel --prod

# Clean up feature branch (optional)
git branch -d feature/user-dashboard
git push origin --delete feature/user-dashboard
```

### Automatic Deployments

Vercel can automatically deploy when you push to GitHub:

#### **Setup Auto-Deploy**
1. Connect your GitHub repository to Vercel
2. Every push to `main` automatically deploys to production
3. Every push to other branches creates preview deployments

#### **Control Auto-Deploy**
```bash
# Disable auto-deploy for a branch
git push origin feature-branch --no-verify

# Skip deployment with commit message
git commit -m "docs: Update README [skip ci]"
```

---

## 🧪 Testing & Validation

### Pre-Deployment Testing

#### **Local Testing Checklist**
```bash
# 1. Development server test
npm run dev
# Test all features at http://localhost:3000

# 2. Production build test
npm run build
npm start
# Test production build locally

# 3. TypeScript validation
npx tsc --noEmit

# 4. Linting check
npm run lint

# 5. Test coverage (if you have tests)
npm test
```

#### **Preview Deployment Testing**
```bash
# Deploy to preview for testing
vercel

# Test the preview URL before going to production
# Preview URL will be displayed in terminal
```

### Post-Deployment Validation

#### **Production Testing**
```bash
# Open your live app
vercel open

# Monitor real-time logs
vercel logs --follow

# Check health endpoints
curl https://your-app.vercel.app/api/health
```

#### **Performance Monitoring**
```bash
# Check deployment metrics
vercel inspect

# View analytics (if enabled)
# Go to Vercel dashboard → Analytics
```

---

## 🚨 Troubleshooting

### Common Issues & Solutions

#### **Build Failures**
```bash
# Check build logs
vercel logs

# Test build locally first
npm run build

# Debug with verbose output
vercel --prod --debug

# Check TypeScript errors
npx tsc --noEmit
```

#### **Environment Variable Issues**
```bash
# Verify environment variables
vercel env ls

# Pull variables locally for testing
vercel env pull .env.local

# Check variable values (be careful with secrets)
vercel env get VARIABLE_NAME production
```

#### **Deployment Rollback**
```bash
# List previous deployments
vercel ls

# Promote previous deployment
vercel promote [previous-deployment-url]

# Or redeploy from specific commit
git checkout [previous-commit-hash]
vercel --prod
git checkout main
```

#### **Function Timeout Issues**
```bash
# Check function logs
vercel logs --function api/your-function

# Increase timeout in vercel.json
{
  "functions": {
    "app/api/**/*": {
      "maxDuration": 30
    }
  }
}
```

### Debug Commands

#### **Verbose Debugging**
```bash
# Debug deployment process
vercel --prod --debug

# Debug with maximum verbosity
DEBUG=* vercel --prod

# Check system status
vercel status
```

---

## 🎯 Development Best Practices

### 1. **Regular Deployment Schedule**
```bash
# Daily development workflow
npm run dev          # Start development
# ... make changes ...
git add .
git commit -m "feat: New feature description"
vercel --prod        # Deploy to production
```

### 2. **Feature Branch Workflow**
```bash
# For larger features
git checkout -b feature/new-dashboard
# ... develop feature ...
vercel                # Test on preview
git checkout main
git merge feature/new-dashboard
vercel --prod         # Deploy to production
```

### 3. **Environment-Specific Deployments**
```bash
# Development
vercel --target development

# Staging/Preview
vercel --target preview

# Production
vercel --prod
```

### 4. **Monitoring Workflow**
```bash
# After each deployment
vercel logs --follow   # Monitor for errors
vercel open           # Test live app
vercel inspect        # Check deployment details
```

---

## ⚡ Quick Reference

### Daily Development Commands
```bash
# Start development
npm run dev

# Quick deploy
git add . && git commit -m "Update" && vercel --prod

# Monitor deployment
vercel logs --follow

# Open live app
vercel open
```

### Emergency Commands
```bash
# Rollback to previous deployment
vercel promote [previous-deployment-url]

# View critical errors
vercel logs --since 1h

# Check system status
vercel status
```

---

## 📞 Support Resources

- **Vercel Documentation**: https://vercel.com/docs
- **Vercel CLI Reference**: https://vercel.com/docs/cli
- **Next.js Deployment**: https://nextjs.org/docs/deployment
- **Vercel Community**: https://github.com/vercel/vercel/discussions

---

*Last updated: November 5, 2025*
*Your Live App: https://mukulah-admin-k1hk0hkc4-mukulahs-projects.vercel.app*