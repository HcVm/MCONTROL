import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

export interface ScaffoldOptions {
  projectName: string;
  outputPath: string; // Target directory path, e.g. "D:/PROYECTS/new-app"
  language: 'typescript' | 'python' | 'go' | 'rust' | 'csharp' | 'java' | 'ruby';
  template: 'react' | 'express' | 'next' | 'nest' | 'vue' | 'fastapi' | 'django' | 'flask' | 'fiber' | 'gin' | 'axum' | 'actix' | 'dotnet' | 'springboot' | 'rails';
  dbType: 'postgres' | 'mysql' | 'mongodb' | 'sqlite';
  autoInitGit: boolean;
  gitBranchFormat?: 'single' | 'triple';
}

export function scaffoldProject(options: ScaffoldOptions): string | undefined {
  const choices:Record<string,string[]> = {
    typescript:['react','vue','express','next','nest'], python:['fastapi','django','flask'],
    go:['fiber','gin'],rust:['axum','actix'],csharp:['dotnet'],java:['springboot'],ruby:['rails']
  };
  if (!Object.hasOwn(choices,options.language) || !choices[options.language].includes(options.template)) throw new Error('Invalid template for language');
  if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(options.projectName)) throw new Error('Use a simple project name starting with a letter');
  if (!path.isAbsolute(options.outputPath)) throw new Error('Use an absolute output path');
  const targetDir = path.resolve(options.outputPath);
  
  const entry = fs.lstatSync(targetDir,{throwIfNoEntry:false});
  if (entry && (!entry.isDirectory() || fs.readdirSync(targetDir).length)) throw new Error('Choose a new or empty directory');
  if (!entry) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  // 1. Create Base Gitignore
  const gitignoreContent = `node_modules/
dist/
build/
bin/
obj/
.env
__pycache__/
*.pyc
*.log
.venv/
target/
.gradle/
`;
  fs.writeFileSync(path.join(targetDir, '.gitignore'), gitignoreContent, 'utf-8');

  // 2. Create Base README
  let runInstructions = '';
  if (options.template === 'react' || options.template === 'express' || options.template === 'next' || options.template === 'nest' || options.template === 'vue') {
    runInstructions = `### Installation
\`\`\`bash
pnpm install
\`\`\`

### Start Development Server
\`\`\`bash
pnpm run dev
\`\`\``;
  } else if (options.template === 'fastapi') {
    runInstructions = `### Installation
Create a virtual environment and install requirements:
\`\`\`bash
python -m venv .venv
# On Windows:
.venv\\Scripts\\activate
# On Unix/macOS:
source .venv/bin/activate

pip install -r requirements.txt
\`\`\`

### Start Development Server
\`\`\`bash
uvicorn app.main:app --reload
\`\`\``;
  } else if (options.template === 'django') {
    runInstructions = `### Installation
Create a virtual environment and install dependencies:
\`\`\`bash
python -m venv .venv
# On Windows:
.venv\\Scripts\\activate
# On Unix/macOS:
source .venv/bin/activate

pip install -r requirements.txt
# Set DJANGO_SECRET_KEY in your environment before running Django.
python manage.py migrate
\`\`\`

### Start Development Server
\`\`\`bash
python manage.py runserver 8000
\`\`\``;
  } else if (options.template === 'flask') {
    runInstructions = `### Installation
Create a virtual environment and install dependencies:
\`\`\`bash
python -m venv .venv
# On Windows:
.venv\\Scripts\\activate
# On Unix/macOS:
source .venv/bin/activate

pip install -r requirements.txt
\`\`\`

### Start Development Server
\`\`\`bash
python app.py
\`\`\``;
  } else if (options.template === 'fiber' || options.template === 'gin') {
    runInstructions = `### Start Development Server
\`\`\`bash
go run main.go
\`\`\``;
  } else if (options.template === 'axum' || options.template === 'actix') {
    runInstructions = `### Start Development Server
\`\`\`bash
cargo run
\`\`\``;
  } else if (options.template === 'dotnet') {
    runInstructions = `### Start Development Server
\`\`\`bash
dotnet run
\`\`\``;
  } else if (options.template === 'springboot') {
    runInstructions = `### Start Development Server (using Maven wrapper)
\`\`\`bash
./mvnw spring-boot:run
\`\`\``;
  } else if (options.template === 'rails') {
    runInstructions = `### Start Development Server
\`\`\`bash
bundle install
rails server -p 8000
\`\`\``;
  }

  const readmeContent = `# ${options.projectName}

Generated via MCONTROL Initializer.

## Technical Configuration
- **Language**: ${options.language}
- **Template**: ${options.template}
- **Database**: ${options.dbType}

## Running the project
${runInstructions}
`;
  fs.writeFileSync(path.join(targetDir, 'README.md'), readmeContent, 'utf-8');

  // 3. Create migrations folder structure for Mission Control
  const migrationsPath = path.join(targetDir, 'supabase', 'migrations');
  fs.mkdirSync(migrationsPath, { recursive: true });
  
  // Write a mock starter migration
  const starterMigrationContent = `-- Starter migration for ${options.projectName}
CREATE TABLE IF NOT EXISTS starter_config (
  key VARCHAR(255) PRIMARY KEY,
  value TEXT
);
`;
  fs.writeFileSync(path.join(migrationsPath, '20260617001_starter_config.sql'), starterMigrationContent, 'utf-8');

  // 4. Generate template files based on selection
  if (options.template === 'react') {
    scaffoldReact(targetDir, options);
  } else if (options.template === 'express') {
    scaffoldExpress(targetDir, options);
  } else if (options.template === 'next') {
    scaffoldNext(targetDir, options);
  } else if (options.template === 'nest') {
    scaffoldNest(targetDir, options);
  } else if (options.template === 'vue') {
    scaffoldVue(targetDir, options);
  } else if (options.template === 'fastapi') {
    scaffoldFastAPI(targetDir, options);
  } else if (options.template === 'django') {
    scaffoldDjango(targetDir, options);
  } else if (options.template === 'flask') {
    scaffoldFlask(targetDir, options);
  } else if (options.template === 'fiber') {
    scaffoldGoFiber(targetDir, options);
  } else if (options.template === 'gin') {
    scaffoldGoGin(targetDir, options);
  } else if (options.template === 'axum') {
    scaffoldRustAxum(targetDir, options);
  } else if (options.template === 'actix') {
    scaffoldRustActix(targetDir, options);
  } else if (options.template === 'dotnet') {
    scaffoldDotNetWebApi(targetDir, options);
  } else if (options.template === 'springboot') {
    scaffoldSpringBoot(targetDir, options);
  } else if (options.template === 'rails') {
    scaffoldRailsApi(targetDir, options);
  }

  // 5. Auto Init Git
  if (options.autoInitGit) {
    try {
      if (options.gitBranchFormat === 'triple') {
        execSync('git init && git branch -M main && git add . && git commit -m "Initial scaffold via MCONTROL Initializer" && git branch pre && git branch dev && git checkout dev', { cwd: targetDir });
      } else {
        execSync('git init && git branch -M main && git add . && git commit -m "Initial scaffold via MCONTROL Initializer"', { cwd: targetDir });
      }
    } catch (err) {
      return 'Git setup did not finish. Check Git installation and identity.';
    }
  }
}

