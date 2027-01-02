/* Ajedrez Escolar · Service Worker (la versión está en VERSION)
   Guarda la app en el dispositivo para abrirla sin internet.
   Al publicar una versión nueva, cambia el número de VERSION.
   La versión nueva se instala solo cuando index.html ya trae el mismo número. */
var VERSION="1.6.15";
var BUILD="1083cb2e"; // 1.6.0: huella del contenido; si cambia sin subir VERSION, los aparatos se actualizan igual
var CACHE="torneo-suizo-p30-"+VERSION+"-"+BUILD;
var ARCHIVOS=["./","./index.html","./manifest.webmanifest","./icons/icon-192-v3.png","./icons/icon-512-v3.png","./icons/icon-maskable-512-v3.png","./icons/apple-touch-icon-v3.png","./icons/favicon-32-v3.png"];

// Instala solo si GitHub ya publicó todos los archivos de esta versión.
// Si index.html todavía es el anterior, la instalación falla y el navegador vuelve a intentar después.
self.addEventListener("install",function(e){
  e.waitUntil(Promise.all(ARCHIVOS.map(function(u){
    return fetch(new Request(u,{cache:"reload"})).then(function(r){
      if(!r.ok) throw new Error("No se pudo descargar "+u);
      return [u,r];
    });
  })).then(function(lista){
    var idx=lista.filter(function(x){return x[0]==="./index.html";})[0];
    return idx[1].clone().text().then(function(t){
      if(t.indexOf('var VERSION="'+VERSION+'"')<0||t.indexOf('var BUILD="'+BUILD+'"')<0) throw new Error("index.html todavía no es la versión "+VERSION);
      return caches.open(CACHE).then(function(c){
        return Promise.all(lista.map(function(x){return c.put(x[0],x[1]);}));
      });
    });
  }));
});
self.addEventListener("message",function(e){
  if(e.data==="activar") self.skipWaiting();
  else if(e.data==="version"&&e.ports&&e.ports[0]) e.ports[0].postMessage(VERSION); // 1.4.0: la app pregunta qué versión espera
});
self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k.indexOf("torneo-suizo-p30-")===0&&k!==CACHE;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
function guardar(clave,res){var cp=res.clone();caches.open(CACHE).then(function(c){c.put(clave,cp);});}
function pagina(req){
  return new Promise(function(resolve){
    var listo=false,red=null;
    var deCache=function(){return caches.match("./index.html").then(function(r){return r||caches.match("./");});};
    var t=setTimeout(function(){deCache().then(function(r){if(r&&!listo){listo=true;resolve(r);}});},3500);
    red=fetch(req).then(function(res){
      clearTimeout(t);
      if(res&&res.ok) guardar("./index.html",res);
      if(!listo){listo=true;resolve(res);}
    }).catch(function(){
      clearTimeout(t);
      deCache().then(function(r){if(!listo){listo=true;resolve(r||Response.error());}});
    });
  });
}
// 1.4.18: el manifiesto y los íconos se piden primero a internet (3 s); sin conexión se usa la copia. Así el teléfono ve el ícono nuevo.
var ICO=/(manifest\.webmanifest|\.png)$/;
function netFirst(req){
  var u=new URL(req.url);u.search="";var k=u.href;
  var red=fetch(k,{cache:"no-cache"}).then(function(r){if(r&&r.ok){var cp=r.clone();return caches.open(CACHE).then(function(c){return c.put(k,cp);}).then(function(){return r;});}throw 0;});
  var espera=new Promise(function(_,j){setTimeout(function(){j(0);},3000);});
  return Promise.race([red,espera]).catch(function(){
    return caches.open(CACHE).then(function(c){return c.match(k);}).then(function(r){return r||caches.match(req,{ignoreSearch:true});}).then(function(r){return r||Response.error();});
  });
}
self.addEventListener("fetch",function(e){
  var req=e.request;
  if(req.method!=="GET") return;
  if(req.cache==="no-store") return; // revisar versiones: siempre directo a internet
  var url=new URL(req.url);
  if(url.origin!==self.location.origin) return;
  if(req.mode!=="navigate"&&ICO.test(url.pathname)){e.respondWith(netFirst(req));return;}
  if(req.mode==="navigate"){e.respondWith(caches.open(CACHE).then(function(c){return c.match("./index.html");}).then(function(r){return r||pagina(req);}).catch(function(){return pagina(req);}));return;}
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(function(r){
    return r||fetch(req).then(function(res){if(res&&res.ok&&url.pathname.indexOf(new URL(self.registration.scope).pathname)===0) guardar(req,res);return res;});
  }));
});
