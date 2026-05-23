#!/bin/bash

# Frontend deployment script for AWS
# Prerequisites: AWS credentials configured, npm packages installed

set -e

echo "🔨 Building frontend..."
npm run build

echo "📦 Packaging CDK..."
cd ../infra
npm run build

echo "🚀 Deploying frontend to S3 + CloudFront..."
npm run deploy -- FrontendStack

echo "✅ Frontend deployment complete!"
echo "Check CloudFront URL in stack outputs above."
