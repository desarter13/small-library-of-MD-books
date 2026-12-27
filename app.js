(function(){
'use strict';
var config=window.LIBRARY_CONFIG||{},books=[],activeBook=null,fontSize=18,wide=false,saveTimer=null;
var home=document.getElementById('home-view'),reader=document.getElementById('reader-view'),grid=document.getElementById('book-grid'),search=document.getElementById('search-input'),empty=document.getElementById('empty-state');
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function urlFor(book){return new URL('./'+String(book.file_path||'').split('/').map(encodeURIComponent).join('/'),document.baseURI).href;}
function plural(n){if(n%10===1&&n%100!==11)return'книга';if([2,3,4].indexOf(n%10)!==-1&&[12,13,14].indexOf(n%100)===-1)return'книги';return'книг';}
function render(){
 var q=(search.value||'').trim().toLocaleLowerCase('ru');
 var filtered=books.filter(function(b){return[b.title,b.author,b.description,b.category].join(' ').toLocaleLowerCase('ru').indexOf(q)!==-1;});
 document.getElementById('book-count').textContent=String(filtered.length);
 document.getElementById('book-count-label').textContent=plural(filtered.length);
 empty.hidden=filtered.length!==0;
 if(!filtered.length){grid.innerHTML='';return;}
 grid.innerHTML=filtered.map(function(b){
  var title=esc(b.title),author=esc(b.author||'Автор не указан'),desc=esc(b.description||'Текст для вдумчивого чтения.'),category=esc(b.category||'Книга'),year=b.year?' · '+esc(b.year):'',url=esc(urlFor(b)),id=esc(b.id);
  return'<article class="book-card"><div class="cover-area"><div class="cover-book"><div class="cover-kicker">ПОЛКА · КОЛЛЕКЦИЯ</div><div class="cover-title">'+title+'</div><div class="cover-author">'+author+'</div></div></div><div class="book-card-body"><div class="book-category">'+category+year+'</div><h3>'+title+'</h3><p class="book-author">'+author+'</p><p class="book-description">'+desc+'</p><div class="book-card-actions"><button class="read-button" type="button" data-open-book="'+id+'">Читать книгу →</button><a class="download-link" href="'+url+'" download>Скачать .md ↓</a></div></div></article>';
 }).join('');
}
async function loadFallback(){
 try{var r=await fetch('./data/books.json',{cache:'no-store'});if(!r.ok)throw new Error('catalog unavailable');books=await r.json();}
 catch(e){books=[{id:'domashnyaya-tserkov',title:'Домашняя церковь, исполняющая волю Бога',author:'Чхе Ён Ги',year:2010,description:'Книга о библейских основаниях домашней церкви, её жизни, служении и ученичестве.',category:'Экклесиология',file_path:'Домашняя_церковь_исполняющая_волю_Бога.md'}];}
 document.getElementById('catalog-status').textContent='Каталог загружен из файлов GitHub.';
 render();route();
}
async function loadBooks(){
 if(!config.SUPABASE_URL||!config.SUPABASE_PUBLISHABLE_KEY||config.SUPABASE_PUBLISHABLE_KEY==='YOUR_SUPABASE_PUBLISHABLE_KEY'){await loadFallback();return;}
 try{
  var endpoint=config.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/books?select=id,title,author,description,year,language,category,file_path,is_published&is_published=eq.true&order=sort_order.asc,title.asc';
  // Never let an unavailable Supabase request leave the catalogue in a permanent loading state.
  var controller=new AbortController(),timeout=setTimeout(function(){controller.abort();},8000),response;
  try{response=await fetch(endpoint,{headers:{apikey:config.SUPABASE_PUBLISHABLE_KEY,Accept:'application/json'},signal:controller.signal});}
  finally{clearTimeout(timeout);}
  if(!response.ok)throw new Error('Supabase returned '+response.status);
  var data=await response.json();if(!Array.isArray(data))throw new Error('Invalid catalog response');
  // An empty remote catalog must not hide books already committed to GitHub.
  if(data.length===0)throw new Error('Supabase catalog is empty');
  books=data;document.getElementById('catalog-status').textContent='Каталог синхронизирован с Supabase.';render();route();
 }catch(e){console.warn('Supabase catalog unavailable; using GitHub catalog.',e);await loadFallback();document.getElementById('catalog-status').textContent='Supabase пока недоступен — показан резервный каталог из GitHub.';}
}
function openBook(id){var b=books.find(function(x){return x.id===id;});if(!b)return;if(location.hash!=='#read/'+encodeURIComponent(id))location.hash='read/'+encodeURIComponent(id);else showReader(b);}
function route(){var m=location.hash.match(/^#read\/(.+)$/);if(m){var id=decodeURIComponent(m[1]),b=books.find(function(x){return x.id===id;});if(b)showReader(b);else showHome();}else showHome();}
function showHome(){activeBook=null;home.hidden=false;reader.hidden=true;document.body.classList.remove('reader-dark');document.title='Полка — небольшая библиотека';window.scrollTo(0,0);}
async function showReader(book){
 activeBook=book;home.hidden=true;reader.hidden=false;document.body.classList.remove('reader-dark');
 document.getElementById('reader-title').textContent=book.title;
 document.getElementById('reader-byline').textContent=[book.author,book.year].filter(Boolean).join(' · ');
 var dl=document.getElementById('reader-download');dl.href=urlFor(book);dl.setAttribute('download',String(book.file_path).split('/').pop());
 document.getElementById('reader-content').innerHTML='<div class="loading-card"><span class="loader"></span> Открываем книгу…</div>';
 document.getElementById('reader-toc').innerHTML='';document.title=book.title+' — Полка';
 try{
  var response=await fetch(urlFor(book));if(!response.ok)throw new Error('Не удалось загрузить файл книги ('+response.status+')');
  var source=await response.text();if(!window.marked||!window.DOMPurify)throw new Error('Не удалось загрузить Markdown-библиотеку. Проверьте подключение к интернету.');
  source=source.replace(/^\uFEFF/,'').replace(/^#\s+\*\*Оглавление\*\*\s*\n[\s\S]*?(?=^#\s)/m,'');
  var html=window.marked.parse(source,{gfm:true,breaks:false}),content=document.getElementById('reader-content');
  content.innerHTML=window.DOMPurify.sanitize(html);
  // Markdown image and link paths are relative to the source book file, not the website root.
  content.querySelectorAll('img[src],a[href]').forEach(function(el){
   var attr=el.tagName==='IMG'?'src':'href',value=el.getAttribute(attr);
   if(!value||/^(?:[a-z][a-z0-9+.-]*:|\\/\\/|#)/i.test(value))return;
   try{el.setAttribute(attr,new URL(value,urlFor(book)).href);}catch(ignore){}
  });
  buildToc(content);applySettings();
  var saved=Number(localStorage.getItem('polka-progress-'+book.id)||0);
  requestAnimationFrame(function(){window.scrollTo(0,Math.min(saved,document.documentElement.scrollHeight));updateProgress();});
 }catch(e){document.getElementById('reader-content').innerHTML='<div class="reader-error"><h2>Не удалось открыть книгу</h2><p>'+esc(e.message)+'</p><a href="'+esc(urlFor(book))+'">Открыть исходный файл</a></div>';}
}
function slug(t){return t.toLocaleLowerCase('ru').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')||'section';}
function buildToc(content){
 var hs=Array.from(content.querySelectorAll('h1,h2,h3')),used={},nav=document.getElementById('reader-toc');
 hs.forEach(function(h,i){var base=slug(h.textContent);used[base]=(used[base]||0)+1;h.id='section-'+i+'-'+base+(used[base]>1?'-'+used[base]:'');
  var a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent;a.className='level-'+h.tagName.slice(1);
  a.addEventListener('click',function(e){e.preventDefault();h.scrollIntoView({behavior:'smooth',block:'start'});});nav.appendChild(a);
 });
 content.querySelectorAll('a[href^="http"]').forEach(function(a){a.target='_blank';a.rel='noopener noreferrer';});
}
function applySettings(){var c=document.getElementById('reader-content');c.style.fontSize=fontSize+'px';document.querySelector('.reader-layout').classList.toggle('wide-layout',wide);document.getElementById('width-toggle').setAttribute('aria-pressed',String(wide));}
function updateProgress(){
 if(!activeBook||reader.hidden)return;var max=document.documentElement.scrollHeight-window.innerHeight,p=max>0?Math.max(0,Math.min(100,window.scrollY/max*100)):0;
 document.getElementById('reader-progress-fill').style.width=p+'%';
 if(saveTimer)clearTimeout(saveTimer);saveTimer=setTimeout(function(){if(activeBook)localStorage.setItem('polka-progress-'+activeBook.id,String(window.scrollY));},350);
 var hs=Array.from(document.querySelectorAll('#reader-content h1,#reader-content h2,#reader-content h3')),current=null;
 hs.forEach(function(h){if(h.getBoundingClientRect().top<140)current=h.id;});
 document.querySelectorAll('#reader-toc a').forEach(function(a){a.classList.toggle('active',!!current&&a.hash==='#'+current);});
}
grid.addEventListener('click',function(e){var b=e.target.closest('[data-open-book]');if(b)openBook(b.getAttribute('data-open-book'));});
search.addEventListener('input',render);
document.getElementById('clear-search').addEventListener('click',function(){search.value='';render();search.focus();});
document.getElementById('back-to-library').addEventListener('click',function(){location.hash='';});
document.getElementById('reader-back-bottom').addEventListener('click',function(){location.hash='';});
document.getElementById('font-smaller').addEventListener('click',function(){fontSize=Math.max(14,fontSize-1);applySettings();});
document.getElementById('font-larger').addEventListener('click',function(){fontSize=Math.min(26,fontSize+1);applySettings();});
document.getElementById('width-toggle').addEventListener('click',function(){wide=!wide;applySettings();});
document.getElementById('theme-toggle').addEventListener('click',function(){document.body.classList.toggle('reader-dark');});
window.addEventListener('hashchange',route);window.addEventListener('scroll',updateProgress,{passive:true});
loadBooks();
})();