(() => {
"use strict";
const $=id=>document.getElementById(id),table=$("productsTable"),wrap=$("mscProductTableWrap");
if(!table||!wrap)return;
const tabs=$("mscProductTabs"),search=$("mscProductSearch"),cat=$("mscProductCategoryFilter"),grid=$("mscProductGrid"),bar=$("mscBulkBar"),count=$("mscSelectedCount");
let tab="all",view="list",selected=new Set(),items=[];
const txt=e=>(e?.innerText||e?.textContent||"").trim();
const safe=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rows=()=>[...table.querySelectorAll("tr")].filter(r=>r.querySelector(".msc-product-select"));
function read(){return rows().map(row=>({row,id:row.querySelector(".msc-product-select").value,name:txt(row.cells[2]),category:txt(row.cells[3]),status:txt(row.cells[9]).toLowerCase(),image:row.cells[1]?.querySelector("img")?.src||"",date:txt(row.cells[5]),price:txt(row.cells[6]),sale:txt(row.cells[7]),stock:txt(row.cells[8]),actions:row.cells[10]?.innerHTML||""}));}
function match(x){const q=search.value.trim().toLocaleLowerCase();return (!q||x.name.toLocaleLowerCase().includes(q)||x.id.toLocaleLowerCase().includes(q))&&(!cat.value||x.category===cat.value)&&(tab==="all"||(tab==="active"&&["published","inactive","out of stock"].includes(x.status))||(tab==="drafts"&&x.status==="draft")||(tab==="archived"&&x.status==="archived"));}
function draw(){
items=read();const cats=[...new Set(items.map(x=>x.category).filter(Boolean))].sort();const old=cat.value;
cat.innerHTML='<option value="">সব ক্যাটাগরি</option>'+cats.map(x=>'<option value="'+safe(x)+'">'+safe(x)+'</option>').join("");if(cats.includes(old))cat.value=old;
const specs=[["all","All"],["active","Active"],["drafts","Drafts"],["archived","Archived"]];
tabs.innerHTML=specs.map(([id,label])=>{const n=id==="all"?items.length:id==="active"?items.filter(x=>["published","inactive","out of stock"].includes(x.status)).length:id==="drafts"?items.filter(x=>x.status==="draft").length:items.filter(x=>x.status==="archived").length;return '<button type="button" class="msc-product-tab" data-tab="'+id+'" role="tab" aria-selected="'+(tab===id)+'">'+label+' <span>'+n+'</span></button>';}).join("");
const visible=items.filter(match);items.forEach(x=>x.row.hidden=!visible.includes(x));
grid.innerHTML=visible.map(x=>'<article class="msc-product-card"><input class="msc-card-check msc-product-select" type="checkbox" value="'+safe(x.id)+'" '+(selected.has(x.id)?"checked":"")+'><img src="'+safe(x.image)+'" alt="'+safe(x.name)+'"><h3>'+safe(x.name)+'</h3><p>'+safe(x.category)+' · #'+safe(x.id)+'</p><p>'+safe(x.date)+'</p><p>'+safe(x.price)+' → <b>'+safe(x.sale)+'</b></p><p>'+safe(x.stock)+' · '+safe(x.status)+'</p><div class="msc-card-actions">'+x.actions+'</div></article>').join("")||'<p class="muted">এই ফিল্টারে কোনো পণ্য নেই।</p>';
const visibleIds=visible.map(x=>x.id);selected=new Set([...selected].filter(id=>items.some(x=>x.id===id)));
table.querySelectorAll(".msc-product-select").forEach(cb=>cb.checked=selected.has(cb.value));
const selectAll=$("mscSelectAllProducts");selectAll.checked=visibleIds.length>0&&visibleIds.every(id=>selected.has(id));selectAll.indeterminate=visibleIds.some(id=>selected.has(id))&&!selectAll.checked;
count.textContent=selected.size+" selected";bar.classList.toggle("hidden",!selected.size);
grid.classList.toggle("hidden",view!=="grid");wrap.classList.toggle("hidden",view!=="list");
document.querySelectorAll("[data-product-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.productView===view)));
}
tabs.addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(b){tab=b.dataset.tab;draw();}});
search.addEventListener("input",draw);cat.addEventListener("change",draw);
document.querySelectorAll("[data-product-view]").forEach(b=>b.addEventListener("click",()=>{view=b.dataset.productView;draw();}));
function selectChange(e){const cb=e.target.closest(".msc-product-select");if(!cb)return;cb.checked?selected.add(cb.value):selected.delete(cb.value);draw();}
table.addEventListener("change",selectChange);grid.addEventListener("change",selectChange);
$("mscSelectAllProducts").addEventListener("change",e=>{items.filter(match).forEach(x=>e.target.checked?selected.add(x.id):selected.delete(x.id));draw();});
$("mscBulkClose").onclick=()=>{selected.clear();draw();};
function exportCsv(list){const data=[["Image URL","Name","Category","ID","Created","Price","Selling price","Stock","Status"],...list.map(x=>[x.image,x.name,x.category,x.id,x.date,x.price,x.sale,x.stock,x.status])];const blob=new Blob(["\uFEFF"+data.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="mobile-service-center-selected-products.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$("mscBulkExport").onclick=()=>exportCsv(items.filter(x=>selected.has(x.id)));
$("mscBulkDelete").onclick=()=>{const ids=[...selected];if(ids.length&&confirm("আপনি কি নিশ্চিতভাবে "+ids.length+"টি নির্বাচিত পণ্য স্থায়ীভাবে মুছে ফেলতে চান?")){document.dispatchEvent(new CustomEvent("msc:bulk-delete",{detail:{ids}}));selected.clear();}};
const modal=$("mscBulkEditModal"),close=()=>modal.classList.add("hidden");
$("mscBulkEdit").onclick=()=>{if(selected.size===1){const id=[...selected][0];rows().find(r=>r.querySelector(".msc-product-select")?.value===id)?.querySelector("[data-edit]")?.click();return;}$("mscBulkCategory").value="";$("mscBulkStatus").value="";modal.classList.remove("hidden");};
["mscBulkEditClose","mscBulkEditCancel"].forEach(id=>$(id).onclick=close);
modal.addEventListener("click",e=>{if(e.target===modal)close();});
$("mscBulkEditSave").onclick=()=>{const category=$("mscBulkCategory").value.trim(),productStatus=$("mscBulkStatus").value;if(!category&&!productStatus){alert("কমপক্ষে Category অথবা Status পরিবর্তন নির্বাচন করুন।");return;}document.dispatchEvent(new CustomEvent("msc:bulk-edit",{detail:{ids:[...selected],category,productStatus}}));close();selected.clear();};
const observer=new MutationObserver(draw);observer.observe(table,{childList:true,subtree:true});
document.addEventListener("msc:products-changed",draw);
grid.addEventListener("click",e=>{
  const b=e.target.closest("[data-edit],[data-stock],[data-del]");if(!b)return;
  const attr=b.hasAttribute("data-edit")?"data-edit":b.hasAttribute("data-stock")?"data-stock":"data-del";
  const id=b.getAttribute(attr);
  const source=rows().find(r=>r.querySelector(".msc-product-select")?.value===id);
  source?.querySelector("["+attr+'="'+CSS.escape(id)+'"]')?.click();
  setTimeout(draw,80);
});

draw();
})();