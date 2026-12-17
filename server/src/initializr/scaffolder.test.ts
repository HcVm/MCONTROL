import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {scaffoldProject, type ScaffoldOptions} from './scaffolder';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'mcontrol-templates-'));
const options:ScaffoldOptions={projectName:'sample',outputPath:root,language:'typescript',template:'react',autoInitGit:false,dbType:'postgres'};
afterAll(()=>fs.rmSync(root,{recursive:true,force:true}));
test('never replaces an existing project',()=>{
 const target=path.join(root,'README.md');
 fs.writeFileSync(target,'existing file');
 expect(()=>scaffoldProject(options)).toThrow(/empty directory/);
 expect(fs.readFileSync(target,'utf8')).toBe('existing file');
});
test('rejects mismatched templates before writing',()=>{
 expect(()=>scaffoldProject({...options,template:'django'})).toThrow(/template/);
});
test.each([
 ['typescript','react','package.json'], ['typescript','vue','package.json'], ['typescript','next','package.json'],
 ['typescript','nest','package.json'], ['typescript','express','package.json'],
 ['python','fastapi','requirements.txt'], ['python','django','requirements.txt'], ['python','flask','requirements.txt'],
 ['go','gin','go.mod'], ['go','fiber','go.mod'], ['rust','axum','Cargo.toml'], ['rust','actix','Cargo.toml'],
 ['csharp','dotnet','sample.csproj'], ['ruby','rails','Gemfile'], ['java','springboot','pom.xml']
] as const)('creates %s %s in a fresh directory',(language,template,manifest)=>{
 const outputPath=path.join(root,template);
 scaffoldProject({...options,outputPath,language,template});
 for (const name of [manifest,'README.md','.gitignore','supabase/migrations']) expect(fs.existsSync(path.join(outputPath,name))).toBe(true);
});