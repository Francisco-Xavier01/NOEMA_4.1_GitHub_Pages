# NOEMA 4.1 · GitHub Pages
Plataforma educativa sin cuentas. Incluye seis módulos, diccionario con 6631 registros extraídos pendientes de revisión editorial y los dos PDF originales sin modificaciones. Los otros cinco módulos son espacios de planificación.

## Publicar (Git convencional, no carga por navegador)
1. Crear un repositorio público vacío llamado noema en GitHub.
2. Descomprimir el ZIP. Abrir Terminal en la carpeta NOEMA que contiene index.html y .nojekyll.
3. Ejecutar, sustituyendo TU-USUARIO por el usuario real:

```sh
git init -b main
git add .
git commit -m "NOEMA 4.1"
git remote add origin https://github.com/TU-USUARIO/noema.git
git push -u origin main
```

4. En GitHub: Settings > Pages > Deploy from a branch > main > /(root) > Save.
5. Abrir https://TU-USUARIO.github.io/noema/ cuando el despliegue termine.

También se puede usar GitHub Desktop (Add local repository / Create repository / Publish repository), incluyendo todos los archivos. No usar Git LFS para los PDF servidos por Pages. Ferrater pesa 93.5 MiB, superior al límite de carga web de 25 MiB pero inferior a 100 MiB de Git convencional. Akal pesa 12.4 MiB. No renombrar pdf/ferrater.pdf ni pdf/akal.pdf. Verificar los permisos de difusión de cada obra y documentar las licencias antes de hacer público el repositorio; el aviso editorial de Akal reserva derechos.

## Prueba local
Ejecutar `python3 -m http.server 8000` dentro de la carpeta y abrir http://localhost:8000. PDF.js utiliza un CDN, por lo que necesita conexión; existe un visor nativo alternativo. El selector de fuentes redundante se sustituyó por botones de fuente/tomo. Los enlaces de libros completos están en el menú del diccionario. El corpus conserva sus limitaciones previas y sus números de página PDF físicos.
