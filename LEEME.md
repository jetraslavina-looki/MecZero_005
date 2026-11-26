# MecZero · Prototipo funcional (PWA)

Mantención Estructural Centralizada (GMAO móvil) · Manufacturas Andina S.A. · Ingeniería de Requisitos 006D, Grupo 005.
Todos los datos, equipos, personas y correos son ficticios. Contraseña de todas las cuentas de prueba: `Meczero2026!`

## Cuentas de prueba
| Perfil | Correo |
|---|---|
| Técnico de Mantenimiento (Mecánica) | tecnico@andina.demo |
| Técnica de Mantenimiento (Eléctrica) | electrica@andina.demo |
| Supervisor de Mantenimiento | supervisor@andina.demo |
| Personal de Bodega | bodega@andina.demo |
| Jefatura y Gerencia | jefatura@andina.demo |
| Personal de Producción | produccion@andina.demo |
(La pantalla de acceso muestra botones de acceso rápido para la demostración.)

## Cómo publicarla (gratis, 3 minutos)
Necesita HTTPS para instalarse, usar la cámara y funcionar sin red. Cualquiera de estas opciones sirve:
1. **Netlify Drop**: entra a app.netlify.com/drop y arrastra la carpeta `meczero` completa. Te entrega una URL https.
2. **GitHub Pages**: sube la carpeta a un repositorio, Settings → Pages → rama `main`, carpeta raíz.
3. **Cloudflare Pages**: Create project → Direct upload → sube la carpeta.
Todas las rutas son relativas, así que funciona en la raíz o en una subcarpeta.

## Cómo instalarla
- **Android (Chrome)**: abre la URL → menú ⋮ → *Instalar aplicación* (o el botón «Instalar» de la pantalla de ajustes).
- **iPhone (Safari)**: abre la URL → botón Compartir → *Agregar a pantalla de inicio*.
- **Computador**: abre la URL en Chrome o Edge; funciona con barra lateral y también se puede instalar.
Abre la app una vez con internet: descarga todo lo necesario y después funciona sin red.

## Qué es real y qué es simulado
Real en el navegador: base de datos del teléfono (IndexedDB con cifrado AES-GCM del texto de las OT), servidor PostgreSQL (PGlite/WebAssembly),
inicio de sesión con PBKDF2, permisos por perfil, bitácora de auditoría encadenada con SHA-256, cola de sincronización con checksums,
OCR (Tesseract.js en español), lector QR por cámara, dictado por voz (Chrome), notificaciones locales.
Simulado: NGINX, Kubernetes, API REST (latencia artificial), correo electrónico, avisos push con la app cerrada (requieren un servidor de envío),
clasificación del dictado y Copiloto «RAG» (reglas y búsqueda TF-IDF sobre manuales de ejemplo, sin modelo de lenguaje).
Limitaciones: Web NFC solo en Android/Chrome; el dictado por voz funciona en Chrome; en iPhone los avisos del sistema requieren tener la app instalada.

## Archivos
`index.html`, `css/`, `js/` (código), `vendor/` (PGlite, Tesseract, jsQR, tipografías: todo local, sin CDN), `manuals/` (PDF de ejemplo), `samples/vale_ot.png`
(vale para probar el OCR), `sw.js` (uso sin red), `manifest.webmanifest`, `icons/`, `schema.sql` (esquema PostgreSQL para las diapositivas).
