@echo off
chcp 65001 >nul
echo ============================================================
echo   AURA ARABE PERFUMERIA - Subir proyecto a GitHub
echo   Repo: https://github.com/Prowco/aura-arabe-perfumeria
echo ============================================================
echo.

where git >nul 2>&1
if errorlevel 1 (
    if exist "C:\Program Files\Git\cmd\git.exe" (
        set "PATH=%PATH%;C:\Program Files\Git\cmd"
    ) else (
        echo [!] Git no esta instalado todavia.
        echo Instalando Git para Windows... acepta la ventana de permisos si aparece.
        winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
        set "PATH=%PATH%;C:\Program Files\Git\cmd"
    )
)

cd /d "%~dp0\.."

if not exist ".git" (
    git init -b main
) else (
    git branch -M main
)

git config user.name "Wesley Chacon"
git config user.email "Prowco@users.noreply.github.com"

git remote remove origin >nul 2>&1
git remote add origin https://github.com/Prowco/aura-arabe-perfumeria.git

echo [1/3] Agregando archivos del proyecto (incluyendo 3,064 imagenes WebP)...
git add .

echo [2/3] Guardando version inicial (commit)...
git commit -m "Lanzamiento inicial Aura Arabe Perfumeria"

echo [3/3] Subiendo a GitHub (si se abre una ventana, haz clic en 'Sign in with your browser')...
git push -u origin main

echo.
if errorlevel 1 (
    echo [!] Hubo un error al subir. Revisa el mensaje de arriba.
) else (
    echo ============================================================
    echo   LISTO! Tu proyecto ya esta en:
    echo   https://github.com/Prowco/aura-arabe-perfumeria
    echo ============================================================
)
pause
