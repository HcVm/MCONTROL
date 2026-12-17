// Demo builds use the same React screens, with no connection to the host daemon.
const environments = Object.fromEntries(["local", "staging", "production"].map(name => [
  name, { db: { type: "postgres", connectionString: "" }, apiUrl: "https://" + name + ".example.invalid" }
]));
const project = { projectName: "Tienda Demo", gitRepoPath: "/demo/store", migrationsPath: "/demo/db", environments };
const scripts = [
  { name: "dev", command: "vite", running: true },
  { name: "test", command: "vitest", running: false },
  { name: "build", command: "vite build", running: false }
];
const containers = [
  { id: "demo-postgres", name: "store-db", image: "postgres:16", status: "Up", ports: "5432" },
  { id: "demo-cache", name: "store-cache", image: "redis:7", status: "Stopped", ports: "6379" }
];
const migrations = ["Crear catálogo", "Añadir existencias", "Índice del catálogo"].map((name, i) => ({
  id: "00" + (i+1), name, fileName: name + ".sql", type: "sql",
  environments: Object.fromEntries(Object.keys(environments).map((key,j) => [
    key, { status: i + j < 3 ? "applied" : "pending" }
  ]))
}));
const sql = ["CREATE TABLE products (id integer PRIMARY KEY, name text);",
  "ALTER TABLE products ADD COLUMN stock integer DEFAULT 0;", "CREATE INDEX by_name ON products (name);"];
const branches = ["main", "feature/catalog"];
let current = "main";
const now = new Date().toISOString();
const envFile = {fileName:".env.demo",filePath:"/demo/store/.env.demo",variables:{APP_NAME:"Tienda",MODE:"demo"}};
const products = [{ id: 1, name: "Agenda", stock: 25 }, { id: 2, name: "Cuaderno", stock: 14 }];

export async function demoRequest(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const path = url.pathname.replace(/^\/api\/(projects\/0\/)?/, "");
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  const json = Response.json.bind(Response);
  const denied = () => json({error:"Operación no disponible en la cuenta demo"}, {status: 422});
  if (init?.method && init.method !== "GET") {
    if (path === "env" && body.fileName === envFile.fileName && body.variables) {
      envFile.variables = body.variables;
    } else if (path === "db/migrations/apply") {
      const row = migrations.find(item => item.id === body.migrationId);
      if (!row || !Object.hasOwn(row.environments,body.environment)) return denied();
      row.environments[body.environment].status = "applied";
    } else if (path === "git/checkout" && branches.includes(body.branch)) {
      current = body.branch;
    } else if (path === "git/branches" && body.name && !branches.includes(body.name)) {
      branches.push(body.name);
    } else if (path === "scripts/run" || path === "scripts/stop") {
      const script = scripts.find(item => item.name === body.scriptName);
      if (!script) return denied();
      script.running = path === "scripts/run";
    } else if (path.startsWith("docker/containers/") && path.endsWith("/action")) {
      const container = containers.find(item => item.id === path.split("/")[2]);
      if (!container) return denied();
      container.status = body.action === "stop" ? "Stopped" : "Up";
    } else if (path.startsWith("db/query/") && /^select\s+\*\s+from\s+"?products"?/i.test(body.query || body.sql)) {
      return json({columns:Object.keys(products[0]), rows:products});
    } else return denied();
    return json({success:true});
  }
  switch (path) {
    case "projects": return json([project]);
    case "system/diagnostics": return json({cpuLoad:18,cpuCount:8,memoryUsage:25,usedMemoryGB:4,totalMemoryGB:16,systemUptime:7200,activeProcesses:[]});
    case "health": return json(Object.fromEntries(Object.keys(environments).map(name => [
      name, {db:{connected:true,latencyMs:12},api:{status:"healthy",latencyMs:45}}
    ])));
    case "git/status": return json({currentBranch:current,isClean:false,modifiedFiles:["src/catalog.ts"],createdFiles:[],conflictedFiles:[]});
    case "git/branches": return json(branches.map(name => ({name,isCurrent:name===current,ahead:0,behind:0,lastCommitHash:"efa1234",lastCommitMessage:"Actualizar catálogo",lastCommitAuthor:"Demo",lastCommitDate:now})));
    case "git/log": return json([{hash:"efa1234",author_name:"Demo",date:now,message:"Actualizar catálogo"}]);
    case "git/file-diff":
    case "git/diff": return json({diff:"@@ -1 +1 @@\n-const stock = 10;\n+const stock = 12;"});
    case "git/stash":
    case "git/tags":
    case "git/pulls":
    case "git/submodules": return json([]);
    case "db/migrations": return json(migrations);
    case "scripts": return json(scripts);
    case "scripts/all/logs": return json({logs:scripts.filter(item=>item.running).map(item=>({scriptName:item.name,text:"Demo · proceso activo"}))});
    case "env": return json([envFile]);
    case "dependencies": return json({dependencies:{react:"19.2.6"},devDependencies:{vite:"8.0.0"}});
    case "docker/containers": return json({containers});
  }
  if (path.startsWith("db/tables/")) return json(["products"]);
  if (path.startsWith("db/migrations/")) return json({content:sql[Number(path.split("/")[2])-1]});
  if (path.endsWith("/logs")) return json({logs:["Demo · Registro de ejemplo"]});
  return denied();
}
