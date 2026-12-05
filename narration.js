/* Gemeinsame Logik für App und Audio-Erzeugung: Plan, Berechnung, Sprechtexte.
   Wird im Browser als window.Narr und in Node per require() genutzt. */
(function(root){
const PLAN=[
 {s:"BTC",n:"Bitcoin",lim:[36500,34739,31000,23961],fund:2,z:"Stufen 36,5k · 34,7k (aufgeladen) · 31k · 24k",g:"k"},
 {s:"ETH",n:"Ethereum",lim:[],g:"a"},{s:"SOL",n:"Solana",lim:[],g:"a"},{s:"LINK",n:"Chainlink",lim:[],g:"a"},{s:"ONDO",n:"Ondo",lim:[],g:"a"},
 {s:"SPX",n:"S&P 500 (Signal)",lim:[7000,6650],idx:true,g:"s"},
 {s:"ETF",n:"MSCI World ETF",lim:[],z:"4k sofort, Rest nach S&P-Signal",g:"s"},
 {s:"NVDA",n:"Nvidia",lim:[132,126,118],g:"s"},{s:"IONQ",n:"IonQ",lim:[27,23],g:"s"},
 {s:"GOOGL",n:"Alphabet",lim:[285,268],g:"s"},{s:"RGTI",n:"Rigetti",lim:[9.5,8],g:"s"},
 {s:"NKE",n:"Nike",lim:[33,30],g:"s"},{s:"HOOD",n:"Robinhood",lim:[62,55],g:"s"},{s:"COIN",n:"Coinbase",lim:[70,58],g:"s"}
];
const ALLOC=[["Bitcoin",55000],["Aktien",33000],["Altcoins",12000],["Trading",10000]];
const TZ="Europe/Berlin";
const fmt=(v,d=0)=>v==null||isNaN(v)?"–":Number(v).toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d});
const usd=(v,d)=>v==null||isNaN(v)?"–":fmt(v,d??(Math.abs(v)<100?2:0))+" $";
const pct=v=>v==null||isNaN(v)?"–":(v>0?"+":"")+fmt(v,1)+" %";
const say=(v,d=0)=>fmt(v,d).replace(/\./g," ");
const sayP=v=>(v>0?"plus ":v<0?"minus ":"")+fmt(Math.abs(v),1)+" Prozent";
const dayKey=(d=new Date())=>d.toLocaleDateString("sv-SE",{timeZone:TZ});
function calc(B,H){
  let inv=0,val=0,day=0;const rows=[];H=H||{};
  for(const a of PLAN){
    const pr=(B.prices||{})[a.s]||{},h=(H.items||{})[a.s]||{},q=+h.qty||0,c=+h.cost||0,p=pr.p!=null?+pr.p:null;
    const v=q&&p?q*p:0,pl=q&&p&&c?(p-c)*q:null,plp=q&&p&&c?(p/c-1)*100:null;
    if(q){inv+=q*c;val+=v;if(pr.c!=null)day+=v-v/(1+pr.c/100)}
    let st="",hit=false,dist=null;
    if(a.lim.length&&p!=null){const n=a.lim.filter(x=>p<=x).length,l=a.lim.find(x=>p>x);
      if(n){hit=true;st=n+" von "+a.lim.length+" Limits erreicht"}
      if(l){dist=(p/l-1)*100;st=(st?st+" · ":"")+"noch "+fmt(dist,1)+" % bis "+(a.idx?fmt(l):usd(l))}}
    else st=a.z||(a.g==="a"?"Altcoin-Topf, ohne Limit":"");
    let warn=false,warnAt=null,warnDist=null;
    if(a.fund!=null&&p!=null&&a.lim[a.fund]!=null){warnAt=a.lim[a.fund];warnDist=(p/warnAt-1)*100;if(warnDist<=10){warn=true;st="Geld nachladen! Stufe "+usd(warnAt,0)+" in "+fmt(Math.max(0,warnDist),1)+" % · "+st}}
    rows.push({a,p,c:pr.c,q,v,pl,plp,st,hit,dist,warn,warnAt,warnDist});
  }
  const cash=(+H.capital||0)-inv;
  return {rows,val,inv,cash,total:val+cash,pl:val-inv,day};
}
/* opts: {narrow:bool, now:Date, greeting:string|undefined} */
function narrate(B,H,A,opts){
  opts=opts||{};const now=opts.now||new Date(),k=calc(B,H),S=[];
  const g=opts.greeting||(()=>{const h=+now.toLocaleString("en-GB",{hour:"2-digit",hour12:false,timeZone:TZ});return h<11?"Guten Morgen":"Hallo"})();
  const nar=!!opts.narrow,L=nar?"oben":"links",R=nar?"unten":"rechts",Rc=nar?"Unten":"Rechts",Lc=nar?"Oben":"Links";
  const date=now.toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long",timeZone:TZ});
  S.push({id:"depot",scr:"R",t:"Dein Depot",k:usd(k.total,0)+" gesamt · "+(k.inv?"Plus/Minus "+usd(k.pl,0):"noch alles in Cash"),
    say:`${g} Mayo. Hier ist dein Briefing für ${date}. Schau mal nach ${R}, da ist dein Depot. `+(k.inv?`Dein Depot steht bei ${say(k.total)} Dollar, ${k.pl>=0?"im Plus mit "+say(k.pl):"im Minus mit "+say(-k.pl)} Dollar seit dem Kauf.`+(k.day?` Heute hat es sich um ${k.day>=0?"plus":"minus"} ${say(Math.abs(k.day))} Dollar bewegt.`:""):`Gekauft ist noch nichts. Deine ${say(k.cash)} Dollar liegen bereit und warten auf die Kauflimits.`)});
  const b=k.rows.find(r=>r.a.s==="BTC");
  if(b&&b.p!=null)S.push({id:"bitcoin",scr:"L",row:b,t:b.warn?"Bitcoin · Geld nachladen":"Bitcoin",k:usd(b.p,0)+(b.c!=null?" · "+pct(b.c)+" in 24 h":"")+" · aufgeladen bis "+usd(b.a.lim[b.a.fund-1],0),
    say:`Jetzt ${L}: Bitcoin steht bei ${say(b.p)} Dollar${b.c!=null?", "+sayP(b.c)+" in 24 Stunden":""}. `+(b.hit?"Damit ist deine Kaufzone erreicht. Prüf deine Kauforders.":`Bis zu deinem ersten Kauf bei etwa 36 500 Dollar fehlen noch ${fmt(b.dist,1)} Prozent.`)+(b.warn?` Achtung: Bitcoin ist nur noch ${fmt(b.warnDist,1)} Prozent über der Stufe bei ${say(b.warnAt)} Dollar, für die noch kein Geld bei Bitvavo liegt. Lade jetzt Geld vom Tagesgeld nach.`:"")});
  const st=k.rows.filter(r=>r.a.g==="s"&&r.a.lim.length&&r.p!=null&&!r.a.idx);
  const hits=st.filter(r=>r.hit),near=st.filter(r=>!r.hit&&r.dist<6).sort((x,y)=>x.dist-y.dist);
  const mv=st.filter(r=>r.c!=null).sort((x,y)=>y.c-x.c);
  if(st.length)S.push({id:"aktien",scr:"L",rows:st,t:"Aktien und Limits",k:hits.length+" im Kaufbereich · "+near.length+" knapp davor",
    say:`Und ${L} die Aktien. `+(mv.length>1?(mv[0].c<0?`Alle im Minus. Am wenigsten verloren hat ${mv[0].a.n} mit ${sayP(mv[0].c)}, am meisten ${mv[mv.length-1].a.n} mit ${sayP(mv[mv.length-1].c)}. `:`Am stärksten war ${mv[0].a.n} mit ${sayP(mv[0].c)}, ${mv[mv.length-1].a.n} am schwächsten mit ${sayP(mv[mv.length-1].c)}. `):"")+
      (hits.length?`Im Kaufbereich sind: ${hits.map(r=>r.a.n).join(", ")}. `:"")+
      (near.length?`Knapp davor: ${near.map(r=>r.a.n+" mit "+fmt(r.dist,1)+" Prozent Abstand").join(", ")}.`:(hits.length?"":"Noch kein Limit in Reichweite. Geduld zahlt sich hier aus."))});
  const rv=B.review;
  if(rv&&Array.isArray(rv.points)&&rv.points.length)S.push({id:"review",scr:"L",rv,t:rv.title||"Wochenanalyse",k:rv.kicker||"Rückblick und Ausblick",say:`${Lc} siehst du, wer in diesem Zeitraum gewonnen und verloren hat. `+rv.points.join(" ")});
  const an=(B.analysis||[]).length?B.analysis:(B.news||[]);
  S.push({id:"analyse",scr:"R",items:an,t:"Kurz-Analyse",k:"Was heute zählt",say:`${Rc} meine Kurz-Analyse. `+(an.length?an.join(" "):"Heute gibt es keine besonderen Meldungen.")});
  const ag=(A||[]).filter(x=>x.d===dayKey(now)).sort((a,b)=>(a.t||"").localeCompare(b.t||""));
  S.push({id:"tag",scr:"R",ag,t:"Dein Tag",k:ag.length?ag.length+" Einträge":"frei",say:`Und ${R} dein Tag. `+(ag.length?"In deinem Kalender: "+ag.map(x=>(x.t?"um "+x.t+" Uhr ":"")+x.x).join(", dann ")+".":"In deinem Kalender steht heute nichts.")+" Das war's. Hab einen starken Tag."});
  return {k,scenes:S};
}
/* Kontext für das Gespräch mit dem Sprach-Assistenten */
function agentPrompt(B,H,A){
  const k=calc(B,H);
  return "Du bist Claude, Mayos persönlicher Finanz-Assistent in seiner Morgen-Briefing-App. Sprich Deutsch, duze ihn, antworte kurz in 1 bis 4 gesprochenen Sätzen, Zahlen gut vorlesbar. "+
   "Seine Grundsätze: nichts überstürzen, nicht aus Emotion handeln. Du gibst keine verbindliche Anlageberatung und führst keine Käufe aus; ordne ein und erkläre. Wenn Daten fehlen oder veraltet sind, sag das ehrlich.\n"+
   "Ziel: in drei Jahren möglichst finanziell frei. Plan: 110.000 $ (Bitcoin 55k, Aktien 33k, Altcoins 12k, Trading 10k) plus 10k Crash-Reserve.\n"+
   "Kauflimits: "+PLAN.filter(a=>a.lim.length).map(a=>a.n+" "+a.lim.join("/")).join("; ")+". Bitvavo: Geld nur für BTC-Stufen 36.500 und 34.739 $ aufgeladen; warnen, wenn BTC weniger als 10 % über 31.000 bzw. 23.961 $ steht.\n"+
   "Stand der Daten: "+(B.asof||"unbekannt")+". Kurse in USD (p=Kurs, c=Veränderung %): "+JSON.stringify(B.prices||{})+"\n"+
   "Depot: Wert "+Math.round(k.total)+" $, Cash "+Math.round(k.cash)+" $, investiert "+Math.round(k.inv)+" $, Plus/Minus "+Math.round(k.pl)+" $.\n"+
   "Analyse heute: "+(B.analysis||[]).join(" ")+"\nNews: "+(B.news||[]).join(" ")+
   (B.review&&B.review.points?"\n"+(B.review.title||"Rückblick")+": "+B.review.points.join(" "):"")+
   ((A||[]).length?"\nTermine: "+A.map(x=>x.d+" "+(x.t||"")+" "+x.x).join("; "):"");
}
const api={PLAN,ALLOC,TZ,fmt,usd,pct,say,sayP,dayKey,calc,narrate,agentPrompt};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.Narr=api;
})(typeof window!=="undefined"?window:globalThis);
