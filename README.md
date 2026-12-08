# Aura Árabe Perfumería — Tienda Online (Costa Rica)

Tienda e-commerce moderna, rápida y **Mobile-First** lista para desplegar GRATIS en **Netlify** o **Vercel**, con sincronización automática de precios (sin copiar descuentos de terceros) y **Panel de Administración con Login** para crear tus propias ofertas.

## Estructura del Proyecto

- `public/index.html` — Tienda principal de **Aura Árabe Perfumería**
- `public/admin.html` — Panel de Administración con Login para gestionar tus propias ofertas
- `public/productos.json` — Base de datos completa de perfumes (precios regulares en ₡, marcas, categorías e imágenes locales)
- `public/ofertas.json` — Tus ofertas exclusivas creadas desde el Panel Admin (NUNCA se sobrescribe con la sincronización)
- `public/images/productos/` — Imágenes de perfumes descargadas localmente y optimizadas en WebP (cero hotlinking)
- `public/images/brand/` — Logo, banner y anuncio oficial de Aura Árabe CR
- `scripts/actualizar-catalogo.py` — Script detector y sincronizador automático de precios e inventario
- `scripts/actualizar-ahora.bat` — Ejecutable de 1 clic en Windows para actualizar el catálogo manualmente
- `.github/workflows/sync-catalogo.yml` — Automatización diaria gratuita en GitHub Actions

## Panel de Administración de Ofertas (`/admin.html`)

- **Acceso:** Entra a `https://tu-sitio.netlify.app/admin.html` (o haz clic en `🔒 Admin` al pie de la página).
- **Usuario por defecto:** `admin`
- **Contraseña por defecto:** `AuraArabe2026`
- **Cómo cambiar la contraseña:** Dentro del panel, abre *"Generar hash para cambiar tu contraseña"*, escribe tu nueva clave y reemplaza `adminPasswordSha256` en `public/js/config.js`.
- **Qué puedes hacer:** Buscar cualquier perfume, asignar un descuento por `%` o por precio exacto en colones (`₡`), agregar una etiqueta personalizada y publicarlo en vivo. Todos los perfumes con oferta aparecen automáticamente en la sección **"🔥 Ofertas de Aura Árabe"** y en el filtro **"🔥 Ofertas"**.

## Cómo Subir la Web GRATIS a un Dominio Profesional (Netlify + GitHub)

### Opción A — Recomendada (100% gratis + sincronización automática diaria de precios)
1. Crea una cuenta gratuita en [GitHub](https://github.com) y crea un repositorio nuevo llamado `aura-arabe-perfumeria`.
2. Sube toda esta carpeta al repositorio (puedes usar GitHub Desktop o `git push`).
3. Crea una cuenta gratuita en [Netlify](https://www.netlify.com) e inicia sesión con tu cuenta de GitHub.
4. Haz clic en **Add new site → Import an existing project → GitHub** y selecciona `aura-arabe-perfumeria`.
5. Netlify detectará automáticamente `netlify.toml` (carpeta `public`). Haz clic en **Deploy site**.
6. En **Site configuration → Change site name**, cambia el dominio gratuito a algo profesional como:
   `https://aura-arabe-cr.netlify.app` (con certificado SSL `https://` incluido gratis).
7. **Sincronización diaria automática:** En tu repositorio de GitHub, ve a la pestaña **Actions** y habilita los workflows. Todos los días a las 6:00 AM (hora de Costa Rica), GitHub ejecutará `scripts/actualizar-catalogo.py`, detectará cambios de precio o perfumes nuevos, y Netlify actualizará tu tienda automáticamente.

### Opción B — Ultra rápida en 1 minuto (Netlify Drop)
1. Entra a [app.netlify.com/drop](https://app.netlify.com/drop).
2. Arrastra la carpeta `public/` completa al navegador.
3. En segundos tendrás tu tienda en línea con HTTPS gratuito.

## Actualizar Precios Localmente (Windows)
Haz doble clic en `scripts/actualizar-ahora.bat` o ejecuta:
```bash
python scripts/actualizar-catalogo.py
```
