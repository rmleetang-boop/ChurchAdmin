import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { TRPCError } from "@trpc/server";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const exec = promisify(execFile);
let busy = false;
// One file per VM, bounded CPU, memory, output and lifetime. No shell or original file names.
export async function readReport(file:Buffer) {
  const pdf=file.subarray(0,5).toString()==="%PDF-";
  const image=file.subarray(0,8).toString("hex")==="89504e470d0a1a0a"||file.subarray(0,3).toString("hex")==="ffd8ff";
  if((!pdf&&!image)||file.length>6*1024*1024)throw new TRPCError({code:"BAD_REQUEST",message:"Choose a PDF, PNG or JPEG up to 6 MB."});
  if(busy)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"A document is being read. Please retry shortly."});
  busy=true;
  let dir="";
  try{
    dir=await mkdtemp(join(tmpdir(),"report-"));
    await writeFile(join(dir,"source"),file,{mode:0o600});
    const run=async(...args:string[])=>(await exec("prlimit",["--as=268435456","--cpu=10","--fsize=16777216","--",...args],{
      cwd:dir,timeout:14000,maxBuffer:512000,env:{PATH:"/usr/bin:/bin",OMP_THREAD_LIMIT:"1",HOME:dir}
    })).stdout.trim();
    const scan=(path:string)=>run("tesseract",path,"stdout","-l","eng","--psm","6");
    const pages:string[]=[];
    if(!pdf) pages.push(await scan("source"));
    else {
      const count=Number((await run("pdfinfo","source")).match(/^Pages:\s+(\d+)/m)?.[1]);
      if(!count||count>5)throw new TRPCError({code:"BAD_REQUEST",message:"Use a PDF containing one to five pages."});
      for(let i=1;i<=count;i++){
        const range=["-f",String(i),"-l",String(i)];
        const text=await run("pdftotext",...range,"-layout","source","-");
        if(text.length>=12)pages.push(text);
        else{
          await run("pdftoppm",...range,"-singlefile","-scale-to","2000","-gray","source","page");
          pages.push(await scan("page.pgm"));
        }
      }
    }
    const result=pages.join("\n").trim();
    if(!result)throw Error();
    return result.slice(0,40000);
  }catch(e){
    if(e instanceof TRPCError)throw e;
    throw new TRPCError({code:"BAD_REQUEST",message:"Unable to read the document. Try a clear photo or an unlocked PDF."});
  }finally{
    busy=false;
    if(dir)await rm(dir,{force:true,recursive:true});
  }
}