function scaffoldReact(dir: string, options: ScaffoldOptions) {
  const packageJson = {
    name: options.projectName.toLowerCase().replace(/\s+/g, '-'),
    private: true,
    version: "0.0.0",
    type: "module",
    scripts: {
      "dev": "vite",
      "build": "tsc && vite build",
      "preview": "vite preview"
    },
    dependencies: {
      "react": "^19.0.0",
      "react-dom": "^19.0.0"
    },
    devDependencies: {
      "typescript": "^5.0.0",
      "vite": "^6.0.0",
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0"
    }
  };
  
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf-8');

  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });
  
  fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${options.projectName}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'main.tsx'), `import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)`, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'App.tsx'), `import React from 'react';

export default function App() {
  return (
    <div style={{ fontFamily: 'sans-serif', padding: '40px', textAlign: 'center' }}>
      <h1>${options.projectName}</h1>
      <p>Scaffolded via MCONTROL Initializer.</p>
    </div>
  );
}`, 'utf-8');
}

function scaffoldExpress(dir: string, options: ScaffoldOptions) {
  const packageJson = {
    name: options.projectName.toLowerCase().replace(/\s+/g, '-'),
    version: "1.0.0",
    main: "dist/index.js",
    scripts: {
      "build": "tsc",
      "start": "node dist/index.js",
      "dev": "ts-node-dev --respawn --transpile-only src/index.ts"
    },
    dependencies: {
      "express": "^4.19.0",
      "cors": "^2.8.5",
      "dotenv": "^16.4.5"
    },
    devDependencies: {
      "typescript": "^5.0.0",
      "ts-node-dev": "^2.0.0",
      "@types/express": "^4.17.0",
      "@types/cors": "^2.8.5",
      "@types/node": "^20.0.0"
    }
  };

  if (options.dbType === 'postgres') (packageJson.dependencies as any)['pg'] = '^8.11.0';
  if (options.dbType === 'mysql') (packageJson.dependencies as any)['mysql2'] = '^3.9.0';
  if (options.dbType === 'mongodb') (packageJson.dependencies as any)['mongodb'] = '^6.5.0';

  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf-8');

  const tsconfig = {
    compilerOptions: {
      target: "ES2022",
      module: "commonjs",
      outDir: "./dist",
      rootDir: "./src",
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true
    }
  };
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf-8');

  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  let dbConnectorCode = 'export const connectDb = async () => { console.log("Memory Database active."); };';
  if (options.dbType === 'postgres') {
    dbConnectorCode = `import { Pool } from 'pg';
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const connectDb = async () => {
  await pool.connect();
  console.log("PostgreSQL Connected!");
};`;
  } else if (options.dbType === 'mongodb') {
    dbConnectorCode = `import { MongoClient } from 'mongodb';
export const client = new MongoClient(process.env.DATABASE_URL || 'mongodb://localhost:27017');
export const connectDb = async () => {
  await client.connect();
  console.log("MongoDB Connected!");
};`;
  }

  fs.writeFileSync(path.join(srcDir, 'db.ts'), dbConnectorCode, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'index.ts'), `import express from 'express';
import cors from 'cors';
import { connectDb } from './db';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: "Hello from ${options.projectName} API" });
});

const PORT = process.env.PORT || 8000;
connectDb().then(() => {
  app.listen(PORT, () => {
    console.log("Server running on port " + PORT);
  });
});`, 'utf-8');

  fs.writeFileSync(path.join(dir, '.env'), `PORT=8000
DATABASE_URL=
`, 'utf-8');
}

