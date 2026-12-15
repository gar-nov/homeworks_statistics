'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const PI = Math.PI;
  const COLORS = {teal:'#0d9488',blue:'#2563eb',orange:'#ea7a32',gray:'#88949e',ink:'#29323a'};
  const sum = xs => xs.reduce((a,b)=>a+b,0);
  const fmt = (v, places=4) => Number.isFinite(v) ? Number(v.toFixed(places)).toLocaleString('en-US',{maximumFractionDigits:places}) : 'undefined';
  const pct = v => fmt(100*v,2)+'%';
  const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function readNumber(id,min,max,integer=false){
    const v=Number($(id).value);
    if(!Number.isFinite(v) || v<min || v>max || (integer && !Number.isInteger(v))) throw Error(`${id.replaceAll('-',' ')} must be ${integer?'an integer ':''}between ${min} and ${max}.`);
    return v;
  }
  function rng(seed){
    let state=seed>>>0;
    return () => {state=(state+0x6D2B79F5)|0;let t=Math.imul(state^(state>>>15),1|state);t^=t+Math.imul(t^(t>>>7),61|t);return (((t^(t>>>14))>>>0)+0.5)/4294967296;};
  }
  function gaussian(uniform){
    let spare=null;
    return () => {if(spare!==null){const z=spare;spare=null;return z;}const r=Math.sqrt(-2*Math.log(uniform())),t=2*PI*uniform();spare=r*Math.sin(t);return r*Math.cos(t);};
  }
  function meanVar(values){let mu=0,m2=0,n=0;for(const x of values){n++;const d=x-mu;mu+=d/n;m2+=d*(x-mu);}return {mean:mu,variance:m2/n};}
  function normalCDF(x){const sign=x<0?-1:1,xx=Math.abs(x)/Math.sqrt(2);const t=1/(1+0.3275911*xx);const erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-xx*xx);return 0.5*(1+sign*erf);}
  function lineSVG(pts,X,Y,color,width=2,dash='',opacity=1){
    const valid=pts.filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1]));
    if(valid.length<2)return '';
    return `<polyline points="${valid.map(([x,y])=>X(x).toFixed(2)+','+Y(y).toFixed(2)).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" ${dash?`stroke-dasharray="${dash}"`:''} stroke-opacity="${opacity}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  function plot(id,series,bounds,xlabel,ylabel,opts={}){
    const W=opts.small?440:820,H=opts.small?284:320,L=opts.small?53:70,R=opts.small?15:24,T=31,B=51;
    let [xmin,xmax,ymin,ymax]=bounds;
    if(xmax<=xmin)xmax=xmin+1;if(ymax<=ymin)ymax=ymin+1;
    const X=x=>L+(x-xmin)/(xmax-xmin)*(W-L-R),Y=y=>H-B-(y-ymin)/(ymax-ymin)*(H-T-B);
    const clip='p-'+id,base=Y(Math.max(ymin,Math.min(ymax,0)));
    let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ylabel)} versus ${esc(xlabel)}" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="${clip}"><rect x="${L}" y="${T}" width="${W-L-R}" height="${H-T-B}"/></clipPath></defs>`;
    for(let i=0;i<=4;i++){
      const vy=ymin+(ymax-ymin)*i/4,y=Y(vy);
      svg+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="#e8ecef"/><text x="${L-8}" y="${y+4}" font-size="${opts.small?10:11}" text-anchor="end" fill="#66737c">${esc(fmt(vy,2))}</text>`;
    }
    for(let i=0;i<=4;i++){
      const xv=xmin+(xmax-xmin)*i/4;
      svg+=`<text x="${X(xv)}" y="${H-B+17}" font-size="${opts.small?10:11}" text-anchor="middle" fill="#66737c">${esc(fmt(xv,2))}</text>`;
    }
    svg+=`<g clip-path="url(#${clip})">`;
    for(const s of series){
      if(s.type==='bars'){
        for(const [x,y] of s.points){
          const left=X(x-(s.width||1)/2),right=X(x+(s.width||1)/2),top=Y(y);
          svg+=`<rect x="${left+1}" y="${Math.min(top,base)}" width="${Math.max(.5,right-left-2)}" height="${Math.max(0,Math.abs(base-top))}" fill="${s.color}" fill-opacity="${s.opacity||.75}" rx="1"/>`;
        }
      } else if(s.type==='points'){
        for(const [x,y] of s.points)svg+=`<circle cx="${X(x)}" cy="${Y(y)}" r="${s.r||2.8}" fill="${s.color}"/>`;
      }else svg+=lineSVG(s.points,X,Y,s.color,s.width||2,s.dash||'',s.opacity===undefined?1:s.opacity);
    }
    svg+=`</g><path d="M${L} ${T}V${H-B}H${W-R}" stroke="#9ca6ad" fill="none"/><text x="${(L+W-R)/2}" y="${H-10}" font-size="${opts.small?11:12}" text-anchor="middle" fill="#53616d">${esc(xlabel)}</text><text x="${L}" y="15" font-size="${opts.small?11:12}" fill="#53616d">${esc(ylabel)}</text></svg>`;
    $(id).innerHTML=svg;
  }
  function pathRange(paths,extras=[]){
    const vals=paths.flatMap(p=>p.map(x=>x[1])).concat(extras.map(x=>x[1])).filter(Number.isFinite);
    const lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max(1,(hi-lo)*.12);
    return [lo-pad,hi+pad];
  }
  function histogram(id,data,density,color,options={}){
    const sorted=data.slice().sort((a,b)=>a-b),n=sorted.length;
    const lo=options.lower??sorted[Math.floor((n-1)*.005)],hi=options.upper??sorted[Math.floor((n-1)*.995)];
    const xmin=lo===hi?lo-1:lo,xmax=lo===hi?hi+1:hi;
    const bins=30,bw=(xmax-xmin)/bins,counts=Array(bins).fill(0);
    for(const x of data){if(x<xmin||x>xmax)continue;const j=Math.min(bins-1,Math.floor((x-xmin)/bw));counts[j]++;}
    const bars=counts.map((v,i)=>[xmin+(i+.5)*bw,v/(n*bw)]);
    const theory=Array.from({length:211},(_,i)=>{const x=xmin+(xmax-xmin)*i/210;return [x,density(x)];});
    const maxY=Math.max(0.001,...bars.map(v=>v[1]),...theory.map(v=>v[1]))*1.14;
    plot(id,[{type:'bars',points:bars,width:bw,color,opacity:.58},{points:theory,color:COLORS.orange,width:2.4}],[xmin,xmax,0,maxY],options.xlabel||'Terminal value','Density',{small:true});
  }
  function metrics(id,rows){$(id).innerHTML=rows.map(([name,value])=>`<div><small>${esc(name)}</small><strong>${esc(value)}</strong></div>`).join('');}
  function resultsTable(headers,rows){return `<table><thead><tr>${headers.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;}

  // Exercise 1. Exact GBM and OU transitions under a correctly coupled Brownian driver.
  const defaults={horizon:4,steps:200,'paths-count':1200,seed:2026,start:100,drift:.06,'gbm-sigma':.25,theta:1.2,target:85,'ou-sigma':20};
  function processParams(){return {
    T:readNumber('horizon',.5,10),N:readNumber('steps',20,500,true),M:readNumber('paths-count',100,4000,true),seed:readNumber('seed',1,999999,true),s0:readNumber('start',10,300),mu:readNumber('drift',-.3,.3),sg:readNumber('gbm-sigma',.01,.8),theta:readNumber('theta',.1,5),target:readNumber('target',10,300),so:readNumber('ou-sigma',1,60)};}
  function runPaths(){
    try{
      const a=processParams(),dt=a.T/a.N,ed=Math.exp(-a.theta*dt),varOUFactor=-Math.expm1(-2*a.theta*dt)/(2*a.theta),sdOU=a.so*Math.sqrt(varOUFactor),cov=(-Math.expm1(-a.theta*dt))/a.theta;
      const correlation=Math.min(1,Math.max(0,cov/Math.sqrt(dt*varOUFactor)));
      const otherScale=Math.sqrt(Math.max(0,1-correlation**2));
      const normal=gaussian(rng(a.seed)),gFinal=[],oFinal=[],gPaths=[],oPaths=[],drawn=14;
      for(let j=0;j<a.M;j++){
        let g=a.s0,o=a.s0;
        const gp=j<drawn?[[0,g]]:null,op=j<drawn?[[0,o]]:null;
        for(let i=1;i<=a.N;i++){
          const z=normal(),z2=normal(),zo=correlation*z+otherScale*z2;
          g*=Math.exp((a.mu-.5*a.sg*a.sg)*dt+a.sg*Math.sqrt(dt)*z);
          o=a.target+(o-a.target)*ed+sdOU*zo;
          if(gp){gp.push([i*dt,g]);op.push([i*dt,o]);}
        }
        gFinal.push(g);oFinal.push(o);
        if(gp){gPaths.push(gp);oPaths.push(op);}
      }
      const mg=meanVar(gFinal),mo=meanVar(oFinal),tg=a.s0*Math.exp(a.mu*a.T),vg=a.s0**2*Math.exp(2*a.mu*a.T)*Math.expm1(a.sg*a.sg*a.T);
      const to=a.target+(a.s0-a.target)*Math.exp(-a.theta*a.T),vo=a.so*a.so*(-Math.expm1(-2*a.theta*a.T))/(2*a.theta);
      const theoryG=Array.from({length:101},(_,i)=>{const t=i*a.T/100;return [t,a.s0*Math.exp(a.mu*t)];});
      const theoryO=Array.from({length:101},(_,i)=>{const t=i*a.T/100;return [t,a.target+(a.s0-a.target)*Math.exp(-a.theta*t)];});
      const targetLine=[[0,a.target],[a.T,a.target]];
      const colorSet=[COLORS.teal,'#37a3c4','#27837b','#789ac5','#16a085'];
      const [gymin,gymax]=pathRange(gPaths,[...theoryG]);
      const [oymin,oymax]=pathRange(oPaths,[...theoryO,...targetLine]);
      plot('gbm-paths',[...gPaths.map((p,i)=>({points:p,color:colorSet[i%colorSet.length],width:1.25,opacity:.62})),{points:theoryG,color:COLORS.blue,width:3}],[0,a.T,gymin,gymax],'Time (years)','Index level',{small:true});
      plot('ou-paths',[{points:targetLine,color:COLORS.gray,dash:'5 4',width:1.6},...oPaths.map((p,i)=>({points:p,color:i%2?COLORS.orange:'#c08c4b',width:1.25,opacity:.62})),{points:theoryO,color:COLORS.blue,width:3}],[0,a.T,oymin,oymax],'Time (years)','Index level',{small:true});
      const logM=Math.log(a.s0)+(a.mu-.5*a.sg*a.sg)*a.T,logSD=a.sg*Math.sqrt(a.T);
      const lognormalPDF=x=>x<=0?0:Math.exp(-.5*((Math.log(x)-logM)/logSD)**2)/(x*logSD*Math.sqrt(2*PI));
      const ouSD=Math.sqrt(vo),normalPDF=x=>Math.exp(-.5*((x-to)/ouSD)**2)/(ouSD*Math.sqrt(2*PI));
      histogram('gbm-hist',gFinal,lognormalPDF,COLORS.teal,{xlabel:'GBM index at T'});
      histogram('ou-hist',oFinal,normalPDF,COLORS.teal,{xlabel:'OU index at T'});
      metrics('path-metrics',[['GBM mean at T',fmt(mg.mean,2)],['GBM theoretical',fmt(tg,2)],['OU mean at T',fmt(mo.mean,2)],['OU theoretical',fmt(to,2)]]);
      $('path-moments').innerHTML=resultsTable(['Process','Simulated mean','Theoretical mean','Simulated variance','Theoretical variance'],[
        ['GBM',fmt(mg.mean,4),fmt(tg,4),fmt(mg.variance,3),fmt(vg,3)],
        ['Ornstein–Uhlenbeck',fmt(mo.mean,4),fmt(to,4),fmt(mo.variance,3),fmt(vo,3)]]);
      const under=gFinal.filter(v=>v<a.s0).length/a.M,belowTheory=normalCDF((Math.log(a.s0)-logM)/logSD),halfLife=Math.log(2)/a.theta;
      $('path-interpretation').innerHTML=`<strong>Interpretation for this run.</strong> In ${a.M.toLocaleString('en-US')} independent paths, ${pct(under)} of GBM terminal values fell below their starting level (theoretical ${pct(belowTheory)}), even though the theoretical mean may have grown. ${Math.abs(a.s0-a.target)<1e-10?`OU begins at its long-run target ${fmt(a.target,2)}, so its theoretical mean stays at that level.`:`OU's conditional mean moves ${pct(1-Math.exp(-a.theta*a.T))} of the way from its initial level ${fmt(a.s0,2)} toward the target ${fmt(a.target,2)} over the selected horizon.`} Its mean-reversion half-life is ${fmt(halfLife,2)} years. Its long-run variance is ${fmt(a.so*a.so/(2*a.theta),2)}. Scatter between empirical and theoretical moments is ordinary Monte Carlo error.`;
      $('paths-status').textContent=`Simulated ${a.M.toLocaleString('en-US')} path pairs × ${a.N} exact transition steps with seed ${a.seed}. First ${Math.min(drawn,a.M)} paths shown in each trajectory panel. Histogram limits trim roughly 0.5% of each tail for visibility; moment calculations use all paths.`;
    }catch(error){$('paths-status').textContent='Input error: '+error.message;}
  }
  function runBridge(){
    try{
      const a=processParams(),rate=Number($('bridge-rate').value),T=a.T,N=240;
      const uniform=rng(a.seed+17),normal=gaussian(rng(a.seed+331)),events=[];
      let t=0;while(true){t+=-Math.log(1-uniform())/rate;if(t>T)break;events.push(t);}
      const pg=[],brownian=[];let count=0,b=0;
      for(let i=0;i<=N;i++){
        const time=i*T/N;if(i)b+=Math.sqrt(T/N)*normal();
        while(count<events.length&&events[count]<=time)count++;
        pg.push([time,(count-rate*time)/Math.sqrt(rate)]);
        brownian.push([time,b]);
      }
      const [lo,hi]=pathRange([pg,brownian]);
      plot('bridge-chart',[{points:pg,color:COLORS.teal,width:2},{points:brownian,color:COLORS.orange,width:2,opacity:.85}],[0,T,lo,hi],'Time (years)','Centered, scaled noise');
    }catch(error){$('bridge-chart').textContent='Input error: '+error.message;}
  }

  // Exercise 2. A genuine multinomial sample, not independently sampled marginals.
  const multiDefaults={'multi-n':'300',lambda1:'2',lambda2:'3',lambda3:'1','multi-reps':'1600'};
  function multiParams(){
    const n=Number($('multi-n').value),l1=readNumber('lambda1',.1,6),l2=readNumber('lambda2',.1,6),l3=readNumber('lambda3',.1,6),M=readNumber('multi-reps',200,3000,true);
    if(!(n>=(l1+l2+l3)))throw Error('n must be at least λ₁+λ₂+λ₃ to make the fourth-category probability nonnegative.');
    return {n,l1,l2,l3,M,L:l1+l2+l3};
  }
  function binomialAndPoisson(n,lambda,max){
    const b=[],p=[],pr=lambda/n;
    let bv=Math.pow(1-pr,n),pv=Math.exp(-lambda);
    for(let k=0;k<=max;k++){
      b.push(bv);p.push(pv);
      if(k<n)bv=bv*(n-k)/(k+1)*pr/(1-pr);else bv=0;
      pv=pv*lambda/(k+1);
    }
    return {b,p};
  }
  function runMultinomial(){
    try{
      const a=multiParams(),uniform=rng(readNumber('seed',1,999999,true)+903),c1=[],c2=[],c3=[];
      const cutoff1=a.l1/a.n,cutoff2=(a.l1+a.l2)/a.n,cutoff3=a.L/a.n;
      let sum12=0,jointCount=0;
      for(let r=0;r<a.M;r++){
        let x=0,y=0,z=0;
        for(let i=0;i<a.n;i++){
          const u=uniform();if(u<cutoff1)x++;else if(u<cutoff2)y++;else if(u<cutoff3)z++;
        }
        c1.push(x);c2.push(y);c3.push(z);sum12+=x*y;
        if(x===1&&y===2&&z===0)jointCount++;
      }
      const mx=meanVar(c1),my=meanVar(c2),mz=meanVar(c3),cov=sum12/a.M-mx.mean*my.mean;
      const bound=Math.max(15,Math.ceil(a.l1+5*Math.sqrt(a.l1))),dist=binomialAndPoisson(a.n,a.l1,Math.max(a.n,bound+70));
      const tv=.5*sum(dist.b.map((x,k)=>Math.abs(x-dist.p[k])));
      const empCount=Array(bound+1).fill(0);for(const x of c1)if(x<=bound)empCount[x]++;
      const bars=empCount.map((v,k)=>[k,v/a.M]),eb=dist.b.slice(0,bound+1).map((v,k)=>[k,v]),ep=dist.p.slice(0,bound+1).map((v,k)=>[k,v]);
      const maxProb=Math.max(...bars.map(x=>x[1]),...eb.map(x=>x[1]),...ep.map(x=>x[1]))*1.16;
      plot('multi-chart',[{type:'bars',points:bars,width:.73,color:COLORS.teal,opacity:.64},{points:eb,color:COLORS.blue,width:2.5},{points:ep,color:COLORS.orange,width:2.5}],[ -.5,bound+.5,0,maxProb],'Rare class 1 count','Probability');
      const jointLimit=Math.exp(-a.L)*a.l1*a.l2*a.l2/2;
      const jointExact=(a.n*(a.n-1)*(a.n-2)/a.n**3)*a.l1*a.l2*a.l2/2*Math.pow(1-a.L/a.n,a.n-3);
      metrics('multi-metrics',[['First-class E[C₁]',fmt(a.l1,2)],['Empirical E[C₁]',fmt(mx.mean,3)],['Exact TV distance',fmt(tv,5)],['Cov(C₁,C₂) theory',fmt(-a.l1*a.l2/a.n,5)]]);
      $('joint-results').innerHTML=resultsTable(['Metric','Empirical multinomial','Exact multinomial','Independent-Poisson limit'],[
        ['P(C₁=1, C₂=2, C₃=0)',fmt(jointCount/a.M,6),fmt(jointExact,6),fmt(jointLimit,6)],
        ['E[C₂]',fmt(my.mean,4),fmt(a.l2,4),fmt(a.l2,4)],
        ['E[C₃]',fmt(mz.mean,4),fmt(a.l3,4),fmt(a.l3,4)],
        ['Cov(C₁,C₂)',fmt(cov,5),fmt(-a.l1*a.l2/a.n,5),'0']]);
      $('multi-interpretation').innerHTML=`<strong>What changes when n increases?</strong> The class probabilities are λᵢ/n, so they shrink while E[Cᵢ] = λᵢ stays fixed. The exact marginal variance λ₁(1−λ₁/n) approaches λ₁. The total-variation distance for the first-category marginal is ${fmt(tv,5)}. The three rare-category counts are dependent at finite n (theoretical covariance ${fmt(-a.l1*a.l2/a.n,5)}), but their joint probability law converges to a product of independent Poisson distributions. The empirical joint probability has additional Monte Carlo variability.`;
      $('multi-status').textContent=`Generated ${a.M.toLocaleString('en-US')} independent four-category multinomial datasets, each with n=${a.n.toLocaleString('en-US')} trials. λ₁=${a.l1}, λ₂=${a.l2}, λ₃=${a.l3} remained fixed.`;
    }catch(error){$('multi-status').textContent='Input error: '+error.message;}
  }

  // Exercise 3. Exact discrete/continuous probabilities and nonasymptotic inequalities.
  function boundChart(id,actual,bound){
    const W=430,H=124,L=140,R=37,barW=W-L-R;
    const a=Math.max(0,Math.min(1,actual)),b=Math.max(0,Math.min(1,bound));
    let s=`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Actual tail probability versus theoretical upper bound">`;
    [['Exact probability',a,COLORS.teal],['Guaranteed bound',b,COLORS.orange]].forEach(([name,val,color],i)=>{
      const y=25+i*48;s+=`<text x="${L-12}" y="${y+12}" font-size="12" text-anchor="end" fill="#53616d">${name}</text><rect x="${L}" y="${y-3}" width="${barW}" height="23" fill="#e9eef0" rx="4"/><rect x="${L}" y="${y-3}" width="${barW*val}" height="23" fill="${color}" rx="4"/><text x="${L+barW+8}" y="${y+12}" font-size="12" fill="#4d5a64">${fmt(val,3)}</text>`;
    });
    s+='</svg>';$(id).innerHTML=s;
  }
  function updateBounds(){
    const a=Number($('markov-a').value),k=Number($('cheby-k').value),mDist=$('markov-dist').value,cDist=$('cheby-dist').value;
    $('markov-a-value').textContent=a.toFixed(1);$('cheby-k-value').textContent=k.toFixed(1);
    let mp,meanM,mdesc;
    if(mDist==='exponential'){mp=Math.exp(-a);meanM=1;mdesc='For Y∼Exp(1), the exact tail is e^(−a), and E[Y]=1.';}
    else if(mDist==='bernoulli'){mp=a<=1?.35:0;meanM=.35;mdesc='For Bernoulli(0.35), the exact tail is 0.35 when a≤1 and zero when a>1.';}
    else{mp=.25;meanM=.25*a;mdesc='The two-point example attains Markov exactly because all its positive mass is at threshold a.';}
    const raw=meanM/a,mb=Math.min(1,raw);
    boundChart('markov-plot',mp,mb);
    $('markov-metrics').innerHTML=`<div class="barlabel"><span>Exact P(Y≥a)</span><strong>${pct(mp)}</strong></div><div class="barlabel"><span>Markov E[Y]/a</span><strong>${fmt(raw,4)}</strong></div><p class="hint">${mdesc}${raw>1?' The probability bound is capped at 1 in the chart.':''}</p>`;
    let cp,cdesc;
    if(cDist==='normal'){cp=2*(1-normalCDF(k));cdesc='For X∼N(0,1), this is the exact normal tail probability.';}
    else if(cDist==='exponential'){cp=Math.exp(-(1+k))+(k<1?1-Math.exp(-(1-k)):0);cdesc='For X∼Exp(1), mean and standard deviation are both 1; the upper tail and possible lower tail are combined.';}
    else{cp=1/(k*k);cdesc='The three-point distribution with mass at 0 and ±k attains the Chebyshev bound exactly.';}
    const cb=1/(k*k);
    boundChart('cheby-plot',cp,cb);
    $('cheby-metrics').innerHTML=`<div class="barlabel"><span>Exact P(|X−μ|≥kσ)</span><strong>${pct(cp)}</strong></div><div class="barlabel"><span>Chebyshev 1/k²</span><strong>${fmt(cb,4)}</strong></div><p class="hint">${cdesc}</p>`;
  }

  $('run-paths').addEventListener('click',()=>{runPaths();runBridge();});
  $('reset-paths').addEventListener('click',()=>{Object.entries(defaults).forEach(([id,value])=>$(id).value=value);$('bridge-rate').value='100';runPaths();runBridge();});
  $('run-bridge').addEventListener('click',runBridge);
  $('run-multi').addEventListener('click',runMultinomial);
  $('reset-multi').addEventListener('click',()=>{Object.entries(multiDefaults).forEach(([id,value])=>$(id).value=value);runMultinomial();});
  ['markov-a','cheby-k','markov-dist','cheby-dist'].forEach(id=>$(id).addEventListener('input',updateBounds));
  runPaths();runBridge();runMultinomial();updateBounds();
})();
