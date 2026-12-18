# MCONTROL · Panel local para equipos de desarrollo

![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white) ![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white) ![Express 4](https://img.shields.io/badge/Express-4-303030?logo=express&logoColor=white) ![Node.js 22](https://img.shields.io/badge/Node.js-22-40853d?logo=nodedotjs&logoColor=white) ![Jest test](https://img.shields.io/badge/Jest-test-C21325?logo=jest&logoColor=white)

MCONTROL reúne **Git, bases de datos, procesos y Docker** en una interfaz web que se ejecuta en el equipo del desarrollador. Al investigar un fallo puedes comparar la configuración entre entornos, revisar el cambio de código y consultar la salida del proceso desde el mismo panel.

[![MCONTROL · Git, procesos y bases de datos en un panel local.](docs/readme/portada.svg)](https://hcvm-mcontrol-demo.vercel.app/)

**[▶ Abrir la demo simulada](https://hcvm-mcontrol-demo.vercel.app/)** &nbsp; · &nbsp; [Interfaz bilingüe](https://github.com/HcVm/MCONTROL/tree/codex/mcontrol-ui) &nbsp; · &nbsp; [Portafolio de Héctor Vega](https://hvega-portfolio.vercel.app/)

[Arquitectura](#arquitectura) · [Inicio rápido](#inicio-rápido) · [Comprobación](#comprobación) · [Recorrido visual](#recorrido-visual)

## Arquitectura

**[Abrir el diagrama interactivo de MCONTROL ↗](https://hcvm.github.io/MCONTROL/)** · [Descargar HTML](https://github.com/HcVm/MCONTROL/raw/main/diagrams/index.html) · [Fuente JSON](diagrams/architecture.json)

<a href="https://hcvm.github.io/MCONTROL/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/dark.png">
    <img src="diagrams/light.png" alt="MCONTROL · Herramientas del servidor local. Abrir el diagrama interactivo.">
  </picture>
</a>

Elige un recorrido en la barra superior o selecciona un componente para ver sus conexiones y abrir su código en GitHub.

- **Ejecutar un script** · El gestor distingue cada ejecución por proyecto y nombre de script.
- **Explorar datos** · El motor configurado determina el controlador que usará el servidor.
- **Revisar el entorno** · El servidor trabaja con repositorios, contenedores y archivos locales. La demo simula estas operaciones.

Para explorar el mapa sin conexión, descarga el HTML y ábrelo en el navegador. Los enlaces al código requieren conexión. Las explicaciones están en español y los controles del visor en inglés.

### Qué ocurre al pulsar Ejecutar

1. El servidor recibe el proyecto y el script. El [gestor de procesos](server/src/process/processManager.ts) combina el índice del proyecto con el nombre del script.
2. Si esa combinación ya está activa, rechaza el segundo arranque. Dos proyectos distintos sí pueden ejecutar un script llamado `dev` al mismo tiempo.
3. El gestor mantiene el proceso hijo y sus registros en memoria. Si necesitas conservar la salida entre reinicios del servidor, guárdala antes de cerrar la sesión.

### Mapa del repositorio

```text
MCONTROL/
├── client/src/                  Panel React servido por Vite
├── server/src/
│   ├── index.ts                 API HTTP e integración con Docker
│   ├── config.ts                Proyectos y entornos
│   ├── db/                      Controladores y detección de migraciones
│   ├── env/                     Lectura y escritura de archivos .env
│   ├── git/                     Operaciones sobre el repositorio local
│   ├── process/                 Ejecución de scripts y captura de salida
│   └── webhooks/                Recepción de solicitudes
└── package.json                 Arranque conjunto del cliente y la API
```

### Herramientas del panel

| Herramienta | Uso | Código |
| --- | --- | --- |
| Git | Comparar ramas, revisar diferencias y preparar líneas para un commit | [Servicio Git](server/src/git/gitService.ts) |
| Procesos | Ejecutar scripts, consultar su salida y detener tareas | [Gestor de procesos](server/src/process/processManager.ts) |
| Datos | Explorar tablas, consultar el esquema y revisar migraciones por entorno | [Controladores de base de datos](server/src/db) |
| Configuración | Comparar claves de archivos `.env` y localizar variables ausentes | [Servicio de variables](server/src/env/envService.ts) |
| Infraestructura | Consultar contenedores Docker y revisar solicitudes HTTP recibidas | [Servidor Express](server/src/index.ts) · [Webhooks](server/src/webhooks) |

**DB Explorer.** La [fábrica de controladores](server/src/db/driverFactory.ts) selecciona la implementación según el motor configurado. Para añadir otro motor, empieza por el [contrato compartido](server/src/db/driver.ts). La detección de archivos de migración vive en un [módulo independiente](server/src/db/migrationsScanner.ts).

## Inicio rápido

Necesitas **Node.js 22**, **pnpm** y **Git**. Para administrar contenedores también necesitas Docker en ejecución.

```bash
git clone https://github.com/HcVm/MCONTROL.git
cd MCONTROL
pnpm run install:all
pnpm dev
```

Abre [el panel local](http://localhost:5173). El cliente Vite se comunica con la API de Express en el puerto `5000`. Para probar la interfaz bilingüe, ejecuta `git switch codex/mcontrol-ui` después de clonar y antes de instalar.

<details>
<summary><strong>Registrar el primer repositorio y verificar la instalación</strong></summary>

En la rama bilingüe, abre **Ajustes → Registrar** y elige una carpeta de pruebas, indica la ruta de migraciones y comprueba la conexión local. Las rutas pertenecen al equipo que ejecuta el servidor. La estructura de cada proyecto está definida en [config.ts](server/src/config.ts).

```bash
pnpm -C client build
pnpm -C server build
pnpm -C server test --runInBand
```

</details>

<details>
<summary><strong>Acceso remoto y permisos del servidor</strong></summary>

En la rama renovada, **Ajustes → Acceso** permite renovar el token y administrar el túnel. El token nuevo se muestra una sola vez. Guarda la configuración fuera de Git y desactiva el acceso remoto cuando termines.

El servidor local ejecuta comandos con los permisos de su cuenta. Una operación de Git, una consulta SQL o un reinicio de Docker pueden modificar recursos reales. Para mostrar MCONTROL a terceros, comparte la demo pública.

</details>

## Comprobación

En un repositorio de prueba, inicia un script de desarrollo y revisa su salida. Intenta iniciarlo otra vez mientras está activo. Verifica que el panel conserva una sola ejecución, detén el proceso y comprueba que puedes volver a iniciarlo.

En `main`, la [suite de variables de entorno](server/src/env/envService.test.ts) cubre la lectura y escritura de archivos. La [rama bilingüe](https://github.com/HcVm/MCONTROL/tree/codex/mcontrol-ui) añade [pruebas del gestor de procesos](https://github.com/HcVm/MCONTROL/blob/codex/mcontrol-ui/server/src/process/processManager.test.ts).

## Recorrido visual

### Sigue el pedido 1042

1. En **Entornos**, compara la latencia de la API y la base de datos en local, preproducción y producción.
2. Abre **Registros unificados** y filtra por `1042`. Encontrarás la solicitud de pago y la confirmación del proceso `worker`.
3. En **Flujo de Git**, abre las diferencias de `src/jobs/orders.ts`. Revisa cómo cambia el número de reintentos.

[![Panel de entornos, uso de CPU, memoria y procesos de la tienda de ejemplo](docs/readme/entornos.jpg)](https://hcvm-mcontrol-demo.vercel.app/)

<details>
<summary><strong>Ver el panel de Git y los archivos modificados</strong></summary>

![Flujo de Git con selección de archivos e historial de commits](docs/readme/git.jpg)

</details>

> [!NOTE]
> Las capturas corresponden a la [demo bilingüe](https://github.com/HcVm/MCONTROL/tree/codex/portfolio-demo). Sus operaciones se simulan en la pestaña. **Reiniciar demo** restaura los datos. La [interfaz renovada del cliente local](https://github.com/HcVm/MCONTROL/tree/codex/mcontrol-ui) está en una rama independiente de `main`.

---

**[Héctor Vega](https://github.com/HcVm)** &nbsp; · &nbsp; [LinkedIn](https://www.linkedin.com/in/hvega96/) &nbsp; · &nbsp; [Volver a MCONTROL ↗](https://hcvm-mcontrol-demo.vercel.app/)
