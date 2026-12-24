
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const nav = $("nav"), productsPage = $("productsPage");
  if (!nav || !productsPage) return;
  const make = (tag, cls, text) => { const el=document.createElement(tag); if(cls)el.className=cls; if(text!==undefined)el.textContent=text; return el; };
  const existing = new Map([...nav.querySelectorAll(":scope > button[data-page]")].map(b=>[b.dataset.page,b]));
  const specs = [
    ["dashboard","Home","⌂"],["orders","Orders","▤"],["products","Products","▣"],["customers","Customers","♙"],["feedback","Content","▤"],
    ["finances","Finances","৳"],["analytics","Analytics","▥"],["marketing","Marketing","✦"],["discounts","Discounts","％"],["repairs","Repair bookings","⚒"]
  ];
  const createNavButton = (id,label,icon) => {
    let b=existing.get(id);
    if(!b){b=make("button");b.dataset.page=id;}
    b.type="button";b.dataset.page=id;b.dataset.icon=icon;b.removeAttribute("data-i18n");b.replaceChildren();
    const span=make("span","msc-nav-text",label);b.append(span);
    if(id==="orders"){const badge=make("span","msc-nav-badge");badge.id="mscOrdersBadge";badge.textContent="0";b.append(badge);}
    return b;
  };
  const section = (label) => make("div","msc-nav-label",label);
  const shop = make("button","msc-shop-switch");shop.type="button";shop.setAttribute("aria-expanded","false");
  const logo=make("img");logo.src="./logo.png";logo.alt="";
  const shopCopy=make("span");shopCopy.append(make("b","","Mobile Service Center"),make("small","","Shop workspace"));
  const chevron=make("span","","⌄");shop.append(logo,shopCopy,chevron);
  const shopMenu=make("div","msc-shop-menu");shopMenu.append(make("button","","Store settings"));
  shopMenu.querySelector("button").type="button";shopMenu.querySelector("button").dataset.page="appControl";
  const mainButtons=specs.filter(x=>x[0]!=="repairs").map(x=>createNavButton(...x));
  const marketingWrap=make("div","msc-marketing-wrap");
  const marketingBtn=mainButtons.find(b=>b.dataset.page==="marketing");
  marketingBtn.setAttribute("aria-expanded","false");
  const sub=make("div","msc-nav-submenu");sub.id="mscMarketingSubmenu";
  const overview=make("button","","Marketing overview");overview.type="button";overview.dataset.page="marketing";sub.append(overview);
  marketingWrap.append(marketingBtn,sub);
  const channelsLabel=section("SALES CHANNELS");
  const channels=[
    ["onlineStore","Online Store","↗"],["pointOfSale","Point of Sale","▣"],["shopChannel","Shop","⌂"]
  ].map(([id,label,icon])=>createNavButton(id,label,icon));
  const repairs=createNavButton("repairs","Repair bookings","⚒");
  const footer=make("div","msc-nav-footer");
  footer.append(createNavButton("settings","Settings","⚙"),createNavButton("appControl","App Control & Store Settings","⚙"));
  nav.replaceChildren(shop,shopMenu,section("MAIN"),...mainButtons.slice(0,7),marketingWrap,mainButtons[8],repairs,channelsLabel,...channels,make("div","msc-nav-spacer"),footer);
  shop.addEventListener("click",()=>{const open=shopMenu.classList.toggle("open");shop.setAttribute("aria-expanded",String(open));});
  marketingBtn.addEventListener("click",()=>{const open=sub.classList.toggle("open");marketingBtn.setAttribute("aria-expanded",String(open));});
  const pageNames={
    finances:["Finances","আর্থিক সারাংশের জন্য আলাদা মডিউল এখনো যুক্ত নেই। বর্তমান Orders & Payments এবং Dashboard অপরিবর্তিত আছে।"],
    analytics:["Analytics","বিশ্লেষণ প্যানেল পরবর্তী ধাপে যুক্ত হবে। বর্তমান Dashboard-এর লাইভ পরিসংখ্যান অক্ষত আছে।"],
    marketing:["Marketing","Marketing-এর পূর্ণ কার্যকারিতা পরবর্তী ধাপে যুক্ত হবে।"],
    discounts:["Discounts","Discounts ম্যানেজমেন্ট এখনো যুক্ত নেই।"],
    onlineStore:["Online Store","Online Store চ্যানেলের সংযোগ/সেটিংস পরবর্তী ধাপে যুক্ত হবে।"],
    pointOfSale:["Point of Sale","Point of Sale-এর কার্যকারিতা পরবর্তী ধাপে যুক্ত হবে।"],
    shopChannel:["Shop","Shop চ্যানেলের সেটিংস পরবর্তী ধাপে যুক্ত হবে।"]
  };
  for(const [id,[title,description]] of Object.entries(pageNames)){
    if($(id+"Page"))continue;
    const panel=make("section","page hidden msc-placeholder-page");panel.id=id+"Page";
    panel.append(make("h2","",title),make("p","",description));
    const note=make("small","muted","Layout is ready; no sample records or fake actions are enabled.");
    panel.append(note);$("appView").querySelector(".content").insertBefore(panel,$("globalStatus"));
  }
  const top=$("appView").querySelector(".content");
  const topbar=$("appView").querySelector(".content");
  const oldHeader=document.querySelector("header.top");
  if(oldHeader){
    const tools=oldHeader.querySelector(".toolbar");
    if(tools){
      const toggle=make("button","msc-icon-btn msc-mobile-menu-toggle","☰");toggle.type="button";toggle.setAttribute("aria-label","Toggle navigation");toggle.title="Toggle sidebar";
      toggle.addEventListener("click",()=>{if(innerWidth<=850)document.body.classList.toggle("msc-sidebar-open");else document.body.classList.toggle("msc-sidebar-collapsed");});
      const searchWrap=make("div","msc-global-search");const search=make("input");search.type="search";search.placeholder="Search products, orders, customers…";search.setAttribute("aria-label","Global search");search.id="mscGlobalSearch";searchWrap.append(search);tools.prepend(searchWrap);tools.prepend(toggle);
      const notificationWrap=make("div","msc-notification-wrap");const notification=make("button","msc-icon-btn","🔔");notification.type="button";notification.setAttribute("aria-label","Notifications");notification.title="Notifications";
      const panel=make("div","msc-notification-panel");panel.id="mscNotificationPanel";panel.append(make("b","","Notifications"),make("p","","Loading current order and repair alerts…"));
      notification.addEventListener("click",()=>{panel.classList.toggle("open");profilePanel.classList.remove("open");});
      notificationWrap.append(notification,panel);tools.append(notificationWrap);
      const profileWrap=make("div","msc-profile-wrap");const profile=make("button","msc-profile-btn");profile.type="button";
      const avatar=make("span","msc-avatar","A");const profileText=make("span");const email=($("email")?.value||"").trim();const displayName=email.includes("@")?email.split("@")[0]:"Admin";
      profileText.append(make("b","",displayName),make("small","","Administrator"));
      profile.append(avatar,profileText);
      const profilePanel=make("div","msc-profile-panel");profilePanel.id="mscProfilePanel";profilePanel.append(make("b","","Administrator"),make("p","muted",email||"Admin account"));
      profile.addEventListener("click",()=>{profilePanel.classList.toggle("open");panel.classList.remove("open");});
      profileWrap.append(profile,profilePanel);tools.append(profileWrap);
      document.addEventListener("click",e=>{if(!notificationWrap.contains(e.target))panel.classList.remove("open");if(!profileWrap.contains(e.target))profilePanel.classList.remove("open");if(innerWidth<=850&&!nav.contains(e.target)&&!toggle.contains(e.target))document.body.classList.remove("msc-sidebar-open");});
    }
  }
  const productHead=productsPage.querySelector(":scope > .section-head");
  if(productHead){
    const title=productHead.querySelector("h2");
    if(title){title.textContent="Products";title.classList.add("msc-products-title");}
    const intro=make("div","msc-page-intro");
    const copy=make("div");copy.append(make("h2","","Products"),make("p","","Manage your product catalogue, inventory and product information."));
    const actions=productHead.querySelector(".toolbar");
    const exportBtn=make("button","msc-export-btn","↓ Export");exportBtn.type="button";exportBtn.id="mscExportProductsBtn";
    exportBtn.addEventListener("click",()=>{
      const rows=[...$("productsTable").querySelectorAll("tr")];
      const header=["Image URL","Name","Category","Product ID","Created","Price","Selling price","Stock","Status"];
      const data=[header,...rows.map(tr=>[tr.cells[1]?.querySelector("img")?.src||"",tr.cells[2]?.innerText.replace(/\s+/g," ").trim()||"",tr.cells[3]?.innerText||"",tr.cells[4]?.innerText||"",tr.cells[5]?.innerText||"",tr.cells[6]?.innerText||"",tr.cells[7]?.innerText||"",tr.cells[8]?.innerText||"",tr.cells[9]?.innerText||""])];
      if(rows.length===0){window.showAdminToast?.("Export করার মতো কোনো পণ্য নেই।","update");return;}
      const csv=data.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
      const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=make("a");a.href=url;a.download="mobile-service-center-products.csv";a.click();URL.revokeObjectURL(url);
    });
    if(actions)actions.prepend(exportBtn);
    const statGrid=make("div","msc-product-stats");statGrid.id="mscProductStats";
    const statSpecs=[["Total Products","mscStatProducts","0"],["Total Revenue","mscStatRevenue","৳0"],["Total Orders","mscStatOrders","0"],["Customers","mscStatCustomers","0"]];
    for(const [label,id,initial] of statSpecs){
      const card=make("article","msc-product-stat");const head=make("div","msc-product-stat-head");head.append(make("span","",label));
      const menuBtn=make("button","msc-stat-menu-btn","⋯");menuBtn.type="button";menuBtn.setAttribute("aria-label",label+" options");
      const menu=make("div","msc-stat-menu","Last 7 days · historical comparison unavailable");menuBtn.addEventListener("click",()=>menu.classList.toggle("open"));head.append(menuBtn);card.append(head,make("strong","",initial));
      const foot=make("div","msc-stat-foot");foot.append(make("span","msc-stat-change","— %"),make("span","","Last 7 days"));card.append(foot,menu);statGrid.append(card);card.dataset.stat=id;
    }
    intro.append(copy,actions||make("div"));productHead.replaceWith(intro);intro.after(statGrid);
    const syncStats=()=>{
      const vals=[$("productCount")?.textContent||"0",$("totalRevenue")?.textContent||"৳0",$("orderCount")?.textContent||"0",$("customerCount")?.textContent||"0"];
      statSpecs.forEach(([,id],i)=>{const card=statGrid.querySelector('[data-stat="'+id+'"]');if(card)card.querySelector("strong").textContent=vals[i];});
      const unseen=Number(($("bottomOrderBadge")?.textContent||"0").replace("+",""))||0;
      const badge=$("mscOrdersBadge");if(badge){badge.textContent=unseen>99?"99+":String(unseen);badge.hidden=unseen===0;}
      const notificationPanel=$("mscNotificationPanel");
      if(notificationPanel){notificationPanel.replaceChildren(make("b","","Notifications"),make("p","",unseen?unseen+" new/unread orders need review.":"No new orders are waiting."),make("p","",(($("bottomRepairBadge")?.textContent||"0")!=="0")?$("bottomRepairBadge").textContent+" repair bookings need review.":"No new repair alerts."));}
    };
    const observer=new MutationObserver(syncStats);["productCount","totalRevenue","orderCount","customerCount","bottomOrderBadge","bottomRepairBadge"].forEach(id=>{if($(id))observer.observe($(id),{childList:true,subtree:true,characterData:true,attributes:true});});
    syncStats();
  }
  const search=$("mscGlobalSearch");
  search?.addEventListener("input",()=>{
    const q=search.value.trim().toLocaleLowerCase();
    const targets=[
      ["products","productsTable"],["orders","ordersTable"],["customers","customersTable"],
      ["repairs","repairsTable"],["feedback","feedbackTable"]
    ];
    let firstMatch=null;
    for(const [pageId,tableId] of targets){
      const table=$(tableId);if(!table)continue;
      let matches=0;
      table.querySelectorAll("tbody tr").forEach(row=>{
        const match=!q||row.innerText.toLocaleLowerCase().includes(q);
        row.hidden=!match;if(q&&match)matches++;
      });
      if(q&&matches>0&&!firstMatch)firstMatch=pageId;
    }
    if(q&&firstMatch){
      const current=document.querySelector(".page:not(.hidden)");
      if(current?.id!==firstMatch+"Page")nav.querySelector('[data-page="'+firstMatch+'"]')?.click();
    }
  });
  document.addEventListener("click",e=>{
    const btn=e.target.closest("#nav [data-page],#mobileBottomNav [data-page]");
    if(btn){
      const id=btn.dataset.page;
      if(pageNames[id]||id==="marketing"){
        document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
        $(id+"Page")?.classList.remove("hidden");
        document.querySelectorAll("#nav [data-page],#mobileBottomNav [data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===id));
      }
      if(innerWidth<=850)document.body.classList.remove("msc-sidebar-open");
    }
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.body.classList.remove("msc-sidebar-open");$("mscNotificationPanel")?.classList.remove("open");$("mscProfilePanel")?.classList.remove("open");}});
  window.addEventListener("resize",()=>{if(innerWidth>850)document.body.classList.remove("msc-sidebar-open");});
})();
