pipeline {
  agent any

  environment {
    CI = 'true'
  }

  stages {
    stage('Checkout & Install') {
      steps {
        sh 'npm ci --include=dev || npm install --include=dev'
      }
    }

    stage('Lint & Typecheck') {
      steps {
        sh 'npm run lint'
        sh 'npm run typecheck'
      }
    }

    stage('Test') {
      steps {
        sh 'npm test'
      }
    }

    stage('Prisma Generate & Migrate') {
      when {
        branch 'main'
      }
      steps {
        withCredentials([string(credentialsId: 'DATABASE_URL', variable: 'DATABASE_URL')]) {
          sh 'npx prisma generate'
          sh 'npx prisma migrate deploy'
        }
      }
    }

    stage('Build') {
      steps {
        withCredentials([
          string(credentialsId: 'DATABASE_URL', variable: 'DATABASE_URL'),
          string(credentialsId: 'JWT_SECRET', variable: 'JWT_SECRET')
        ]) {
          sh 'npm run build'
        }
      }
    }

    stage('Deploy to Vercel') {
      when {
        branch 'main'
      }
      steps {
        withCredentials([
          string(credentialsId: 'VERCEL_TOKEN', variable: 'VERCEL_TOKEN'),
          string(credentialsId: 'VERCEL_ORG_ID', variable: 'VERCEL_ORG_ID'),
          string(credentialsId: 'VERCEL_PROJECT_ID', variable: 'VERCEL_PROJECT_ID')
        ]) {
          sh 'npx vercel pull --yes --environment=production --token="$VERCEL_TOKEN"'
          sh 'npx vercel build --prod --token="$VERCEL_TOKEN"'
          sh 'npx vercel deploy --prebuilt --prod --token="$VERCEL_TOKEN"'
        }
      }
    }

    stage('Smoke Check') {
      when {
        branch 'main'
      }
      steps {
        withCredentials([string(credentialsId: 'APP_PROD_URL', variable: 'APP_PROD_URL')]) {
          sh 'curl --fail --retry 5 --retry-delay 5 "${APP_PROD_URL}/api/health"'
        }
      }
    }
  }

  post {
    always {
      echo 'Novel Studio pipeline finished.'
    }
  }
}
