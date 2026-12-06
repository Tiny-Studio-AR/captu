<p align="center">
  <img src="assets/brand/captu-logo-light.svg" alt="Captu" height="56">
</p>

<p align="center">
  Capturas de pantalla con marcado para Windows. Libre y de código abierto.<br>
  <a href="README.md">Read in English</a>
</p>

## Qué hace

Captu vive en la bandeja del sistema. Apretás un atajo, elegís una parte de la
pantalla, la marcás y la copiás. Esa es toda la idea.

- **Capturá un área, una ventana o la pantalla entera.** Al pasar sobre una
  ventana se resalta, y con un clic la capturás completa.
- **Selección precisa.** Guías de lado a lado, lupa con la posición y el color
  del píxel, la medida de la selección y flechas para mover de a un píxel.
- **Marcado.** Recuadro, círculo, línea, flecha, lápiz, desenfoque, texto y
  números de paso, en cualquier color y tres grosores, con relleno opcional. El color se elige de
  una paleta o directo de la captura. Todo lo que dibujás se puede seleccionar,
  mover, cambiar de tamaño o de color y borrar, y el texto se edita con doble
  clic.
- **Cuentagotas.** Mientras elegís, la tecla C copia el color que está bajo el
  cursor.
- **Baúl.** Sacá varias capturas seguidas sin frenar, sumale una nota a cada
  una y después copialas, guardalas o fijalas desde un solo lugar. El baúl
  sigue ahí después de reiniciar.
- **Nota rápida.** Un atajo abre una notita flotante. La escribís y queda en el
  baúl.
- **Fijar en pantalla.** Dejá una captura flotando arriba de todo. Se agranda
  con la rueda y se cierra con Esc o doble clic.
- **Copiar texto (OCR).** Elegís una zona y el texto va al portapapeles. Usa el
  reconocimiento que trae Windows, nada sale de tu compu.
- **Captura con scroll.** Elegís una zona que se desplaza y Captu arma la página
  entera en una sola imagen. En prueba.
- **Grabar GIF.** Elegís una zona y grabás hasta 30 segundos. El GIF queda en tu carpeta
  de capturas, listo para pegar en un chat o un ticket.
- **Claro y oscuro.** Sigue a Windows o queda en el que elijas.

## Privacidad

Captu no se conecta a nada, salvo para buscar actualizaciones en GitHub. No hay
cuentas, analíticas ni telemetría. Las capturas que guardás van a la carpeta que
elijas, el baúl vive en `%APPDATA%\ar.tinystudio.captu` y el reconocimiento de
texto corre en tu compu. Más detalles en [SECURITY.md](SECURITY.md).

## Atajos

| Acción | Por defecto |
| --- | --- |
| Capturar área | Ctrl + Alt + A |
| Capturar pantalla a archivo | Ctrl + Alt + P |
| Capturar texto | Ctrl + Alt + T |
| Capturar con scroll | Ctrl + Alt + D |
| Grabar GIF | Ctrl + Alt + G |
| Nota rápida | Ctrl + Alt + N |

Todos se cambian desde Ajustes. También podés hacer que la tecla Impr Pant abra
Captu en lugar del Recorte de Windows (Ajustes → Atajos).

Dentro del modo captura:

| Tecla | Acción |
| --- | --- |
| Enter o Ctrl + C | Copiar |
| Ctrl + S | Guardar en archivo |
| Q | Mandar al baúl |
| G | Grabar un GIF de la zona |
| R E L A P B T N | Recuadro, círculo, línea, flecha, lápiz, desenfoque, texto, paso |
| Shift al dibujar | Formas cuadradas y líneas a 45° |
| Supr | Borrar la forma seleccionada |
| Ctrl + Z | Deshacer |
| Clic derecho | Empezar de nuevo |
| Esc | Cancelar |

## Instalación

Bajá el instalador desde [Releases](https://github.com/Tiny-Studio-AR/captu/releases).

Todavía no está firmado, así que la primera vez Windows SmartScreen va a mostrar
un aviso. Tocá "Más información" y después "Ejecutar de todas formas". Firmarlo
está en la lista.

Para comprobar que el archivo es el original, compará su SHA-256 con el de
`SHA256SUMS.txt` en la misma versión:

```powershell
Get-FileHash .\Captu_0.1.0_x64-setup.exe
```

Captu se actualiza solo: cuando sale una versión nueva aparece un aviso y con
un clic se instala.

Por ahora Captu es para Windows 10 y 11. Las versiones para macOS y Linux están
en camino pero todavía no las probamos.

## Compilar desde el código

Necesitás Node.js 22 o más nuevo, Rust (estable) y los
[requisitos de Tauri](https://tauri.app/start/prerequisites/) para Windows.

```sh
npm install
npm run tauri dev
```

Para armar el instalador:

```sh
npm run tauri build
```

El proyecto es Tauri 2 con React y TypeScript. La parte nativa (captura,
bandeja, atajos, OCR y scroll) está en `src-tauri/src`. La interfaz sigue atomic
design en `src/ui`, y cada ventana vive en `src/windows`.

## Aportes

Issues y pull requests son bienvenidos. Antes leé [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

Captu se publica con la [licencia Apache 2.0](LICENSE). Si lo redistribuís o
construís sobre él, mantené el archivo [NOTICE](NOTICE) con el crédito a Tiny
Studio. El nombre y el logo no son parte de la licencia, mirá
[TRADEMARKS.md](TRADEMARKS.md).

---

Diseñado y desarrollado por [Tiny Studio](https://tinystudioar.com), estudio de
diseño y desarrollo de Argentina.
