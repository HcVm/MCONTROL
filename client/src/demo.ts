// Demo builds use the same React screens, with no connection to the host daemon.
const environments = Object.fromEntries(["local", "staging", "production"].map(name => [
  name, { db: { type: "postgres", connectionString: "" }, apiUrl: "https://" + name + ".example.invalid" }
]));
const project = { projectName: "Tienda Demo", gitRepoPath: "/demo/store", migrationsPath: "/demo/db", environments };
const scripts = [
  { name: "dev", command: "vite", running: true, pid: 4102 },
  { name: "api", command: "tsx watch src/api.ts", running: true, pid: 4110 },
  { name: "worker", command: "tsx src/jobs/orders.ts", running: true, pid: 4128 },
  { name: "test", command: "vitest", running: false, pid: 4150 },
  { name: "build", command: "vite build", running: false, pid: 4166 },
  { name: "lint", command: "eslint src", running: false, pid: 4174 },
];
const containers = [
  { id: "demo-postgres", name: "store-db", image: "postgres:16", status: "Up", ports: "5432" },
  { id: "demo-cache", name: "store-cache", image: "redis:7", status: "Up", ports: "6379" },
  { id: "demo-mail", name: "store-mail", image: "mailpit:v1", status: "Up", ports: "8025" },
  { id: "demo-metrics", name: "store-metrics", image: "prometheus:v3", status: "Stopped", ports: "9090" },
];

const products = [
  { id: 1, name: "Agenda semanal", stock: 25, price_pen: 38 },
  { id: 2, name: "Cuaderno A5", stock: 14, price_pen: 16 },
  { id: 3, name: "Estuche de lona", stock: 3, price_pen: 24 },
  { id: 4, name: "Portaminas 0.5", stock: 42, price_pen: 9 },
  { id: 5, name: "Marcadores pastel", stock: 0, price_pen: 22 },
  { id: 6, name: "Organizador de escritorio", stock: 9, price_pen: 54 },
  { id: 7, name: "Bloc cuadriculado", stock: 36, price_pen: 12 },
  { id: 8, name: "Carpeta de archivo", stock: 7, price_pen: 18 },
];
const customers = [
  { id: 1, name: "Ana Solís", city: "Lima" },
  { id: 2, name: "Mateo Prado", city: "Cusco" },
  { id: 3, name: "Sara Vera", city: "Trujillo" },
  { id: 4, name: "Daniel Paz", city: "Arequipa" },
  { id: 5, name: "Lucía Peña", city: "Piura" },
];
const now = Date.now();
const hoursAgo = (hours: number) => new Date(now - hours * 3600000).toISOString();
const orderItems = [
  [1, 3, 2], [1, 4, 1], [2, 1, 2], [3, 5, 1], [4, 6, 1],
  [5, 8, 3], [5, 2, 6], [6, 7, 2], [7, 1, 1], [8, 4, 5],
].map(([order, product, quantity], i) => ({
  id: i + 1, order_id: 1040 + order, product_id: product, quantity,
  subtotal_pen: products[product - 1].price_pen * quantity,
}));
const orders = ["packing", "paid", "cancelled", "shipped", "delivered", "paid", "shipped", "delivered"]
  .map((status, i) => {
    const id = 1041 + i;
    const total = orderItems.filter(item => item.order_id === id).reduce((sum, item) => sum + item.subtotal_pen, 0);
    return { id, customer_id: customers[i % customers.length].id, status, total_pen: total, created_at: hoursAgo([1, 2, 6, 24, 96, 3, 32, 120][i]) };
  });
const tables = { products, customers, orders, order_items: orderItems };
const schema = Object.entries(tables).map(([name, rows]) => ({name, columns: Object.keys(rows[0])}));