function scaffoldFastAPI(dir: string, options: ScaffoldOptions) {
  fs.writeFileSync(path.join(dir, 'requirements.txt'), `fastapi>=0.110.0
uvicorn>=0.28.0
sqlalchemy>=2.0.0
${options.dbType === 'postgres' ? 'psycopg2-binary>=2.9.0' : ''}
${options.dbType === 'mysql' ? 'pymysql>=1.1.0' : ''}
${options.dbType === 'mongodb' ? 'pymongo>=4.6.0' : ''}
`, 'utf-8');

  const appDir = path.join(dir, 'app');
  fs.mkdirSync(appDir, { recursive: true });

  fs.writeFileSync(path.join(appDir, '__init__.py'), '', 'utf-8');
  fs.writeFileSync(path.join(appDir, 'main.py'), `from fastapi import FastAPI

app = FastAPI(title="${options.projectName}")

@app.get("/")
def read_root():
    return {"message": "Hello from FastAPI inside ${options.projectName}"}
`, 'utf-8');
}

function scaffoldGoFiber(dir: string, options: ScaffoldOptions) {
  const modContent = `module ${options.projectName.toLowerCase().replace(/\s+/g, '-')}

go 1.21
`;
  fs.writeFileSync(path.join(dir, 'go.mod'), modContent, 'utf-8');

  fs.writeFileSync(path.join(dir, 'main.go'), `package main

import (
	"log"
	"github.com/gofiber/fiber/v2"
)

func main() {
	app := fiber.New()

	app.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"message": "Hello from Go Fiber app",
		})
	})

	log.Fatal(app.Listen(":8000"))
}
`, 'utf-8');
}

