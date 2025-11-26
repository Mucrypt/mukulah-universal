# 🎯 Daily Development Quick Reference

## ⚡ Adding New Features - Step by Step

### 1. **Start Development**
```bash
npm run dev
# Your app runs at: http://localhost:3000
```

### 2. **Make Your Changes**
- Add new features
- Fix bugs
- Update components
- Test everything locally

### 3. **Deploy to Live App**
```bash
# Option 1: Automated (Recommended)
./scripts/vercel-deploy.sh

# Option 2: Quick Manual
git add . && git commit -m "feat: Describe your changes" && vercel --prod
```

### 4. **Verify Deployment**
```bash
# Monitor logs
vercel logs --follow

# Open live app
vercel open
```

---

## 🔄 Daily Commands

### Most Used Commands
```bash
# Start development
npm run dev

# Quick deploy
./scripts/vercel-deploy.sh

# Check live app
vercel open

# Monitor for issues
vercel logs
```

### Git Workflow
```bash
# Check status
git status

# Add changes
git add .

# Commit with message
git commit -m "feat: Add user dashboard"

# Push to GitHub (optional)
git push origin main
```

---

## 🚨 Quick Fixes

### If Build Fails
```bash
# Test build locally first
npm run build

# Check TypeScript errors
npx tsc --noEmit

# Fix and redeploy
./scripts/vercel-deploy.sh
```

### If App Breaks
```bash
# View error logs
vercel logs

# Rollback to previous version
vercel ls  # Find previous deployment
vercel promote [previous-deployment-url]
```

---

## 📱 Your App URLs

- **Live App**: https://mukulah-admin-k1hk0hkc4-mukulahs-projects.vercel.app
- **Vercel Dashboard**: https://vercel.com/mukulahs-projects/mukulah-admin

---

**💡 Need more details?** Check `docs/DEVELOPMENT_WORKFLOW.md` for comprehensive instructions!