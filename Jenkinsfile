pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
    }

    environment {
        DOCKER_EXE = 'C:\\Users\\Azriel Reynard\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin\\docker.exe'
        COMPOSE_EXE = 'C:\\Users\\Azriel Reynard\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin\\docker-compose.exe'
        PYTHON_EXE = 'C:\\Users\\Azriel Reynard\\AppData\\Local\\Programs\\Python\\Python312\\python.exe'
        DOCKERHUB_REPO = 'azrielreynard/kodepromo'
        APP_PORT = '8001'
        DEPLOY_APPROVERS = 'dosen_kodepromo,lead_kodepromo'
    }

    stages {
        stage('Checkout') {
            steps {
                echo 'Memeriksa Docker dan Docker Compose pada Windows agent'

                bat '''
                    @echo off
                    "%DOCKER_EXE%" --version
                    if errorlevel 1 exit /b 1

                    "%COMPOSE_EXE%" version
                    if errorlevel 1 exit /b 1

                    "%DOCKER_EXE%" info --format "{{.ServerVersion}}"
                    if errorlevel 1 exit /b 1
                '''

                echo 'Mengambil source code dari GitHub'
                checkout scm
            }
        }

        stage('Persiapan Konfigurasi') {
            steps {
                echo 'Menyiapkan konfigurasi environment'

                script {
                    def composeFile = readFile('compose.yaml')
                    env.COMPOSE_DIR = pwd(tmp: true)

                    withCredentials([
                        file(credentialsId: 'kodepromo-env', variable: 'ENV_FILE')
                    ]) {
                        dir(env.COMPOSE_DIR) {
                            writeFile(file: 'compose.yaml', text: composeFile)

                            bat '''
                                @echo off
                                copy /Y "%ENV_FILE%" ".env" >NUL 2>&1
                                if errorlevel 1 exit /b 1
                            '''
                        }
                    }
                }
            }
        }
        stage('Test') {
            steps {
                echo 'Menjalankan automated tests langsung pada Jenkins agent'

                bat '''
                    @echo off

                    if exist "junit.xml" del /f /q "junit.xml"

                    "%PYTHON_EXE%" --version
                    if errorlevel 1 exit /b 1

                    if not exist ".venv\\Scripts\\python.exe" (
                        "%PYTHON_EXE%" -m venv .venv
                        if errorlevel 1 exit /b 1
                    )

                    .venv\\Scripts\\python.exe -m pip install --disable-pip-version-check -r requirements.txt
                    if errorlevel 1 exit /b 1

                    .venv\\Scripts\\python.exe -m pytest -v --junitxml=junit.xml
                    if errorlevel 1 exit /b 1
                '''
            }

            post {
                always {
                    junit(
                        testResults: 'junit.xml',
                        allowEmptyResults: true
                    )
                }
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
                    '''

                    script {
                        try {
                            bat '''
                                @echo off
                                "%DOCKER_EXE%" push "%DOCKER_IMAGE%"
                                if errorlevel 1 exit /b 1

                                "%DOCKER_EXE%" push "%DOCKERHUB_REPO%:latest"
                                if errorlevel 1 exit /b 1
                            '''
                        } finally {
                            bat '''
                                @echo off
                                "%DOCKER_EXE%" logout
                            '''
                        }
                    }
                }
            }
        }

        stage('Manual Approval') {
            steps {
                script {
                    def approvers = env.DEPLOY_APPROVERS.split(',', -1).collect { it.trim() }
                    if (approvers.size() != 2 || approvers[0] == approvers[1] ||
                        approvers.any { !it || it.startsWith('ISI_USERNAME_') }) {
                        error 'Isi DEPLOY_APPROVERS dengan dua username Jenkins yang berbeda untuk dosen dan lead.'
                    }
                    def approvalResult = timeout(time: 30, unit: 'MINUTES') {
                        input(
                            message: 'Deploy ke production?',
                            ok: 'Setujui Deployment',
                            submitter: approvers.join(','),
                            submitterParameter: 'APPROVED_BY'
                        )
                    }

                    def approvedBy = approvalResult instanceof Map ? approvalResult['APPROVED_BY'] : approvalResult
                    if (!approvers.contains(approvedBy)) {
                        error 'Deployment dibatalkan karena persetujuan berasal dari akun di luar daftar approver.'
                    }
                }
            }
        }

        stage('Deploy') {
            steps {
                echo 'Melakukan deployment menggunakan Docker Compose'

                dir(env.COMPOSE_DIR) {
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
                    powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ok=$false; for ($i=1; $i -le 12; $i++) { try { $r=Invoke-WebRequest -Uri 'http://localhost:8001/health' -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 5; if ($r.StatusCode -eq 200) { Write-Output 'HTTP 200'; $ok=$true; break } } catch { Write-Output ('Percobaan ' + $i + ': endpoint belum siap') }; Start-Sleep -Seconds 5 }; if (-not $ok) { exit 1 }"
                    if errorlevel 1 exit /b 1
                '''
            }
        }
    }

    post {
        always {
            echo 'Membersihkan container CI dan file environment sementara'

            script {
                if (env.COMPOSE_DIR) {
                    dir(env.COMPOSE_DIR) {
                        try {
                            if (fileExists('compose.yaml') && fileExists('.env')) {
                                bat '''
                                    @echo off
                                    "%COMPOSE_EXE%" --project-name kodepromo-ci -f compose.yaml down
                                '''
                            }
                        } finally {
                            bat '''
                                @echo off
                                if exist ".env" del /f /q ".env"
                                if exist ".env" exit /b 1
                            '''
                        }
                    }
                }
            }
        }

        success {
            echo 'Pipeline berhasil. Aplikasi sudah di-deploy dan smoke test lulus.'
        }

        failure {
            echo 'Pipeline gagal. Periksa stage yang gagal dan Console Output Jenkins untuk penyebabnya.'
        }
    }
}
