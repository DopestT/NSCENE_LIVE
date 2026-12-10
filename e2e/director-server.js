// Static server with byte ranges for dist/.
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','dist');
const types={'.html':'text/html','.js':'text/javascript','.mp4':'video/mp4','.m4a':'audio/mp4','.json':'application/json'};
module.exports=http.createServer((q,r)=>{
  let f=path.join(root,path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,'index.html');
  const size=fs.statSync(f).size, m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');
  const h={'Content-Type':types[path.extname(f)]||'application/octet-stream','Accept-Ranges':'bytes'};
  let a=0,b=size-1;
  if(m){a=+m[1]; if(m[2]) b=Math.min(+m[2],size-1); h['Content-Range']=`bytes ${a}-${b}/${size}`;}
  h['Content-Length']=b-a+1; r.writeHead(m?206:200,h); fs.createReadStream(f,{start:a,end:b}).pipe(r);
});
