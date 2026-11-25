pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        timeout(time: 60, unit: 'MINUTES')
    }

    environment {
        DOCKER_EXE = 'C:\\Users\\Azriel Reynard\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin\\docker.exe'
        COMPOSE_EXE = 'C:\\Users\\Azriel Reynard\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin\\docker-compose.exe'
        DOCKERHUB_REPO = 'azrielreynard/kodepromo'
        APP_PORT = '8001'
    }

    stages {
        stage('Checkout') {
            steps {
                echo 'Mengambil source code dari GitHub'
                checkout scm
            }
        }

        stage('Persiapan Konfigurasi') {
            steps {
                echo 'Menyiapkan konfigurasi environment'
                withCredentials([
                    file(credentialsId: 'kodepromo-env', variable: 'ENV_FILE')
                ]) {
                    bat '''
                        @echo off
                        copy /Y "%ENV_FILE%" ".env" >NUL
                        if errorlevel 1 exit /b 1
                    '''
                }
            }
        }

        stage('Test') {
            steps {
                echo 'Menjalankan 22 automated tests menggunakan Docker'

                bat '''
                    @echo off
                    "%DOCKER_EXE%" build --target test -t kodepromo-test .
                    if errorlevel 1 exit /b 1

                    "%DOCKER_EXE%" run --rm kodepromo-test
                    if errorlevel 1 exit /b 1
                '''
            }
        }

        stage('Build Image') {
            steps {
                script {
                    def shortSha = bat(
                        returnStdout: true,
                        script: '@git rev-parse --short=7 HEAD'
                    ).trim()

                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${shortSha}"
                    env.DOCKER_IMAGE = "${env.DOCKERHUB_REPO}:${env.IMAGE_TAG}"
                }

                echo "Membangun image ${env.DOCKER_IMAGE}"

                bat '''
                    @echo off
                    "%DOCKER_EXE%" build --target runtime -t "%DOCKER_IMAGE%" -t "%DOCKERHUB_REPO%:latest" .
                    if errorlevel 1 exit /b 1
                '''
            }
        }

        stage('Push Image') {
            steps {
                echo 'Mengunggah Docker image ke Docker Hub'

                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-kodepromo',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    bat '''
                        @echo off

                        powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $env:DOCKERHUB_TOKEN | & $env:DOCKER_EXE login --username $env:DOCKERHUB_USER --password-stdin; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }"
                        if errorlevel 1 exit /b 1

                        "%DOCKER_EXE%" push "%DOCKER_IMAGE%"
                        if errorlevel 1 exit /b 1

                        "%DOCKER_EXE%" push "%DOCKERHUB_REPO%:latest"
                        if errorlevel 1 exit /b 1

                        "%DOCKER_EXE%" logout
                    '''
                }
            }
        }

        stage('Manual Approval') {
            steps {
                timeout(time: 30, unit: 'MINUTES') {
                    input(
                        message: "Apakah deployment KodePromo dengan image ${env.DOCKER_IMAGE} boleh dilanjutkan?",
                        ok: 'Setujui Deployment'
                    )
                }
            }
        }

        stage('Deploy') {
            steps {
                echo 'Melakukan deployment menggunakan Docker Compose'

                withEnv([
                    "DOCKER_IMAGE=${env.DOCKER_IMAGE}",
                    "APP_PORT=${env.APP_PORT}"
                ]) {
                    bat '''
                        @echo off
                        "%COMPOSE_EXE%" --project-name kodepromo-prod -f compose.yaml pull app
                        if errorlevel 1 exit /b 1

                        "%COMPOSE_EXE%" --project-name kodepromo-prod -f compose.yaml up -d --no-build app
                        if errorlevel 1 exit /b 1
                    '''
                }
            }
        }

        stage('Smoke Test') {
            steps {
                echo 'Memeriksa endpoint kesehatan aplikasi'

                bat '''
                    @echo off
                    powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ok=$false; for ($i=1; $i -le 12; $i++) { try { $r=Invoke-WebRequest -Uri 'http://localhost:8001/health' -UseBasicParsing -TimeoutSec 5; if ($r.StatusCode -eq 200) { Write-Output $r.Content; $ok=$true; break } } catch { Write-Output ('Percobaan ' + $i + ': ' + $_.Exception.Message) }; Start-Sleep -Seconds 5 }; if (-not $ok) { exit 1 }"
                    if errorlevel 1 exit /b 1
                '''
            }
        }
    }

    post {
        always {
            echo 'Membersihkan konfigurasi rahasia dan container pengujian'

            script {
                if (fileExists('compose.yaml')) {
                    bat(
                        returnStatus: true,
                        script: '''
                            @echo off
                            "%COMPOSE_EXE%" --project-name kodepromo-ci -f compose.yaml down
                        '''
                    )
                }
            }

            bat(
                returnStatus: true,
                script: 'if exist .env del /f /q .env'
            )
        }
    }
}