const changes: [string, string, number][] = [
  ["Crear catálogo", "CREATE TABLE products (id integer PRIMARY KEY, name text, price_pen numeric, stock integer);", 3],
  ["Registrar clientes", "CREATE TABLE customers (id integer PRIMARY KEY, name text, city text);", 3],
  ["Registrar pedidos", "CREATE TABLE orders (id integer PRIMARY KEY, customer_id integer REFERENCES customers, status text, total_pen numeric, created_at timestamp);", 3],
  ["Detalle de pedidos", "CREATE TABLE order_items (id integer PRIMARY KEY, order_id integer REFERENCES orders, product_id integer REFERENCES products, quantity integer, subtotal_pen numeric);", 3],
  ["Índice de búsquedas", "CREATE INDEX by_name ON products (name);", 2],
  ["Pedidos por cliente", "CREATE INDEX by_customer ON orders (customer_id, created_at);", 1],
];
const migrations = changes.map(([name, , applied], i) => ({
  id: String(i + 1).padStart(3, "0"), name, fileName: name + ".sql", type: "sql",
  environments: Object.fromEntries(Object.keys(environments).map((key, j) => [
    key, { status: j < applied ? "applied" : "pending" }
  ]))
}));

const commits: [string, string, string, number][] = [
  ["efa1234", "Lucía Méndez", "Validar existencias antes de cobrar", 1],
  ["9b76fa2", "Carlos León", "Añadir búsqueda por nombre al catálogo", 4],
  ["c5d1a02", "Sara Ríos", "Agrupar pedidos por cliente", 7],
  ["3e00abc", "Lucía Méndez", "Reintentar avisos de despacho", 20],
  ["fe37d01", "Carlos León", "Mostrar el costo de envío en el resumen", 30],
  ["a412ced", "Sara Ríos", "Registrar el detalle de cada pedido", 48],
  ["b872fac", "Carlos León", "Agregar filtros de disponibilidad", 72],
  ["eac0123", "Lucía Méndez", "Crear el catálogo de productos", 96],
];
const history = commits.map(([hash, author_name, message, hours]) => ({hash, author_name, message, date: hoursAgo(hours)}));
const branches = ["main", "feature/catalog", "feature/customer-orders", "fix/dispatch-retries"];
let current = "main";
const branchLogs = new Map(branches.map((name,i)=>[name,history.slice(i)]));
const diffs: Record<string, string> = {
  "src/catalog.ts": "@@ -12 +12 @@\n-const lowStock = 2;\n+const lowStock = 5;",
  "src/checkout.ts": "@@ -24 +24 @@\n-if (!stock) return false;\n+if (stock < quantity) return false;",
  "src/jobs/orders.ts": "@@ -6 +6 @@\n-const retries = 1;\n+const retries = 3;",
};
const envFiles: {fileName:string;filePath:string;variables:Record<string,string>}[] = Object.keys(environments).map((name, i) => ({
  fileName: ".env." + name, filePath: "/demo/store/.env." + name,
  variables: { APP_NAME: "Tienda", MODE: name, CURRENCY: "PEN", CACHE_TTL: ["30", "90", "300"][i], LOG_LEVEL: i === 0 ? "debug" : "info" },
}));
envFiles[0].variables.DEMO_TOKEN = 'example-only';
envFiles[1].variables.DEMO_TOKEN = '';
const packages:{dependencies:Record<string,string>;devDependencies:Record<string,string>}={
      dependencies: {react:"19.2.6", express:"5.1.0", pg:"8.16.0", redis:"5.8.0", zod:"4.1.0"},
      devDependencies: {vite:"8.0.0", typescript:"6.0.2", vitest:"4.0.0", eslint:"10.0.0", tsx:"4.20.0"},
    };
