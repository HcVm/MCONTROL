[![MCONTROL · Git, procesos y bases de datos en un panel local.](docs/readme/portada.svg)](https://hcvm-mcontrol-demo.vercel.app/)

<div align="center">

**[▶ Abrir la demo](https://hcvm-mcontrol-demo.vercel.app/)** &nbsp; · &nbsp; [Interfaz bilingüe](https://github.com/HcVm/MCONTROL/tree/codex/mcontrol-ui) &nbsp; · &nbsp; [Portafolio de Héctor Vega](https://hvega-portfolio.vercel.app/)

React · Vite · TypeScript · Express · Docker

</div>

**Una tienda, tres entornos y un pedido que no termina de procesarse.** MCONTROL reúne el estado de los servicios, los registros y los cambios de Git para que puedas investigar el problema desde el mismo panel.

## Sigue el pedido 1042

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

## Qué controla el panel local

| Herramienta | Uso | Código |
| --- | --- | --- |
| Git | Comparar ramas, revisar diferencias y preparar líneas para un commit | [Servicio Git](server/src/git/gitService.ts) |
| Procesos | Ejecutar scripts, consultar su salida y detener tareas | [Gestor de procesos](server/src/process/processManager.ts) |
| Datos | Explorar tablas, consultar el esquema y revisar migraciones por entorno | [Controladores de base de datos](server/src/db) |
| Configuración | Comparar claves de archivos `.env` y localizar variables ausentes | [Servicio de variables](server/src/env/envService.ts) |
| Infraestructura | Consultar contenedores Docker y revisar solicitudes HTTP recibidas | [Servidor Express](server/src/index.ts) · [Webhooks](server/src/webhooks) |

## Ejecutarlo en tu equipo

Necesitas **Node.js 22**, **pnpm** y **Git**. Para administrar contenedores también necesitas Docker en ejecución.

```bash
git clone --branch codex/mcontrol-ui https://github.com/HcVm/MCONTROL.git
cd MCONTROL
pnpm run install:all
pnpm dev
```

Abre [el panel local](http://localhost:5173). El cliente Vite se comunica con la API de Express en el puerto `5000`. Para instalar la versión de `main`, omite `--branch codex/mcontrol-ui`.

<details>
<summary><strong>Registrar el primer repositorio y verificar la instalación</strong></summary>

En **Ajustes → Registrar**, elige una carpeta de pruebas, indica la ruta de migraciones y comprueba la conexión local. Las rutas pertenecen al equipo que ejecuta el servidor. La estructura de cada proyecto está definida en [config.ts](server/src/config.ts).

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

---

**[Héctor Vega](https://github.com/HcVm)** &nbsp; · &nbsp; [LinkedIn](https://www.linkedin.com/in/hvega96/) &nbsp; · &nbsp; [Volver a MCONTROL ↗](https://hcvm-mcontrol-demo.vercel.app/)
