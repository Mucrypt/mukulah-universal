#!/bin/bash

# Vercel Deployment Script for E-Commerce Admin Panel
#
# DESCRIPTION:
#   Automated deployment script that handles the complete deployment workflow
#   for an e-commerce admin panel to Vercel. Includes pre-deployment checks,
#   build verification, and optional GitHub integration.
#
# USAGE:
#   ./scripts/vercel-deploy.sh
#
# FEATURES:
#   - Branch validation (warns if not on main branch)
#   - Vercel CLI installation check and auto-install
#   - Git status checking with optional commit functionality
#   - TypeScript type checking
#   - Local build verification before deployment
#   - Optional GitHub push integration
#   - Production deployment to Vercel
#   - Colored output for better readability
#   - Comprehensive error handling
#
# PREREQUISITES:
#   - Git repository initialized
#   - Node.js and npm installed
#   - Vercel account and project configured
#   - TypeScript configuration (optional)
#
# ENVIRONMENT:
#   - Designed for Unix-like systems (Linux/macOS)
#   - Requires bash shell
#   - Internet connection for Vercel deployment
#
# EXIT CODES:
#   0 - Successful deployment
#   1 - Deployment failed or user cancelled
#
# NOTES:
#   - Script will prompt for user confirmation at various steps
#   - Automatically handles uncommitted changes with user input
#   - Performs local build to catch errors before deployment
#   - Provides helpful next steps and commands after successful deployment

# 🚀 Vercel Deployment Script for E-Commerce Admin Panel
# Usage: ./scripts/vercel-deploy.sh

set -e  # Exit on any error

echo "🚀 Starting Vercel deployment process for E-Commerce Admin Panel..."
echo "================================================"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Check if we're on the main branch
BRANCH=$(git branch --show-current)
if [ "$BRANCH" != "main" ]; then
    echo -e "${YELLOW}⚠️  Warning: Not on main branch. Current branch: $BRANCH${NC}"
    read -p "Continue? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${RED}❌ Deployment cancelled${NC}"
        exit 1
    fi
fi

# Check if Vercel CLI is installed
if ! command -v vercel &> /dev/null; then
    echo -e "${RED}❌ Vercel CLI not found. Installing...${NC}"
    npm install -g vercel
fi

# Check for uncommitted changes
if [[ -n $(git status -s) ]]; then
    echo -e "${YELLOW}📝 Found uncommitted changes...${NC}"
    git status -s
    echo
    read -p "Commit these changes? (y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        git add .
        echo "Enter commit message:"
        read commit_message
        if [ -z "$commit_message" ]; then
            commit_message="chore: Deploy updates $(date)"
        fi
        git commit -m "$commit_message"
        echo -e "${GREEN}✅ Changes committed${NC}"
    else
        echo -e "${YELLOW}⚠️  Proceeding with uncommitted changes${NC}"
    fi
fi

# Run type checking
echo -e "${BLUE}🔍 Checking TypeScript...${NC}"
if command -v tsc &> /dev/null; then
    npx tsc --noEmit
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✅ TypeScript check passed${NC}"
    else
        echo -e "${YELLOW}⚠️  TypeScript warnings found but continuing...${NC}"
    fi
fi

# Run build locally to catch errors early
echo -e "${BLUE}🔧 Building locally to catch errors...${NC}"
npm run build

if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Local build failed. Fix errors before deploying.${NC}"
    echo -e "${YELLOW}💡 Check the build output above for specific errors${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Local build successful${NC}"

# Push to GitHub (optional)
echo
read -p "Push to GitHub? (Y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Nn]$ ]]; then
    echo -e "${BLUE}📤 Pushing to GitHub...${NC}"
    git push origin main
    echo -e "${GREEN}✅ Pushed to GitHub${NC}"
fi

# Deploy to Vercel
echo
echo -e "${BLUE}🚀 Deploying to Vercel production...${NC}"
echo "This may take a few minutes..."

# Deploy with production flag
vercel --prod

if [ $? -eq 0 ]; then
    echo
    echo -e "${GREEN}🎉 Deployment successful!${NC}"
    echo -e "${GREEN}🌍 Your app is live!${NC}"
    echo
    echo "Next steps:"
    echo -e "1. ${BLUE}Configure environment variables in Vercel dashboard${NC}"
    echo -e "2. ${BLUE}Test your application functionality${NC}"
    echo -e "3. ${BLUE}Monitor deployment logs for any issues${NC}"
    echo
    echo "Useful commands:"
    echo -e "${YELLOW}vercel logs${NC}     - View deployment logs"
    echo -e "${YELLOW}vercel open${NC}     - Open deployed application"
    echo -e "${YELLOW}vercel env ls${NC}   - List environment variables"
else
    echo -e "${RED}❌ Deployment failed!${NC}"
    echo -e "${YELLOW}💡 Check the output above for error details${NC}"
    echo -e "${YELLOW}💡 You can also run 'vercel logs' to see more details${NC}"
    exit 1
fi

echo "================================================"
echo -e "${GREEN}🚀 Deployment process complete!${NC}"