let operation:{running:boolean;success:boolean;logs:string[]}|undefined;
function capture(path:string,body:unknown,receivedAt:string){
  return {id:crypto.randomUUID(),method:"POST",path,body,receivedAt,query:{},headers:{"content-type":"application/json"}};
}
const inbox = [
  capture('/payments',{event:'payment.confirmed',orderId:1042},hoursAgo(1)),
  capture('/dispatch',{event:'order.shipped',orderId:1040},hoursAgo(2)),
  capture('/inventory',{event:'stock.low',productId:3,remaining:3},hoursAgo(4))
];
const logs: Record<string, string[]> = {
  dev: ["Vite listo · Tienda", "Actualizado src/catalog.ts", "Catálogo cargado · 8 productos"],
  api: ["GET /products 200 · 18 ms", "POST /orders/1042/payment 200 · 91 ms", "GET /orders/1041 200 · 12 ms"],
  worker: ["Pedido 1042 · pago confirmado", "Pedido 1041 · preparando envío", "Stock bajo · Estuche de lona · 3 unidades"],
  test: ["checkout.test.ts · 12 pruebas correctas", "catalog.test.ts · 8 pruebas correctas"],
  build: ["Compilación finalizada · 1.8 s"],
  lint: ["42 archivos revisados · 0 errores"],
  "demo-postgres": ["PostgreSQL 16 · listo", "Conexión aceptada · store-api"],
  "demo-cache": ["Redis 7 · listo", "Catálogo actualizado · 8 claves"],
  "demo-mail": ["SMTP listo", "Confirmación de pedido 1042 recibida"],
  "demo-metrics": ["Recolección de métricas detenida"],
};