function scaffoldRustAxum(dir: string, options: ScaffoldOptions) {
  const cargoToml = `[package]
name = "${options.projectName.toLowerCase().replace(/\s+/g, '-')}"
version = "0.1.0"
edition = "2021"

[dependencies]
axum = "0.7"
tokio = { version = "1.0", features = ["full"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tower-http = { version = "0.5", features = ["cors"] }
`;
  fs.writeFileSync(path.join(dir, 'Cargo.toml'), cargoToml, 'utf-8');

  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  fs.writeFileSync(path.join(srcDir, 'main.rs'), `use axum::{routing::get, Json, Router};
use std::net::SocketAddr;
use serde_json::{json, Value};

#[tokio::main]
async fn main() {
    let app = Router::new().route("/", get(handler));
    
    let addr = SocketAddr::from(([127, 0, 0, 1], 8000));
    println!("Rust Axum server listening on {}", addr);
    
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn handler() -> Json<Value> {
    Json(json!({ "message": "Hello from Axum inside ${options.projectName}" }))
}
`, 'utf-8');
}

function scaffoldDotNetWebApi(dir: string, options: ScaffoldOptions) {
  const projectNameFormatted = options.projectName.replace(/\s+/g, '');
  const csprojContent = `<Project Sdk="Microsoft.NET.Sdk.Web">

  <PropertyGroup>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>

</Project>
`;
  fs.writeFileSync(path.join(dir, `${projectNameFormatted}.csproj`), csprojContent, 'utf-8');

  fs.writeFileSync(path.join(dir, 'Program.cs'), `var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/", () => new { Message = "Hello from .NET Web API" });

app.Run("http://localhost:8000");
`, 'utf-8');
}

function scaffoldSpringBoot(dir: string, options: ScaffoldOptions) {
  const pomXml = `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
	xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
	<modelVersion>4.0.0</modelVersion>
	<parent>
		<groupId>org.springframework.boot</groupId>
		<artifactId>spring-boot-starter-parent</artifactId>
		<version>3.2.0</version>
		<relativePath/>
	</parent>
	<groupId>com.example</groupId>
	<artifactId>${options.projectName.toLowerCase().replace(/\s+/g, '-')}</artifactId>
	<version>0.0.1-SNAPSHOT</version>
	<name>${options.projectName}</name>
	<description>Generated Spring Boot template</description>
	<properties>
		<java.version>17</java.version>
	</properties>
	<dependencies>
		<dependency>
			<groupId>org.springframework.boot</groupId>
			<artifactId>spring-boot-starter-web</artifactId>
		</dependency>
	</dependencies>
</project>
`;
  fs.writeFileSync(path.join(dir, 'pom.xml'), pomXml, 'utf-8');

  const javaSrcDir = path.join(dir, 'src', 'main', 'java', 'com', 'example', 'demo');
  fs.mkdirSync(javaSrcDir, { recursive: true });

  fs.writeFileSync(path.join(javaSrcDir, 'DemoApplication.java'), `package com.example.demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class DemoApplication {

	public static void main(String[] args) {
		SpringApplication.run(DemoApplication.class, args);
	}

	@GetMapping("/")
	public String hello() {
		return "{\\"message\\":\\"Hello from Spring Boot\\"}";
	}
}
`, 'utf-8');
}

