@echo off
chcp 65001 >nul
echo ============================================================
echo   AURA ARABE PERFUMERIA - Actualizacion de Catalogo
echo ============================================================
cd /d "%~dp0\.."
python scripts\actualizar-catalogo.py
echo.
echo Actualizacion completada. Si usas Git/Netlify, sube los cambios con:
echo   git add public/productos.json public/sync-status.json public/images/productos/
echo   git commit -m "Actualizar precios del catalogo"
echo   git push
pause