export async function demoRequest(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const path = url.pathname.replace(/^\/api\/(projects\/0\/)?/, "");
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  const json = Response.json.bind(Response);
  const denied = () => json({error:"Operación no disponible en la cuenta demo"}, {status: 422});
  if (init?.method && init.method !== "GET") {
    if (path === "env" && body.variables) {
      const file = envFiles.find(item => item.fileName === body.fileName);
      if (body.create && !file) envFiles.push({fileName:body.fileName,filePath:'/demo/store/'+body.fileName,variables:{}});
      else if(file && !body.create) file.variables=body.variables;
      else return denied();
    } else if(path==="webhooks/trigger"){
      const entry=capture('/orders',body.payload,new Date().toISOString());
      inbox.unshift(entry);
      inbox.length=Math.min(50,inbox.length);
      return json({status:202,statusText:"Accepted",latencyMs:32,headers:entry.headers,body:{received:true,requestId:entry.id}});
    } else if(path==="webhooks/clear"){
      inbox.length=0;
    } else if(path==="dependencies/install" || path==="dependencies/uninstall"){
      const match=/^((?:@[\w.-]+\/)?[\w.-]+)(?:@([\w.+~-]+))?$/.exec(body.packageName);
      if(!match || match[1]==='__proto__')return denied();
      const [,name,version]=match;
      delete packages.dependencies[name];
      delete packages.devDependencies[name];
      const install=path==="dependencies/install";
      if(install)packages[body.isDev?"devDependencies":"dependencies"][name]=version||"latest";
      operation={running:false,success:true,logs:["Simulation only",(install?"Added ":"Removed ")+name]};

    } else if (path === "db/migrations/apply") {
      const row = migrations.find(item => item.id === body.migrationId);
      if (!row || !Object.hasOwn(row.environments,body.environment)) return denied();
      row.environments[body.environment].status = "applied";
    } else if (path === "git/checkout" && branches.includes(body.branch)) {
      current = body.branch;
    } else if (path === "git/branches" && body.name && !branches.includes(body.name)) {
      const start = branchLogs.get(body.startPoint || current);
      if (!start || !body.name.trim()) return denied();
      branches.push(body.name);
      branchLogs.set(body.name, [...start]);
      current = body.name;
    } else if (path === "git/commit") {
      const files = body.files as string[];
      if (!body.message?.trim() || !files?.length || !files.every(file=>Object.hasOwn(diffs,file))) return denied();
      branchLogs.get(current)!.unshift({
        hash: crypto.randomUUID().slice(0,7), message:body.message, author_name:"Demo", date:new Date().toISOString()
      });
      files.forEach(file=>delete diffs[file]);
    } else if (path === "scripts/run" || path === "scripts/stop") {
      const script = scripts.find(item => item.name === body.scriptName);
      if (!script) return denied();
      script.running = path === "scripts/run";
      logs[script.name].push(script.running ? "Proceso iniciado" : "Proceso detenido");
    } else if (path.startsWith("docker/containers/") && path.endsWith("/action")) {
      const container = containers.find(item => item.id === path.split("/")[2]);
      if (!container) return denied();
      container.status = body.action === "stop" ? "Stopped" : "Up";
      logs[container.id].push("Estado: " + container.status);
    } else if (path.startsWith("db/query/")) {
      const match = /^select\s+\*\s+from\s+"?(\w+)"?(?:\s+limit\s+(\d+))?\s*;?$/i.exec((body.query || body.sql || "").trim());
      if (!match || !Object.hasOwn(tables, match[1])) return denied();
      const rows = tables[match[1] as keyof typeof tables];
      return json({columns: Object.keys(rows[0]), rows: rows.slice(0, Number(match[2] ?? rows.length))});
    } else return denied();
    return json({success:true});
  }
  switch (path) {
    case "projects": return json([project]);
    case "system/diagnostics": {
      const activeProcesses = scripts.filter(item => item.running).map(item => ({
        key: item.name, scriptName: item.name, projectIndex: 0, pid: item.pid,
      }));
      return json({cpuLoad: 8 + activeProcesses.length * 6, cpuCount: 8, memoryUsage: 38,
        usedMemoryGB: 6.1, totalMemoryGB: 16, systemUptime: 95340, activeProcesses});
    }
    case "health": return json(Object.fromEntries(Object.keys(environments).map((name, i) => [
      name, {db: {connected: true, latencyMs: [3, 42, 21][i]}, api: {status: "healthy", latencyMs: [8, 115, 56][i]}}
    ])));
    case "git/status": return json({currentBranch: current, isClean: !Object.keys(diffs).length, modifiedFiles: Object.keys(diffs), createdFiles: [], conflictedFiles: []});
    case "git/branches": return json(branches.map((name, i) => {
      const commit = branchLogs.get(name)![0];
      return {name, isCurrent: name === current, ahead: [0, 2, 3, 1][i] ?? 0, behind: [0, 1, 0, 4][i] ?? 0,
        lastCommitHash: commit.hash, lastCommitMessage: commit.message, lastCommitAuthor: commit.author_name, lastCommitDate: commit.date};
    }));
    case "git/log": return json(branchLogs.get(current));
    case "git/file-diff": return json({diff: diffs[url.searchParams.get("file") || ""]});
    case "git/diff": return json({diff: Object.entries(diffs).map(([file, diff]) => file + "\n" + diff).join("\n")});
    case "git/stash": return json({stashes: [{index: 0, description: "WIP: ajustar filtros por precio"}]});
    case "git/tags": return json({tags: [{name:"v1.4.0", message:"Pedidos y envíos"}, {name:"v1.3.0", message:"Catálogo y clientes"}]});
    case "git/pulls": return json([]);
    case "git/submodules": return json({submodules:[]});
    case "db/migrations": return json(migrations);
    case "scripts": return json(scripts);
    case "scripts/all/logs": return json({logs: scripts.filter(item => item.running)
      .flatMap(item => logs[item.name].map(text => ({scriptName: item.name, text})))});
    case "env": return json(envFiles);
    case "dependencies": return json({...packages,operation});
    case "webhooks/received": return json({webhooks:inbox});
    case "env/audit": {
      const keys = new Set(envFiles.flatMap(file=>Object.keys(file.variables)));
      const parityMismatches = [...keys].map(key=>({key,missingIn:envFiles.filter(f=>!Object.hasOwn(f.variables,key)).map(f=>f.fileName)})).filter(x=>x.missingIn.length);
      return json({gitIgnored:true,parityMismatches});
    }
    case "env/scanner": {
      const alerts=envFiles.flatMap(f=>Object.entries(f.variables).filter(([,v])=>!v).map(([key])=>({key,file:f.fileName,message:"Empty value",type:"warning"})));
      return json({alerts,score:alerts.length?85:100,grade:alerts.length?"B":"A"});
    }
    case "docker/containers": return json({containers});
  }
  if (path.startsWith("db/tables/")) return json(Object.keys(tables));
  if (path.startsWith("db/schema/")) return json({tables: schema});
  if (path.startsWith("db/migrations/")) return json({content: changes[Number(path.split("/")[2])-1]?.[1]});
  if (path.endsWith("/logs")) return json({logs: logs[path.split("/").at(-2)!] ?? []});
  return denied();
}