function scaffoldRailsApi(dir: string, options: ScaffoldOptions) {
  fs.writeFileSync(path.join(dir, 'Gemfile'), `source 'https://rubygems.org'
git_source(:github) { |repo| "https://github.com/#{repo}.git" }

gem 'rails', '~> 7.1.0'
gem 'puma', '~> 6.0'
gem 'sqlite3', '~> 1.4'
`, 'utf-8');

  const configDir = path.join(dir, 'config');
  fs.mkdirSync(configDir, { recursive: true });

  fs.writeFileSync(path.join(configDir, 'application.rb'), `require_relative "boot"
require "rails"
require "active_model/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "action_controller/railtie"

Bundler.require(*Rails.groups)

module RailsApp
  class Application < Rails::Application
    config.load_defaults 7.1
    config.api_only = true
  end
end
`, 'utf-8');

  fs.writeFileSync(path.join(configDir, 'boot.rb'), `ENV["BUNDLE_GEMFILE"] ||= File.expand_path("../Gemfile", __dir__)
require "bundler/setup"
`, 'utf-8');

  fs.writeFileSync(path.join(configDir, 'routes.rb'), `Rails.application.routes.draw do
  root to: proc { [200, {}, ['{"message":"Hello from Rails API"}']] }
end
`, 'utf-8');
}

function scaffoldNext(dir: string, options: ScaffoldOptions) {
  const packageJson = {
    name: options.projectName.toLowerCase().replace(/\s+/g, '-'),
    version: "0.1.0",
    private: true,
    scripts: {
      "dev": "next dev",
      "build": "next build",
      "start": "next start"
    },
    dependencies: {
      "next": "^15.1.0",
      "react": "^19.0.0",
      "react-dom": "^19.0.0"
    },
    devDependencies: {
      "typescript": "^5.0.0",
      "@types/node": "^20.0.0",
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0"
    }
  };
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf-8');

  const tsconfig = {
    compilerOptions: {
      target: "es5",
      lib: ["dom", "dom.iterable", "esnext"],
      allowJs: true,
      skipLibCheck: true,
      strict: true,
      forceConsistentCasingInFileNames: true,
      noEmit: true,
      esModuleInterop: true,
      module: "esnext",
      moduleResolution: "node",
      resolveJsonModule: true,
      isolatedModules: true,
      jsx: "preserve",
      incremental: true,
      plugins: [{ name: "next" }],
      paths: {
        "@/*": ["./*"]
      }
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"]
  };
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf-8');

  fs.writeFileSync(path.join(dir, 'next.config.js'), `/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
};
module.exports = nextConfig;`, 'utf-8');

  const appDir = path.join(dir, 'app');
  fs.mkdirSync(appDir, { recursive: true });

  fs.writeFileSync(path.join(appDir, 'layout.tsx'), `import React from 'react';

export const metadata = {
  title: '${options.projectName}',
  description: 'Generated by MCONTROL Initializer',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'sans-serif', margin: 0, background: '#0a0a0a', color: '#ededed' }}>
        {children}
      </body>
    </html>
  );
}`, 'utf-8');

  fs.writeFileSync(path.join(appDir, 'page.tsx'), `import React from 'react';

export default function Home() {
  return (
    <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <h1>Welcome to ${options.projectName}</h1>
      <p style={{ color: '#888' }}>Powered by Next.js & MCONTROL Initializer</p>
    </main>
  );
}`, 'utf-8');
}

function scaffoldNest(dir: string, options: ScaffoldOptions) {
  const packageJson = {
    name: options.projectName.toLowerCase().replace(/\s+/g, '-'),
    version: "0.0.1",
    private: true,
    scripts: {
      "build": "nest build",
      "start": "nest start",
      "dev": "nest start --watch"
    },
    dependencies: {
      "@nestjs/common": "^10.0.0",
      "@nestjs/core": "^10.0.0",
      "@nestjs/platform-express": "^10.0.0",
      "reflect-metadata": "^0.1.13",
      "rxjs": "^7.8.1"
    },
    devDependencies: {
      "@nestjs/cli": "^10.0.0",
      "@nestjs/schematics": "^10.0.0",
      "@types/node": "^20.0.0",
      "typescript": "^5.0.0"
    }
  };
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf-8');

  const tsconfig = {
    compilerOptions: {
      module: "commonjs",
      declaration: true,
      removeComments: true,
      emitDecoratorMetadata: true,
      experimentalDecorators: true,
      allowSyntheticDefaultImports: true,
      target: "ES2021",
      sourceMap: true,
      outDir: "./dist",
      baseUrl: "./",
      incremental: true,
      skipLibCheck: true,
      strictNullChecks: false,
      noImplicitAny: false,
      strictBindCallApply: false,
      forceConsistentCasingInFileNames: false,
      noFallthroughCasesInSwitch: false
    }
  };
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf-8');

  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  fs.writeFileSync(path.join(srcDir, 'main.ts'), `import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  await app.listen(8000);
  console.log('NestJS server running on http://localhost:8000');
}
bootstrap();`, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'app.module.ts'), `import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}`, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'app.controller.ts'), `import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): { message: string } {
    return { message: this.appService.getHello() };
  }
}`, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'app.service.ts'), `import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello from NestJS within ${options.projectName}';
  }
}`, 'utf-8');
}

