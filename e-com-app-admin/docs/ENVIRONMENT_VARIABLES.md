# 🔐 Environment Variables Reference

## Quick Setup for Vercel Dashboard

Copy these environment variables to your Vercel project settings:

### 🌐 Core Application Variables
```bash
#NEXT_PUBLIC_SUPABASE_URL=https://fanfpoarmlkrwugzbrhl.supabase.co
#NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhbmZwb2FybWxrcnd1Z3picmhsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ4MzY0NTcsImV4cCI6MjA3MDQxMjQ1N30.6LUMc2QcIHDTJ7cc2LnbzNj6JB9jp6YewuBAp2WWKW0
#NEXT_PUBLIC_SITE_URL=https://mukulah-admin-26oyx4b2f-mukulahs-projects.vercel.app
```

### 🖼️ Cloudinary (Image Management)
```bash
#CLOUDINARY_CLOUD_NAME=due7exd2c
#CLOUDINARY_API_KEY=636519889352319
#CLOUDINARY_API_SECRET=2XPJ4RjAXei9dgxXaK8apB7JRLk
#CLOUDINARY_UPLOAD_PRESET=product-images
#NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=due7exd2c
#NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=product-images
```

### 🤖 AI Integration
```bash

AI_MODEL=gpt-4-turbo-preview
```

### ⚙️ Production Settings
```bash
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
```

## 📝 How to Add to Vercel

1. Go to: https://vercel.com/mukulahs-projects/mukulah-admin
2. Click: Settings → Environment Variables
3. For each variable above:
   - Click "Add New"
   - Enter Name and Value
   - Select: Production, Preview, Development
   - Click "Save"

## ⚠️ Important Notes

- `NEXT_PUBLIC_*` variables are visible in the browser
- Never add `NEXT_PUBLIC_` to API secrets
- Update `NEXT_PUBLIC_SITE_URL` to your actual domain
- Redeploy after adding environment variables

## 🚀 Quick Deploy Command

```bash
# Make script executable
chmod +x scripts/vercel-deploy.sh

# Run deployment
./scripts/vercel-deploy.sh
```