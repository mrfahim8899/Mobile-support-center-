/* Additive category poster wall. Existing product/cart/checkout scripts are untouched. */
(function(){
  function addVisualWall(){
    if(document.getElementById("storeVisualWall")) return;
    const promo=document.getElementById("promoCarousel");
    if(!promo) return;
    const section=document.createElement("section");
    section.className="store-visual-wall";
    section.id="storeVisualWall";
    section.setAttribute("aria-label","Mobile accessories poster gallery");
    section.innerHTML='<div class="visual-heading"><div><h2>এক্সেসরিজ কালেকশন</h2><div class="visual-sub">আপনার প্রতিদিনের প্রযুক্তির সঙ্গী — এক জায়গায়</div></div><a class="btn primary" href="#products">সব প্রোডাক্ট দেখুন</a></div><div class="store-visual-grid"><a class="store-visual-card feature" href="#products"><div><strong>আপনার পছন্দের টেক এক্সেসরিজ</strong><span>Shop smart. Stay connected.</span></div></a><a class="store-visual-card" href="#products"><div><strong>Earbuds & Audio</strong><span>শুনুন আরও পরিষ্কারভাবে</span></div></a><a class="store-visual-card" href="#products"><div><strong>Power & Charging</strong><span>চার্জ থাকুক সারাদিন</span></div></a><a class="store-visual-card" href="#products"><div><strong>Headphones</strong><span>আরামদায়ক অডিও অভিজ্ঞতা</span></div></a><a class="store-visual-card" href="#products"><div><strong>Phone Essentials</strong><span>প্রয়োজনীয় সব স্মার্ট গিয়ার</span></div></a></div>';
    promo.insertAdjacentElement("afterend",section);
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",addVisualWall,{once:true});
  else addVisualWall();
})();