function scaffoldVue(dir: string, options: ScaffoldOptions) {
  const packageJson = {
    name: options.projectName.toLowerCase().replace(/\s+/g, '-'),
    private: true,
    version: "0.0.0",
    type: "module",
    scripts: {
      "dev": "vite",
      "build": "vue-tsc && vite build",
      "preview": "vite preview"
    },
    dependencies: {
      "vue": "^3.4.0"
    },
    devDependencies: {
      "@vitejs/plugin-vue": "^5.0.0",
      "typescript": "^5.0.0",
      "vite": "^5.0.0",
      "vue-tsc": "^2.0.0"
    }
  };
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf-8');

  fs.writeFileSync(path.join(dir, 'vite.config.ts'), `import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
})`, 'utf-8');

  const tsconfig = {
    compilerOptions: {
      target: "ESNext",
      useDefineForClassFields: true,
      module: "ESNext",
      lib: ["ESNext", "DOM", "DOM.Iterable"],
      skipLibCheck: true,
      moduleResolution: "bundler",
      allowImportingTsExtensions: true,
      resolveJsonModule: true,
      isolatedModules: true,
      noEmit: true,
      jsx: "preserve",
      strict: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noImplicitReturns: true,
      noFallthroughCasesInSwitch: true
    },
    include: ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.tsx", "src/**/*.vue"]
  };
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf-8');

  fs.writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${options.projectName}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>`, 'utf-8');

  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  fs.writeFileSync(path.join(srcDir, 'main.ts'), `import { createApp } from 'vue'
import App from './App.vue'

createApp(App).mount('#app')`, 'utf-8');

  fs.writeFileSync(path.join(srcDir, 'App.vue'), `<template>
  <div style="font-family: sans-serif; padding: 40px; text-align: center; color: #333;">
    <h1>{{ title }}</h1>
    <p>Scaffolded via MCONTROL Initializer with Vite & Vue.</p>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'App',
  data() {
    return {
      title: '${options.projectName}'
    }
  }
})
</script>`, 'utf-8');
}

function scaffoldDjango(dir: string, options: ScaffoldOptions) {
  const projName = options.projectName.toLowerCase().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  
  fs.writeFileSync(path.join(dir, 'requirements.txt'), `django>=5.0.0
djangorestframework>=3.14.0
${options.dbType === 'postgres' ? 'psycopg2-binary>=2.9.0' : ''}
${options.dbType === 'mysql' ? 'pymysql>=1.1.0' : ''}
`, 'utf-8');

  fs.writeFileSync(path.join(dir, 'manage.py'), `#!/usr/bin/env python
