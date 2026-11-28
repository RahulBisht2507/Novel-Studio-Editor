pipeline {
  agent any

  parameters {
    gitParameter(
      name: 'GIT_REF',
      type: 'PT_BRANCH_TAG',
      defaultValue: 'origin/main',
      branchFilter: '.*',
      sortMode: 'DESCENDING_SMART',
      selectedValue: 'DEFAULT',
      quickFilterEnabled: true,
      description: 'Search and select any branch or tag to build'
    )
    booleanParam(
      name: 'DEPLOY_TO_VERCEL',
      defaultValue: false,
      description: 'Check to deploy this build to Vercel production.'
    )
    string(
      name: 'RELEASE_TAG',
      defaultValue: '',
      description: 'Optional: create and push a Git tag after tests pass (e.g. v1.0.0). Requires GITHUB_TOKEN credential.'
    )
  }

  environment {
    CI = 'true'
    NEXT_TELEMETRY_DISABLED = '1'
  }

  stages {
    stage('Checkout Selected Branch/Tag') {
      steps {
        checkout([
          $class: 'GitSCM',
          branches: [[name: "${params.GIT_REF}"]],
          userRemoteConfigs: [[url: 'https://github.com/RahulBisht2507/Novel-Studio-Editor.git']]
        ])
      }
    }

    stage('Install') {
      steps {
        sh 'npm install --include=dev --no-audit --no-fund'
        sh 'npx prisma generate'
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

    stage('Tag Release') {
      when {
        expression { return params.RELEASE_TAG?.trim() }
      }
      steps {
        withCredentials([string(credentialsId: 'GITHUB_TOKEN', variable: 'GITHUB_TOKEN')]) {
          sh '''
            git config user.name "Jenkins CI"
            git config user.email "jenkins@localhost"
            git tag -a "$RELEASE_TAG" -m "Release $RELEASE_TAG"
            git push "https://x-access-token:${GITHUB_TOKEN}@github.com/RahulBisht2507/Novel-Studio-Editor.git" "$RELEASE_TAG"
          '''
        }
      }
    }

    stage('Prisma Generate & DB Push') {
      when {
        expression { return params.DEPLOY_TO_VERCEL }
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
        expression { return params.DEPLOY_TO_VERCEL }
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
        expression { return params.DEPLOY_TO_VERCEL }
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
