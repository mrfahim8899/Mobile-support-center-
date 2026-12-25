/* Uniform-size automatic category banner carousel. Existing store/cart/checkout flows remain untouched. */
(function(){
  const items=[
    {title:"আপনার পছন্দের টেক এক্সেসরিজ",sub:"Shop smart. Stay connected."},
    {title:"Earbuds & Audio",sub:"শুনুন আরও পরিষ্কারভাবে"},
    {title:"Power & Charging",sub:"চার্জ থাকুক সারাদিন"},
    {title:"Headphones",sub:"আরামদায়ক অডিও অভিজ্ঞতা"},
    {title:"Phone Essentials",sub:"প্রয়োজনীয় সব স্মার্ট গিয়ার"}
  ];
  function addVisualWall(){
    if(document.getElementById("storeVisualWall")) return;
    const promo=document.getElementById("promoCarousel");
    if(!promo) return;
    const section=document.createElement("section");
    section.className="store-visual-wall";
    section.id="storeVisualWall";
    section.setAttribute("aria-label","স্বয়ংক্রিয় এক্সেসরিজ ব্যানার");
    section.innerHTML='<div class="visual-heading"><div><h2>এক্সেসরিজ কালেকশন</h2><div class="visual-sub">আপনার প্রতিদিনের প্রযুক্তির সঙ্গী — এক জায়গায়</div></div><a class="btn primary" href="#products">সব প্রোডাক্ট দেখুন</a></div><div class="store-visual-grid" aria-live="polite">'+items.map((item,i)=>'<a class="store-visual-card '+(i===0?'feature':'')+(i===0?' active':'')+'" data-visual-slide="'+i+'" href="#products" '+(i===0?'':'hidden')+'><div><strong>'+item.title+'</strong><span>'+item.sub+'</span></div></a>').join('')+'</div><div class="store-visual-controls" aria-label="ব্যানার নিয়ন্ত্রণ">'+items.map((_,i)=>'<button type="button" class="store-visual-dot '+(i===0?'active':'')+'" data-visual-dot="'+i+'" aria-label="ব্যানার '+(i+1)+'" aria-pressed="'+(i===0?'true':'false')+'"></button>').join('')+'</div>';
    promo.insertAdjacentElement("afterend",section);
    const slides=[...section.querySelectorAll("[data-visual-slide]")];
    const dots=[...section.querySelectorAll("[data-visual-dot]")];
    let index=0,timer=null;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function show(next){
      index=(next+slides.length)%slides.length;
      slides.forEach((slide,i)=>{slide.hidden=i!==index;slide.classList.toggle("active",i===index)});
      dots.forEach((dot,i)=>{dot.classList.toggle("active",i===index);dot.setAttribute("aria-pressed",String(i===index))});
    }
    function stop(){if(timer){clearInterval(timer);timer=null}}
    function start(){stop();if(reduced||slides.length<2||document.hidden)return;timer=setInterval(()=>show(index+1),4500)}
    dots.forEach(dot=>dot.addEventListener("click",()=>{show(Number(dot.dataset.visualDot)||0);start()}));
    section.addEventListener("mouseenter",stop);
    section.addEventListener("mouseleave",start);
    section.addEventListener("focusin",stop);
    section.addEventListener("focusout",e=>{if(!section.contains(e.relatedTarget))start()});
    document.addEventListener("visibilitychange",()=>document.hidden?stop():start());
    show(0);start();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",addVisualWall,{once:true});
  else addVisualWall();
})();