import os
import sys

def main():
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', '${projName}.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)

if __name__ == '__main__':
    main()`, 'utf-8');

  const appDir = path.join(dir, projName);
  fs.mkdirSync(appDir, { recursive: true });

  fs.writeFileSync(path.join(appDir, '__init__.py'), '', 'utf-8');
  
  fs.writeFileSync(path.join(appDir, 'wsgi.py'), `import os
from django.core.wsgi import get_wsgi_application
os.environ.setdefault('DJANGO_SETTINGS_MODULE', '${projName}.settings')
application = get_wsgi_application()`, 'utf-8');

  fs.writeFileSync(path.join(appDir, 'urls.py'), `from django.contrib import admin
from django.urls import path
from django.http import JsonResponse

def home(request):
    return JsonResponse({"message": "Hello from Django REST inside ${options.projectName}"})

urlpatterns = [
    path('', home),
]`, 'utf-8');

  fs.writeFileSync(path.join(appDir, 'settings.py'), `import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
import os
SECRET_KEY = os.environ['DJANGO_SECRET_KEY']
DEBUG = True
ALLOWED_HOSTS = ['*']

INSTALLED_APPS = [
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'rest_framework',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
]

ROOT_URLCONF = '${projName}.urls'
WSGI_APPLICATION = '${projName}.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

USE_TZ = True
`, 'utf-8');
}

function scaffoldFlask(dir: string, options: ScaffoldOptions) {
  fs.writeFileSync(path.join(dir, 'requirements.txt'), `flask>=3.0.0
flask-cors>=4.0.0
${options.dbType === 'postgres' ? 'psycopg2-binary>=2.9.0' : ''}
${options.dbType === 'mysql' ? 'pymysql>=1.1.0' : ''}
${options.dbType === 'mongodb' ? 'pymongo>=4.6.0' : ''}
`, 'utf-8');

  fs.writeFileSync(path.join(dir, 'app.py'), `from flask import Flask, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

@app.route("/")
def index():
    return jsonify({"message": "Hello from Flask inside ${options.projectName}"})

if __name__ == "__main__":
    app.run(port=8000, debug=True)
`, 'utf-8');
}

function scaffoldGoGin(dir: string, options: ScaffoldOptions) {
  const modContent = `module ${options.projectName.toLowerCase().replace(/\s+/g, '-')}

go 1.21
`;
  fs.writeFileSync(path.join(dir, 'go.mod'), modContent, 'utf-8');

  fs.writeFileSync(path.join(dir, 'main.go'), `package main

import (
	"github.com/gin-gonic/gin"
)

func main() {
	r := gin.Default()
	r.GET("/", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"message": "Hello from Go Gin inside ${options.projectName}",
		})
	})
	r.Run(":8000")
}
`, 'utf-8');
}

function scaffoldRustActix(dir: string, options: ScaffoldOptions) {
  const cargoToml = `[package]
name = "${options.projectName.toLowerCase().replace(/\s+/g, '-')}"
version = "0.1.0"
edition = "2021"

[dependencies]
actix-web = "4"
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
`;
  fs.writeFileSync(path.join(dir, 'Cargo.toml'), cargoToml, 'utf-8');

  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  fs.writeFileSync(path.join(srcDir, 'main.rs'), `use actix_web::{get, web, App, HttpServer, Responder, Result};
use serde::Serialize;

#[derive(Serialize)]
struct Response {
    message: String,
}

#[get("/")]
async fn index() -> Result<impl Responder> {
    let response = Response {
        message: "Hello from Rust Actix-web inside ${options.projectName}".to_string(),
    };
    Ok(web::Json(response))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    println!("Rust Actix-web server running on http://127.0.0.1:8000");
    HttpServer::new(|| {
        App::new().service(index)
    })
    .bind(("127.0.0.1", 8000))?
    .run()
    .await
}
`, 'utf-8');
}
