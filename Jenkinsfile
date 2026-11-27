pipeline {
  agent any

  parameters {
    booleanParam(
      name: 'DEPLOY_TO_VERCEL',
      defaultValue: false,
      description: 'Check to deploy this build to Vercel production (v* tags always deploy).'
    )
  }

  environment {
    CI = 'true'
    NEXT_TELEMETRY_DISABLED = '1'
  }

  stages {
    stage('Checkout & Install') {
      steps {
        sh 'npm install --include=dev --no-audit --no-fund'
      }
    }

    stage('Lint & Typecheck') {
      steps {
        sh 'npx eslint src'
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
        anyOf {
          tag pattern: 'v*', comparator: 'GLOB'
          expression { return params.DEPLOY_TO_VERCEL }
        }
      }
      steps {
        withCredentials([string(credentialsId: 'DATABASE_URL', variable: 'DATABASE_URL')]) {
          sh 'npx prisma generate'
          sh 'npx prisma db push --skip-generate'
        }
      }
    }

    stage('Deploy to Vercel') {
      when {
        anyOf {
          tag pattern: 'v*', comparator: 'GLOB'
          expression { return params.DEPLOY_TO_VERCEL }
        }
      }
      steps {
        withCredentials([
          string(credentialsId: 'VERCEL_TOKEN', variable: 'VERCEL_TOKEN'),
          string(credentialsId: 'VERCEL_ORG_ID', variable: 'VERCEL_ORG_ID'),
          string(credentialsId: 'VERCEL_PROJECT_ID', variable: 'VERCEL_PROJECT_ID')
        ]) {
          sh 'npx vercel deploy --yes --prod --token="$VERCEL_TOKEN"'
        }
      }
    }

    stage('Smoke Check') {
      when {
        anyOf {
          tag pattern: 'v*', comparator: 'GLOB'
          expression { return params.DEPLOY_TO_VERCEL }
        }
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
